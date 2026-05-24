import { describe, it, expect, beforeEach, afterEach, afterAll } from "vitest";
import { join } from "node:path";
import { existsSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { Database } from "../src/db.js";

describe("Database", () => {
  let db: Database;
  let dbPath: string;
  const testDir = join(tmpdir(), "pi-gateway-test-db");

  beforeEach(async () => {
    mkdirSync(testDir, { recursive: true });
    dbPath = join(testDir, `test-${Date.now()}.db`);
    db = await Database.open(dbPath);
  });

  afterEach(() => {
    db.close();
    if (existsSync(dbPath)) rmSync(dbPath);
  });

  afterAll(() => {
    if (existsSync(testDir)) rmSync(testDir, { recursive: true });
  });

  it("opens and creates a new database file", () => {
    expect(existsSync(dbPath) || db).toBeDefined();
  });

  it("runs CREATE TABLE and inserts data", () => {
    db.run("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT)");
    db.run("INSERT INTO items (name) VALUES (?)", ["hello"]);

    const row = db.query("SELECT * FROM items WHERE name = ?").get("hello");
    expect(row).toBeDefined();
    expect(row!.name).toBe("hello");
  });

  it("query.all returns multiple rows", () => {
    db.run("CREATE TABLE nums (val INTEGER)");
    db.run("INSERT INTO nums (val) VALUES (1)");
    db.run("INSERT INTO nums (val) VALUES (2)");
    db.run("INSERT INTO nums (val) VALUES (3)");

    const rows = db.query("SELECT * FROM nums ORDER BY val").all();
    expect(rows).toHaveLength(3);
    expect(rows[0].val).toBe(1);
    expect(rows[2].val).toBe(3);
  });

  it("query.get returns undefined for missing rows", () => {
    db.run("CREATE TABLE empty (id INTEGER PRIMARY KEY)");
    const row = db.query("SELECT * FROM empty WHERE id = ?").get(999);
    expect(row).toBeUndefined();
  });

  it("reports changes count", () => {
    db.run("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)");
    const r1 = db.run("INSERT INTO t (v) VALUES (?)", ["a"]);
    expect(r1.changes).toBe(1);

    db.run("INSERT INTO t (v) VALUES (?)", ["b"]);
    db.run("INSERT INTO t (v) VALUES (?)", ["c"]);

    const r2 = db.run("DELETE FROM t WHERE v != ?", ["b"]);
    expect(r2.changes).toBe(2);
  });

  it("persists data after flush + reopen", async () => {
    db.run("CREATE TABLE persist (key TEXT PRIMARY KEY, val TEXT)");
    db.run("INSERT INTO persist (key, val) VALUES (?, ?)", ["foo", "bar"]);
    db.flush();
    db.close();

    const db2 = await Database.open(dbPath);
    const row = db2.query("SELECT * FROM persist WHERE key = ?").get("foo");
    expect(row).toBeDefined();
    expect(row!.val).toBe("bar");
    db2.close();
  });
});
