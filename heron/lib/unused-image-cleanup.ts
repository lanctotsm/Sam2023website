import fs from "node:fs";
import Database from "better-sqlite3";
import type { deleteObjects } from "./s3";
import {
  contentMentionsImage,
  deleteImageIfUnattached,
  IMAGE_KEY_COLUMNS,
  imageObjectKeys,
  readImageAttachments,
  removableObjectKeys,
  type ImageKeyFields
} from "./unlinked-image";

const MINIMUM_AGE_HOURS = 24;
const REQUIRED_TABLES = ["images", "album_images", "post_inline_images", "posts", "albums", "settings"] as const;

export type UnusedImageCleanupOptions = {
  dbPath: string;
  apply: boolean;
  minimumAgeHours: number;
};

type Storage = {
  deleteObjects: typeof deleteObjects;
};

type ImageRow = ImageKeyFields & {
  id: number;
  name: string | null;
  createdAt: string | null;
};

/** Deletion requires an explicit CLI flag. A dry-run environment variable never opts in. */
export function unusedImageCleanupOptions(args: string[], env: NodeJS.ProcessEnv): UnusedImageCleanupOptions {
  if (args.some((arg) => arg !== "--apply") || args.length > 1) {
    throw new Error("Usage: npm run cleanup:unused-images [-- --apply]");
  }
  const dbPath = env.CMS_DB_PATH?.trim();
  if (!dbPath) throw new Error("CMS_DB_PATH must explicitly identify the database to inspect.");

  const age = env.CLEANUP_UNUSED_STALE_HOURS ?? String(MINIMUM_AGE_HOURS);
  const minimumAgeHours = Number(age);
  if (!/^\d+$/.test(age) || !Number.isSafeInteger(minimumAgeHours) || minimumAgeHours < MINIMUM_AGE_HOURS) {
    throw new Error(`CLEANUP_UNUSED_STALE_HOURS must be an integer of at least ${MINIMUM_AGE_HOURS}.`);
  }
  if (env.CLEANUP_UNUSED_DRY_RUN !== undefined && !["true", "false"].includes(env.CLEANUP_UNUSED_DRY_RUN)) {
    throw new Error("CLEANUP_UNUSED_DRY_RUN must be true or false when set.");
  }
  if (args.includes("--apply") && env.CLEANUP_UNUSED_DRY_RUN === "true") {
    throw new Error("Remove CLEANUP_UNUSED_DRY_RUN=true before using --apply.");
  }
  return { dbPath, apply: args.includes("--apply"), minimumAgeHours };
}

function openDatabase(dbPath: string): Database.Database {
  if (!fs.existsSync(dbPath)) throw new Error(`Database not found: ${dbPath}`);
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const names = new Set(
      (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((row) => row.name)
    );
    const missing = REQUIRED_TABLES.filter((name) => !names.has(name));
    if (missing.length > 0) {
      throw new Error(`Database is missing ${missing.join(", ")}. Refusing cleanup.`);
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function createdAtMs(value: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(value.trim());
  if (!match) return null;
  const ms = Date.parse(`${match[1]}T${match[2]}Z`);
  return Number.isFinite(ms) ? ms : null;
}

function isOldEnough(createdAt: string | null, cutoff: number): boolean {
  const created = createdAtMs(createdAt);
  return created !== null && created <= cutoff;
}

function unusedImages(db: Database.Database, cutoff: number): ImageRow[] {
  const { linkedIds, content } = readImageAttachments(db);
  const rows = db.prepare(
    `SELECT id, ${IMAGE_KEY_COLUMNS}, name, created_at AS createdAt FROM images ORDER BY id`
  ).all() as ImageRow[];
  return rows.filter((row) =>
    !linkedIds.has(row.id) &&
    isOldEnough(row.createdAt, cutoff) &&
    !contentMentionsImage(imageObjectKeys(row), content)
  );
}

function unsharedObjectKeys(dbPath: string, keys: string[]): string[] {
  if (keys.length === 0) return [];
  const db = openDatabase(dbPath);
  try {
    const rows = db.prepare(`SELECT ${IMAGE_KEY_COLUMNS} FROM images`).all() as ImageKeyFields[];
    return removableObjectKeys(keys, rows);
  } finally {
    db.close();
  }
}

function deleteIfStillUnused(dbPath: string, id: number, cutoff: number): string[] | null {
  const db = new Database(dbPath, { fileMustExist: true });
  try {
    return deleteImageIfUnattached(db, id, (createdAt) => isOldEnough(createdAt, cutoff));
  } finally {
    db.close();
  }
}

export async function cleanupUnusedImages(
  options: UnusedImageCleanupOptions,
  storage: Storage,
  log: (message: string) => void = console.log,
  hooks?: { afterScan?: () => void }
): Promise<void> {
  const cutoff = Date.now() - options.minimumAgeHours * 60 * 60 * 1000;
  if (!Number.isFinite(cutoff) || options.minimumAgeHours < MINIMUM_AGE_HOURS) {
    throw new Error(`Minimum image age must be at least ${MINIMUM_AGE_HOURS} hours.`);
  }

  const db = openDatabase(options.dbPath);
  let candidates: ImageRow[];
  try {
    candidates = unusedImages(db, cutoff);
  } finally {
    db.close();
  }
  hooks?.afterScan?.();

  log(`Found ${candidates.length} unused image(s) at least ${options.minimumAgeHours} hours old.`);
  if (!options.apply) {
    for (const image of candidates.slice(0, 50)) {
      const label = image.name?.trim() || "(untitled)";
      log(`  #${image.id} ${label} ${imageObjectKeys(image).join(", ")}`);
    }
    if (candidates.length > 50) log(`  ... and ${candidates.length - 50} more`);
    log("Dry run: no images deleted. Review the candidates before rerunning with --apply.");
    return;
  }

  let deletedImages = 0;
  let deletedObjects = 0;
  for (const candidate of candidates) {
    // Remove the row before the objects. A failure after this point leaves an
    // unreferenced upload, which the orphan-object cleanup can remove later.
    const keys = deleteIfStillUnused(options.dbPath, candidate.id, cutoff);
    if (!keys) continue;

    deletedImages += 1;
    const removable = unsharedObjectKeys(options.dbPath, keys);
    if (removable.length === 0) continue;
    await storage.deleteObjects(removable);
    deletedObjects += removable.length;
  }

  log(`Deleted ${deletedImages} unused image(s) and ${deletedObjects} object(s).`);
}
