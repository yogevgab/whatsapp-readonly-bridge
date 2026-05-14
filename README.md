# whatsapp-readonly-bridge

> **⚠️ Unofficial / Research use only.** Uses the unofficial WhatsApp Web protocol through Baileys. This may be restricted by WhatsApp's terms and could put the linked account at risk. Review WhatsApp's current terms and use only with accounts you control. See [Legal Caveats](docs/plan.md#2-legal--platform-caveats).

A **read-only** WhatsApp connector for AI assistants. It ingests incoming messages from a local WhatsApp Web session, persists them locally, and exposes localhost-only read/status surfaces — with **no capability to send messages**, by design.

Built to connect to Hermes Agent and similar AI assistant frameworks.

---

## Current MVP Features

- QR-based WhatsApp Web login (Baileys, multi-device)
- Local SQLite persistence (local-first, no cloud)
- Read-only API skeleton: `GET /health`, authenticated `GET /status`
- Read-only invariant guard: write-method routes (`POST`, `PUT`, `PATCH`, `DELETE`) are rejected at registration time
- Allowlist and regex-based redaction pipeline
- Bearer token API auth, localhost-only by default

Planned next milestones include read-only chats/messages/contacts endpoints, SSE streaming, and optional HMAC-signed webhook forwarding. These are tracked in [docs/plan.md](docs/plan.md) and are not claimed as complete yet.

## Quick Start

```bash
# Install dependencies
npm install

# Copy and edit config
cp config.example.yml config.yml

# Run (will print QR code on first launch)
npm run dev
```

Scan the QR code with your WhatsApp app → WhatsApp > Linked Devices > Link a Device.

## Documentation

- [Architecture & Implementation Plan](docs/plan.md)
- Current API:
  - `GET /health` — unauthenticated liveness probe
  - `GET /status` — authenticated bridge status (`Authorization: Bearer <token>`)

## Tech Stack

TypeScript · Node.js · Fastify · Zod · SQLite (better-sqlite3 + Drizzle ORM) · Pino · Vitest

## License

MIT — see [LICENSE](LICENSE).
Not affiliated with Meta Platforms, Inc. or WhatsApp LLC.
