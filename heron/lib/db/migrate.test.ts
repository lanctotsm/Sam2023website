import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { migrateIfNeeded } from "./migrate";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Windows may still hold a handle to the temp SQLite file.
    }
  }
});

describe("migrateIfNeeded", () => {
  it("can be applied again on a second connection to the same file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "cms.db");

    const first = new Database(dbPath, { timeout: 8000 });
    migrateIfNeeded(first);
    const firstCount = (
      first.prepare("SELECT COUNT(*) as count FROM _migrations").get() as { count: number }
    ).count;
    first.close();

    const second = new Database(dbPath, { timeout: 8000 });
    expect(() => migrateIfNeeded(second)).not.toThrow();
    const secondCount = (
      second.prepare("SELECT COUNT(*) as count FROM _migrations").get() as { count: number }
    ).count;
    second.close();

    expect(firstCount).toBeGreaterThan(0);
    expect(secondCount).toBe(firstCount);
  });

  it("drops unused leftover tables", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const sqlite = new Database(path.join(dir, "cms.db"), { timeout: 8000 });
    migrateIfNeeded(sqlite);

    const leftover = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('post_album_links', 'sessions', 'oauth_states')"
      )
      .all();
    sqlite.close();

    expect(leftover).toEqual([]);
  });

  it("creates the contact_messages table", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const sqlite = new Database(path.join(dir, "cms.db"), { timeout: 8000 });
    migrateIfNeeded(sqlite);

    const table = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'contact_messages'")
      .get();
    sqlite.close();

    expect(table).toEqual({ name: "contact_messages" });
  });

  it("indexes contact messages by created_at", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const sqlite = new Database(path.join(dir, "cms.db"), { timeout: 8000 });
    migrateIfNeeded(sqlite);

    const index = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_contact_messages_created_at'")
      .get();
    sqlite.close();

    expect(index).toEqual({ name: "idx_contact_messages_created_at" });
  });

  it("creates the traffic state tables", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const sqlite = new Database(path.join(dir, "cms.db"), { timeout: 8000 });
    migrateIfNeeded(sqlite);

    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('traffic_states_daily', 'traffic_state_paths_daily') ORDER BY name"
      )
      .all();
    sqlite.close();

    expect(tables).toEqual([{ name: "traffic_state_paths_daily" }, { name: "traffic_states_daily" }]);
  });

  it("rebuilds traffic storage around unique IP hashes", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-migrate-"));
    tempDirs.push(dir);
    const sqlite = new Database(path.join(dir, "cms.db"), { timeout: 8000 });
    migrateIfNeeded(sqlite);

    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('traffic_visits', 'traffic_visitors', 'traffic_ip_hashes', 'traffic_page_views') ORDER BY name"
      )
      .all();
    const columns = sqlite.prepare("PRAGMA table_info(traffic_page_views)").all() as Array<{ name: string }>;
    const daily = sqlite.prepare("PRAGMA table_info(traffic_daily)").all() as Array<{ name: string }>;
    sqlite.close();

    expect(tables).toEqual([{ name: "traffic_ip_hashes" }, { name: "traffic_page_views" }]);
    expect(columns.some((column) => column.name === "ip_hash")).toBe(true);
    expect(columns.some((column) => column.name === "visit_id")).toBe(false);
    expect(daily.some((column) => column.name === "unique_ips")).toBe(true);
  });
});
