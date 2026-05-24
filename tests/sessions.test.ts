import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "node:path";
import { rmSync, mkdirSync } from "node:fs";

const testDir = join("/tmp", "pi-gateway-test-sessions");

vi.mock("node:os", () => ({
  homedir: () => "/tmp/pi-gateway-test-sessions",
}));

// Reset module state before importing — each test file gets fresh modules
vi.resetModules();

import {
  initSessionStore,
  getOrCreateSession,
  listSessions,
  getSession,
  deleteSession,
  touchSession,
  cleanupStaleSessions,
} from "../src/sessions/store.js";

describe("Session Store", () => {
  beforeEach(async () => {
    mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it("creates a new session", async () => {
    await initSessionStore();
    const session = await getOrCreateSession("discord", "ch-1", "user-1");
    expect(session.id).toMatch(/^sess-/);
    expect(session.platform).toBe("discord");
    expect(session.channelId).toBe("ch-1");
    expect(session.userId).toBe("user-1");
    expect(session.isBackground).toBe(false);
  });

  it("returns existing session on second call", async () => {
    await initSessionStore();
    const s1 = await getOrCreateSession("discord", "ch-1", "user-1");
    const s2 = await getOrCreateSession("discord", "ch-1", "user-1");
    expect(s1.id).toBe(s2.id);
  });

  it("lists created sessions", async () => {
    await initSessionStore();
    await getOrCreateSession("discord", "ch-1", "user-1");
    await getOrCreateSession("telegram", "ch-2", "user-2");

    const sessions = await listSessions();
    expect(sessions).toHaveLength(2);
    const platforms = sessions.map((s) => s.platform).sort();
    expect(platforms).toContain("discord");
    expect(platforms).toContain("telegram");
  });

  it("lists sessions filtered by platform", async () => {
    await initSessionStore();
    await getOrCreateSession("discord", "ch-1", "user-1");
    await getOrCreateSession("telegram", "ch-2", "user-2");

    const discordSessions = await listSessions("discord");
    expect(discordSessions).toHaveLength(1);
    expect(discordSessions[0].platform).toBe("discord");
  });

  it("gets a session by ID", async () => {
    await initSessionStore();
    const created = await getOrCreateSession("discord", "ch-1", "user-1");
    const fetched = await getSession(created.id);
    expect(fetched).toBeDefined();
    expect(fetched!.id).toBe(created.id);
  });

  it("returns null for non-existent session", async () => {
    await initSessionStore();
    const fetched = await getSession("nonexistent");
    expect(fetched).toBeNull();
  });

  it("deletes a session", async () => {
    await initSessionStore();
    const created = await getOrCreateSession("discord", "ch-1", "user-1");
    await deleteSession(created.id);
    const fetched = await getSession(created.id);
    expect(fetched).toBeNull();
  });

  it("touchSession updates lastActivity", async () => {
    await initSessionStore();
    const created = await getOrCreateSession("discord", "ch-1", "user-1");
    const originalActivity = created.lastActivity;

    await new Promise((r) => setTimeout(r, 10));
    await touchSession(created.id);

    const fetched = await getSession(created.id);
    expect(fetched!.lastActivity).toBeGreaterThan(originalActivity);
  });

  it("respects custom session config", async () => {
    await initSessionStore();
    const session = await getOrCreateSession("discord", "ch-config-test", "user-1", {
      resetPolicy: "daily",
      dailyHour: 8,
      idleMinutes: 60,
    });
    expect(session.resetPolicy).toBe("daily");
    expect(session.dailyHour).toBe(8);
    expect(session.idleMinutes).toBe(60);
  });

  it("cleans up stale sessions older than 7 days", async () => {
    await initSessionStore();
    await getOrCreateSession("discord", "ch-1", "user-1");

    const store = await initSessionStore();
    store.run("UPDATE sessions SET last_activity = ?", [Date.now() - 8 * 24 * 60 * 60 * 1000]);

    const removed = await cleanupStaleSessions();
    expect(removed).toBeGreaterThanOrEqual(1);

    const remaining = await listSessions();
    expect(remaining).toHaveLength(0);
  });
});
