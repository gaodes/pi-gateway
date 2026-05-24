import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "node:path";
import { rmSync, mkdirSync } from "node:fs";

const testDir = join("/tmp", "pi-gateway-test-background");

vi.mock("node:os", () => ({
  homedir: () => "/tmp/pi-gateway-test-background",
}));

vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => ({
    stdout: {
      on: vi.fn(),
    },
    stderr: {
      on: vi.fn(),
    },
    stdin: { write: vi.fn() },
    on: vi.fn((event: string, cb: Function) => {
      if (event === "close") {
        setTimeout(() => cb(0), 10);
      }
    }),
    kill: vi.fn(),
  })),
}));

vi.resetModules();

import {
  initBackgroundTasks,
  startBackgroundTask,
  getTask,
  listTasks,
  updateTaskProgress,
  completeTask,
  failTask,
  markTaskDelivered,
  cleanupOldTasks,
} from "../src/background/manager.js";

describe("Background Tasks", () => {
  beforeEach(async () => {
    mkdirSync(testDir, { recursive: true });
    await initBackgroundTasks();
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it("starts a background task", async () => {
    const task = await startBackgroundTask("parent-1", "echo hello");
    expect(task.id).toMatch(/^bg-/);
    expect(task.parentSessionId).toBe("parent-1");
    expect(task.command).toBe("echo hello");
    expect(task.status).toBe("running");
    expect(task.progress).toBe(0);
  });

  it("gets a task by ID", async () => {
    const created = await startBackgroundTask("parent-1", "echo hello");
    const fetched = await getTask(created.id);
    expect(fetched).toBeDefined();
    expect(fetched!.id).toBe(created.id);
    expect(fetched!.command).toBe("echo hello");
  });

  it("returns null for non-existent task", async () => {
    const fetched = await getTask("nonexistent");
    expect(fetched).toBeNull();
  });

  it("updates task progress", async () => {
    const task = await startBackgroundTask("parent-1", "echo hello");
    await updateTaskProgress(task.id, 50, "halfway");

    const fetched = await getTask(task.id);
    expect(fetched!.progress).toBe(50);
    expect(fetched!.progressMessage).toBe("halfway");
  });

  it("completes a task", async () => {
    const task = await startBackgroundTask("parent-1", "echo hello");
    await completeTask(task.id, { success: true, output: "hello" });

    const fetched = await getTask(task.id);
    expect(fetched!.status).toBe("completed");
    expect(fetched!.progress).toBe(100);
    expect(fetched!.result).toEqual({ success: true, output: "hello" });
    expect(fetched!.completedAt).toBeDefined();
  });

  it("fails a task", async () => {
    const task = await startBackgroundTask("parent-1", "echo hello");
    await failTask(task.id, "Something went wrong");

    const fetched = await getTask(task.id);
    expect(fetched!.status).toBe("failed");
    expect(fetched!.error).toBe("Something went wrong");
  });

  it("marks task as delivered", async () => {
    const task = await startBackgroundTask("parent-1", "echo hello");
    await completeTask(task.id, { ok: true });
    await markTaskDelivered(task.id);

    const fetched = await getTask(task.id);
    expect(fetched!.status).toBe("delivered");
    expect(fetched!.deliveredAt).toBeDefined();
  });

  it("lists tasks including newly created ones", async () => {
    const before = await listTasks();
    const beforeCount = before.length;

    await startBackgroundTask("parent-1", "cmd-new-1");
    await startBackgroundTask("parent-1", "cmd-new-2");

    const after = await listTasks();
    expect(after.length).toBe(beforeCount + 2);
  });

  it("lists tasks filtered by status", async () => {
    const t1 = await startBackgroundTask("parent-1", "cmd-1");
    await startBackgroundTask("parent-1", "cmd-2");

    await completeTask(t1.id, { done: true });

    const completed = await listTasks("completed");
    expect(completed.length).toBeGreaterThanOrEqual(1);
    expect(completed.find((t) => t.id === t1.id)).toBeDefined();
  });

  it("cleans up old tasks", async () => {
    await startBackgroundTask("parent-1", "old-cmd");

    // Backdate task to 8 days ago
    const store = await initBackgroundTasks();
    store.run("UPDATE background_tasks SET created_at = ?", [Date.now() - 8 * 24 * 60 * 60 * 1000]);

    const removed = await cleanupOldTasks();
    expect(removed).toBeGreaterThanOrEqual(1);

    // Verify the old task is gone
    const remaining = await listTasks();
    expect(remaining.find((t) => t.command === "old-cmd")).toBeUndefined();
  });
});
