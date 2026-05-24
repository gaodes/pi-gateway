# Code Context — @0xkobold/pi-gateway

## Files Retrieved

1. `package.json` — Package metadata, deps, Pi extension entry point
2. `src/index.ts` — **Extension entry point**: registers 1 command, 4 tools, 1 event hook
3. `src/api.ts` — **Programmatic API**: startGateway/stopGateway/getStatus + HTTP server, WebSocket server, RPC process, adapter initialization, cron
4. `src/db.ts` — SQLite wrapper over `sql.js` (WASM) with deferred flush
5. `src/sessions/store.ts` — Session persistence: getOrCreate, reset policies (idle/daily/both), background sessions
6. `src/security/auth.ts` — Allowlist, pairing codes, rate limiting
7. `src/background/manager.ts` — Background task lifecycle: spawn `pi --json` subprocess, progress, completion, delivery
8. `src/adapters/base.ts` — `BaseAdapter` abstract class + `PlatformMessage`, `AdapterCallbacks` interfaces
9. `src/adapters/discord.ts` — Discord adapter: WebSocket gateway, heartbeat, message handling, slash commands
10. `src/adapters/telegram.ts` (328 lines) — Telegram adapter: polling/webhook modes
11. `src/adapters/slack.ts` (312 lines) — Slack adapter: webhook + bot token
12. `src/adapters/twitch.ts` (315 lines) — Twitch adapter: IRC + Helix API
13. `src/adapters/whatsapp.ts` (295 lines) — WhatsApp adapter: `@whiskeysockets/baileys`-style (uses `makeWASocket`)
14. `src/adapters/websocket.ts` — WebSocket client adapter for web platforms
15. `tsconfig.json` — ES2022, ESNext modules, Bun types, strict off

## What It Does

Pi-gateway is a **Hermes-style messaging gateway** that exposes a Pi agent across multiple chat platforms (Discord, Telegram, Slack, WhatsApp, Twitch, WebSocket). It runs as a background HTTP/WebSocket server that:

- Routes messages from platform adapters to a Pi RPC subprocess
- Maintains per-chat sessions with configurable reset policies (idle timeout, daily reset)
- Provides a pairing/allowlist security system for user access control
- Supports background tasks that run commands in isolated sessions and deliver results back to the originating platform
- Exposes a programmatic API (`/api` export) for starting/stopping outside a Pi session

## Package Metadata

| Field            | Value                                        |
| ---------------- | -------------------------------------------- |
| **Name**         | `@0xkobold/pi-gateway`                       |
| **Version**      | `0.6.0`                                      |
| **License**      | MIT                                          |
| **Author**       | 0xKobold                                     |
| **Type**         | ESM (`"type": "module"`)                     |
| **Main**         | `dist/index.js`                              |
| **Types**        | `dist/index.d.ts`                            |
| **Pi extension** | `pi.extensions: ["./dist/index.js"]`         |
| **Repository**   | `https://github.com/0xKobold/pi-gateway.git` |

### Dependencies

| Package  | Version   | Purpose                                         |
| -------- | --------- | ----------------------------------------------- |
| `sql.js` | `^1.14.1` | WASM-based SQLite for cross-runtime persistence |
| `ws`     | `^8.18.0` | WebSocket server/client                         |

### Peer Dependencies

| Package                         | Version    | Purpose                                           |
| ------------------------------- | ---------- | ------------------------------------------------- |
| `@mariozechner/pi-coding-agent` | `>=0.65.0` | Pi extension API                                  |
| `@sinclair/typebox`             | `>=0.32.0` | JSON Schema / type validation for tool parameters |

### Dev Dependencies

`@types/node`, `@types/ws`, `@types/sql.js`, `bun-types`, `tsx`, `typescript@^6.0.2`

## File Structure

```
pi-gateway/
├── package.json              # npm package, Pi extension config
├── tsconfig.json             # TypeScript config (ES2022, Bun types)
├── README.md                 # Full documentation
└── src/
    ├── index.ts              # Extension entry: registers command, tools, hook
    ├── api.ts                # Programmatic API + HTTP/WS server + RPC + adapters
    ├── db.ts                 # SQLite wrapper over sql.js
    ├── sessions/
    │   ├── index.ts          # Re-exports
    │   └── store.ts          # Session CRUD, reset policy logic
    ├── security/
    │   ├── index.ts          # Re-exports
    │   └── auth.ts           # Allowlist, pairing codes, rate limiting
    ├── background/
    │   ├── index.ts          # Re-exports
    │   └── manager.ts        # Background task lifecycle
    └── adapters/
        ├── index.ts          # Re-exports all adapters
        ├── base.ts           # BaseAdapter abstract class
        ├── discord.ts        # Discord adapter (gateway WebSocket)
        ├── telegram.ts       # Telegram adapter (polling/webhook)
        ├── slack.ts          # Slack adapter
        ├── twitch.ts         # Twitch adapter (IRC + Helix)
        ├── whatsapp.ts       # WhatsApp adapter (baileys-style)
        └── websocket.ts      # WebSocket client adapter
```

## Tech Stack

| Aspect             | Detail                                                                              |
| ------------------ | ----------------------------------------------------------------------------------- |
| **Language**       | TypeScript (ES2022, ESNext modules)                                                 |
| **Build**          | `tsc` — straightforward compile to `dist/`                                          |
| **Runtime**        | Node.js or Bun (uses `sql.js` WASM for cross-runtime, `bun-types` included)         |
| **Database**       | SQLite via `sql.js` (WASM) — 3 DBs: sessions, security, background tasks            |
| **Network**        | `ws` for WebSocket, `node:http` for HTTP server                                     |
| **Pi integration** | `@mariozechner/pi-coding-agent` extension API, `@sinclair/typebox` for tool schemas |

## Pi Extension Surface

### Command Registered (1)

| Command    | Subcommands                                                                          | Description                               |
| ---------- | ------------------------------------------------------------------------------------ | ----------------------------------------- |
| `/gateway` | `start`, `stop`, `status`, `restart`, `pair`, `allow`, `sessions`, `tasks`, `config` | Manage the Hermes-style messaging gateway |

### Tools Registered (4)

All registered via `pi.registerTool()` with `@sinclair/typebox` schemas.

| Tool                       | Parameters                                                                 | Description                                                                               |
| -------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `gateway_status`           | `{}` (none)                                                                | Check gateway running state, adapter count, client count, session count, agent connection |
| `gateway_sessions`         | `{}` (none)                                                                | List all active gateway sessions (id, platform, channel, lastActivity)                    |
| `gateway_background_tasks` | `{ status?: string }`                                                      | List/manage background tasks with optional status filter                                  |
| `gateway_pairing`          | `{ action: "generate" \| "list" \| "approve", platform?, userId?, code? }` | Generate, list, or approve pairing codes for platform user access                         |

### Hooks Subscribed (1)

| Event           | Handler                       | Purpose                                                                               |
| --------------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| `session_start` | `pi.on("session_start", ...)` | Stores `ExtensionContext` in `globalCtx`, calls `updateStatus()` to set UI status bar |

### Keybindings

**None registered.**

### Skills Shipped

**None.** No `skills/` directory, no `pi.skills` key in `package.json`.

### Settings/Configuration

**Does not use `prime-settings.json`.** Uses its own config file at `~/.0xkobold/gateway/config.json`. This is a legacy/0xKobold-specific path, not PrimeCodex standard.

Key settings keys in `GatewayConfig`:

| Key                       | Default       | Description                             |
| ------------------------- | ------------- | --------------------------------------- |
| `port`                    | `3847`        | HTTP/WS server port                     |
| `host`                    | `"localhost"` | Bind host                               |
| `tokens`                  | `[]`          | Auth bearer tokens                      |
| `corsOrigins`             | `["*"]`       | CORS allowed origins                    |
| `enableWebSocket`         | `true`        | Enable WS server                        |
| `enableHttp`              | `true`        | Enable HTTP API                         |
| `security.allowAll`       | `true`        | Allow all users without allowlist check |
| `security.requirePairing` | `false`       | Require pairing flow                    |
| `sessions.resetPolicy`    | `"idle"`      | `"idle"`, `"daily"`, or `"both"`        |
| `sessions.dailyHour`      | `4`           | Hour for daily reset                    |
| `sessions.idleMinutes`    | `1440`        | Idle timeout in minutes (24h)           |
| `platforms.discord`       | disabled      | Discord bot config                      |
| `platforms.twitch`        | disabled      | Twitch bot config                       |
| `platforms.telegram`      | disabled      | Telegram bot config                     |
| `platforms.slack`         | disabled      | Slack bot config                        |
| `platforms.whatsapp`      | disabled      | WhatsApp bot config                     |

### Local Storage (SQLite)

| Path                                      | Purpose                               |
| ----------------------------------------- | ------------------------------------- |
| `~/.0xkobold/gateway-sessions.db`         | Session data                          |
| `~/.0xkobold/gateway-security.db`         | Allowlist, pairing codes, rate limits |
| `~/.0xkobold/gateway-background-tasks.db` | Background task records               |
| `~/.0xkobold/gateway/config.json`         | Gateway configuration                 |
| `~/.0xkobold/gateway-security.json`       | Security configuration override       |

### Programmatic API (secondary export `./api`)

Exported from `src/api.ts` via `package.json` `exports["./api"]`:

| Export                                      | Type                                            | Description                                 |
| ------------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| `startGateway(opts?)`                       | `async (StartGatewayOptions?) => GatewayStatus` | Start HTTP/WS server, adapters, RPC process |
| `stopGateway()`                             | `async () => void`                              | Graceful shutdown                           |
| `isGatewayRunning(port?)`                   | `async (number?) => boolean`                    | Check if a gateway is already running       |
| `getStatus()`                               | `() => GatewayStatus`                           | Current status snapshot                     |
| `getConfig()`                               | `() => GatewayConfig`                           | Current configuration                       |
| `isRunning()`                               | `() => boolean`                                 | Sync running check                          |
| `getAdapter(platform)`                      | `(string) => BaseAdapter \| undefined`          | Get adapter by platform name                |
| `getAdapters()`                             | `() => Map<string, BaseAdapter>`                | All active adapters                         |
| `sendMessage(platform, channelId, content)` | `async (...) => boolean`                        | Send through platform adapter               |
| `broadcast(event, data)`                    | `(string, unknown) => void`                     | Broadcast to all WS clients                 |

## Architecture

```
Extension entry (src/index.ts)
  ├─ Registers /gateway command → subcommand switch
  ├─ Registers 4 tools → gateway_status, gateway_sessions, gateway_background_tasks, gateway_pairing
  ├─ Subscribes to session_start → sets UI status bar
  └─ Re-exports programmatic API

Programmatic core (src/api.ts)
  ├─ startGateway()
  │   ├─ Load config from ~/.0xkobold/gateway/config.json
  │   ├─ Init 3 SQLite stores (sessions, security, background)
  │   ├─ Create HTTP server (REST API endpoints)
  │   ├─ Create WebSocket server (client connections)
  │   ├─ Spawn pi RPC process (stdin/stdout JSON protocol)
  │   ├─ Initialize platform adapters from config
  │   └─ Start 60s cron (deliver background results, touch sessions)
  ├─ Platform adapters → each implements BaseAdapter
  │   ├─ Discord: WebSocket gateway + REST API
  │   ├─ Telegram: long-polling or webhook
  │   ├─ Slack: webhook or bot token
  │   ├─ Twitch: IRC + Helix API
  │   ├─ WhatsApp: baileys-style socket
  │   └─ WebSocket: client-side adapter
  └─ Message flow: adapter.onMessage → session lookup → allowlist check → RPC prompt

Session management (src/sessions/store.ts)
  └─ Per (platform, channelId) → create or reuse session
      ├─ Reset policy: idle (timeout) / daily (hour) / both
      └─ Background sessions linked to parent

Security (src/security/auth.ts)
  ├─ Allowlist per (platform, userId)
  ├─ Pairing codes (8-char, 1h expiry)
  └─ Rate limiting per identifier (60 req/min default)

Background tasks (src/background/manager.ts)
  └─ Spawn `pi --json --no-stream <command>` → track progress → deliver result to originating adapter
```

## License

**MIT** — `package.json` license field: `"MIT"`

## README Summary

README covers: installation via `pi install`, features (per-chat sessions, reset policies, persistence, background tasks, security, rate limiting, multi-platform adapters), architecture diagram, all 9 `/gateway` subcommands, 4 tools, programmatic API reference, session reset policy details, security allowlist/pairing flow, configuration schema, local storage paths, and local development instructions.

## PrimeCodex Catalog Notes

- **No `.upstream.json`** — not yet PrimeCodex-compliant
- **No `CHANGELOG.md`** — not yet PrimeCodex-compliant
- **No `prime-settings.json`** — uses `~/.0xkobold/gateway/config.json` (0xKobold convention)
- **No skills shipped** — no `skills/` directory or `pi.skills` metadata
- **No keybindings** registered
- **Scope**: `@0xkobold/` (not `@gaodes/`) — this is an upstream 0xKobold package, not a NoxPrime-authored one
- **Build**: `tsc` → `dist/`
- **Tests**: basic test runner via `npx tsx tests/index.ts` (no `bun:test`)

## Start Here

Open `src/index.ts` — this is the extension entry point that registers every Pi surface (command, tools, hook). Then `src/api.ts` for the full server/RPC/adapter lifecycle.
