import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "node:path";
import { rmSync, mkdirSync, writeFileSync } from "node:fs";

const testDir = join("/tmp", "pi-gateway-test-security");

vi.mock("node:os", () => ({
  homedir: () => "/tmp/pi-gateway-test-security",
}));

vi.resetModules();

import {
  initSecurityStore,
  generatePairingCode,
  approvePairingCode,
  listPendingPairingCodes,
  isUserAllowed,
  addToAllowlist,
  listAllowlistedUsers,
  checkRateLimit,
  cleanupExpiredCodes,
} from "../src/security/auth.js";

describe("Security / Auth", () => {
  beforeEach(async () => {
    mkdirSync(testDir, { recursive: true });
    mkdirSync(join(testDir, ".0xkobold"), { recursive: true });
    writeFileSync(
      join(testDir, ".0xkobold", "gateway-security.json"),
      JSON.stringify({ allowAll: true, requirePairing: false })
    );
    await initSecurityStore();
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  describe("Pairing Codes", () => {
    it("generates a pairing code", async () => {
      const code = await generatePairingCode("discord", "user-1");
      expect(code).toMatch(/^[A-Z0-9_-]{8}$/);
    });

    it("lists pending pairing codes", async () => {
      const code = await generatePairingCode("discord", "user-1");
      const pending = await listPendingPairingCodes();
      const mine = pending.filter((p) => p.code === code);
      expect(mine).toHaveLength(1);
      expect(mine[0].platform).toBe("discord");
      expect(mine[0].userId).toBe("user-1");
      expect(mine[0].expiresIn).toBeGreaterThan(0);
    });

    it("approves a valid pairing code", async () => {
      const code = await generatePairingCode("telegram", "user-2");
      const success = await approvePairingCode(code);
      expect(success).toBe(true);
    });

    it("rejects an invalid pairing code", async () => {
      const success = await approvePairingCode("INVALID!");
      expect(success).toBe(false);
    });

    it("approving a code removes it from pending", async () => {
      const code = await generatePairingCode("discord", "user-1");
      await approvePairingCode(code);
      const pending = await listPendingPairingCodes();
      expect(pending.find((p) => p.code === code)).toBeUndefined();
    });
  });

  describe("Allowlist", () => {
    it("adds a user to the allowlist", async () => {
      await addToAllowlist("discord", "allowlist-test-user");
      const list = await listAllowlistedUsers();
      const mine = list.filter((u: any) => u.user_id === "allowlist-test-user");
      expect(mine).toHaveLength(1);
    });

    it("lists users filtered by platform", async () => {
      await addToAllowlist("discord", "unique-filter-user-1");
      await addToAllowlist("telegram", "unique-filter-user-2");

      const discordUsers = await listAllowlistedUsers("discord");
      const mine = discordUsers.filter((u: any) => u.user_id === "unique-filter-user-1");
      expect(mine).toHaveLength(1);
    });

    it("isUserAllowed returns true when allowAll is set", async () => {
      const allowed = await isUserAllowed("discord", "anyone");
      expect(allowed).toBe(true);
    });
  });

  describe("Rate Limiting", () => {
    it("allows requests under the limit", async () => {
      for (let i = 0; i < 5; i++) {
        const allowed = await checkRateLimit("test-user", 10, 60000);
        expect(allowed).toBe(true);
      }
    });

    it("blocks requests over the limit", async () => {
      const id = `rl-block-${Date.now()}`;
      for (let i = 0; i < 3; i++) {
        await checkRateLimit(id, 3, 60000);
      }
      const allowed = await checkRateLimit(id, 3, 60000);
      expect(allowed).toBe(false);
    });

    it("resets after the time window", async () => {
      const id = `rl-reset-${Date.now()}`;
      await checkRateLimit(id, 1, 10);
      // Wait for window to pass (10ms window + generous margin)
      await new Promise((r) => setTimeout(r, 200));
      const allowed = await checkRateLimit(id, 1, 10);
      expect(allowed).toBe(true);
    });
  });

  describe("Cleanup", () => {
    it("cleans up expired pairing codes", async () => {
      await generatePairingCode("discord", "user-1");

      // Backdate the code to expire it
      const store = await initSecurityStore();
      store.run("UPDATE pairing_codes SET expires_at = ?", [Date.now() - 1000]);

      const removed = await cleanupExpiredCodes();
      expect(removed).toBeGreaterThanOrEqual(1);
    });
  });
});
