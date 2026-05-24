import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "node:path";
import { rmSync, mkdirSync, writeFileSync } from "node:fs";

const testDir = join("/tmp", "pi-gateway-test-api");

vi.mock("node:os", () => ({
  homedir: () => "/tmp/pi-gateway-test-api",
}));

vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => ({
    stdout: { on: vi.fn() },
    stderr: { on: vi.fn() },
    stdin: { write: vi.fn() },
    on: vi.fn(),
    kill: vi.fn(),
  })),
}));

vi.resetModules();

import {
  startGateway,
  stopGateway,
  getStatus,
  getConfig,
  isRunning,
} from "../src/api.js";

async function getFreePort(): Promise<number> {
  const { createServer } = await import("node:http");
  return new Promise((resolve) => {
    const srv = createServer();
    srv.listen(0, "localhost", () => {
      const addr = srv.address() as { port: number };
      srv.close(() => resolve(addr.port));
    });
  });
}

describe("Gateway API", () => {
  let port: number;

  beforeEach(async () => {
    mkdirSync(testDir, { recursive: true });
    mkdirSync(join(testDir, ".0xkobold"), { recursive: true });
    writeFileSync(
      join(testDir, ".0xkobold", "gateway-security.json"),
      JSON.stringify({ allowAll: true, requirePairing: false })
    );
    port = await getFreePort();
  });

  afterEach(async () => {
    if (isRunning()) await stopGateway();
    rmSync(testDir, { recursive: true, force: true });
  });

  it("starts the gateway", async () => {
    const status = await startGateway({ port, noAgent: true });
    expect(status.running).toBe(true);
    expect(status.port).toBe(port);
    expect(status.agentConnected).toBe(false);
  });

  it("reports not running before start", () => {
    expect(isRunning()).toBe(false);
    const status = getStatus();
    expect(status.running).toBe(false);
  });

  it("reports running after start", async () => {
    await startGateway({ port, noAgent: true });
    expect(isRunning()).toBe(true);
    const status = getStatus();
    expect(status.running).toBe(true);
  });

  it("stops the gateway", async () => {
    await startGateway({ port, noAgent: true });
    await stopGateway();
    expect(isRunning()).toBe(false);
  });

  it("serves /api/status via HTTP", async () => {
    await startGateway({ port, noAgent: true });

    const res = await fetch(`http://localhost:${port}/api/status`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.running).toBe(true);
    expect(body.agent).toBe(false);
  });

  it("serves /api/sessions via HTTP", async () => {
    await startGateway({ port, noAgent: true });

    const res = await fetch(`http://localhost:${port}/api/sessions`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  it("serves /api/background via HTTP", async () => {
    await startGateway({ port, noAgent: true });

    const res = await fetch(`http://localhost:${port}/api/background`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  it("returns 404 for unknown routes", async () => {
    await startGateway({ port, noAgent: true });

    const res = await fetch(`http://localhost:${port}/api/nonexistent`);
    expect(res.status).toBe(404);
  });

  it("handles OPTIONS preflight", async () => {
    await startGateway({ port, noAgent: true });

    const res = await fetch(`http://localhost:${port}/api/status`, {
      method: "OPTIONS",
    });
    expect(res.status).toBe(204);
  });

  it("returns config", async () => {
    await startGateway({ port, noAgent: true });
    const cfg = getConfig();
    expect(cfg.port).toBe(port);
    expect(cfg.sessions).toBeDefined();
    expect(cfg.security).toBeDefined();
  });
});
