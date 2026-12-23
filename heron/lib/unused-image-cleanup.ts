import fs from "node:fs";
import Database from "better-sqlite3";
import type { deleteObjects } from "./s3";
import { contentMentionsImage, imageObjectKeys } from "./unlinked-image";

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

type ImageRow = {
  id: number;
  s3_key: string | null;
  s3_key_thumb: string | null;
  s3_key_large: string | null;
  s3_key_original: string | null;
  name: string | null;
  created_at: string | null;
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

function storedKeys(row: Pick<ImageRow, "s3_key" | "s3_key_thumb" | "s3_key_large" | "s3_key_original">): string[] {
  return imageObjectKeys({
    s3Key: row.s3_key,
    s3KeyThumb: row.s3_key_thumb,
    s3KeyLarge: row.s3_key_large,
    s3KeyOriginal: row.s3_key_original
  });
}

function contentCorpus(db: Database.Database): string {
  const posts = db.prepare("SELECT markdown, summary, metadata FROM posts").all() as Record<string, unknown>[];
  const albums = db.prepare("SELECT description FROM albums").all() as Record<string, unknown>[];
  const settings = db.prepare("SELECT value FROM settings").all() as Record<string, unknown>[];
  const parts: string[] = [];
  for (const row of [...posts, ...albums, ...settings]) {
    for (const value of Object.values(row)) {
      if (typeof value === "string" && value) parts.push(value);
    }
  }
  return parts.join("\n");
}

function linkedImageIds(db: Database.Database): Set<number> {
  const rows = db.prepare(
    `SELECT image_id FROM album_images
     UNION
     SELECT image_id FROM post_inline_images`
  ).all() as { image_id: number }[];
  return new Set(rows.map((row) => row.image_id));
}

function unusedImages(db: Database.Database, cutoff: number): ImageRow[] {
  const linked = linkedImageIds(db);
  const content = contentCorpus(db);
  const rows = db.prepare(
    "SELECT id, s3_key, s3_key_thumb, s3_key_large, s3_key_original, name, created_at FROM images ORDER BY id"
  ).all() as ImageRow[];
  return rows.filter((row) => {
    if (linked.has(row.id)) return false;
    const created = createdAtMs(row.created_at);
    if (created === null || created > cutoff) return false;
    return !contentMentionsImage(storedKeys(row), content);
  });
}

function keysStillReferenced(dbPath: string, keys: string[]): Set<string> {
  if (keys.length === 0) return new Set();
  const db = openDatabase(dbPath);
  try {
    const remaining = new Set<string>();
    const rows = db.prepare("SELECT s3_key, s3_key_thumb, s3_key_large, s3_key_original FROM images").all() as ImageRow[];
    for (const row of rows) {
      for (const key of storedKeys(row)) remaining.add(key);
    }
    return new Set(keys.filter((key) => remaining.has(key)));
  } finally {
    db.close();
  }
}

/** Read and delete in one transaction so a new attachment cannot land in between. */
function deleteIfStillUnused(dbPath: string, id: number, cutoff: number): string[] | null {
  const db = new Database(dbPath, { fileMustExist: true });
  try {
    const remove = db.transaction(() => {
      const stillUnused = unusedImages(db, cutoff).some((image) => image.id === id);
      if (!stillUnused) return null;
      const row = db.prepare(
        "SELECT id, s3_key, s3_key_thumb, s3_key_large, s3_key_original, name, created_at FROM images WHERE id = ?"
      ).get(id) as ImageRow | undefined;
      const keys = row ? storedKeys(row) : [];
      const result = db.prepare(
        `DELETE FROM images
         WHERE id = ?
           AND id NOT IN (SELECT image_id FROM album_images)
           AND id NOT IN (SELECT image_id FROM post_inline_images)`
      ).run(id);
      return result.changes === 1 ? keys : null;
    });
    return remove();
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
      log(`  #${image.id} ${label} ${storedKeys(image).join(", ")}`);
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
    const shared = keysStillReferenced(options.dbPath, keys);
    const removable = keys.filter((key) => !shared.has(key));
    if (removable.length === 0) continue;
    await storage.deleteObjects(removable);
    deletedObjects += removable.length;
  }

  log(`Deleted ${deletedImages} unused image(s) and ${deletedObjects} object(s).`);
}
