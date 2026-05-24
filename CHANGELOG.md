# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.0] - 2026-05-24

### Added

- Imported `@0xkobold/pi-gateway` v0.6.0 into PrimeCodex as `@gaodes/pi-gateway`.
- Hermes-style messaging gateway exposing Pi across Discord, Telegram, Slack, WhatsApp, Twitch, and WebSocket.
- Per-chat sessions with configurable reset policies (idle, daily, both).
- Allowlist and pairing code security system.
- Background task lifecycle with result delivery.
- Programmatic API (`./api` export) for start/stop outside Pi sessions.
- `/gateway` command with 9 subcommands: start, stop, status, restart, pair, allow, sessions, tasks, config.
- 4 tools: `gateway_status`, `gateway_sessions`, `gateway_background_tasks`, `gateway_pairing`.
- `session_start` hook for UI status bar.

[0.6.0]: https://github.com/0xKobold/0xkobolds/tree/master/packages/pi-gateway
