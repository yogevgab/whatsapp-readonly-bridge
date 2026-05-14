# whatsapp-readonly-bridge

> **⚠️ Unofficial / Research use only.** Uses the unofficial WhatsApp Web protocol through Baileys. This may be restricted by WhatsApp's terms and could put the linked account at risk. Review WhatsApp's current terms and use only with accounts you control. See [Legal Caveats](docs/plan.md#2-legal--platform-caveats).

A **read-only** WhatsApp connector for AI assistants. It links to WhatsApp Web, syncs chats/history into a local SQLite database, and exposes localhost-only read/status surfaces — with **no capability to send messages**, by design.

Built to connect to Hermes Agent and similar AI assistant frameworks.

---

## Current MVP Features

- QR-based WhatsApp Web login (Baileys, multi-device)
- Full read-only chat/history capture by default (`adapter.syncFullHistory: true`, `privacy.includeFromMe: true`)
- Local SQLite persistence (local-first, no cloud)
- Visual local web UI at `GET /ui` for browsing chats/messages
- Read-only API: `GET /health`, authenticated `GET /status`, `GET /chats`, `GET /chats/:jid/messages`
- Read-only invariant guard: write-method routes (`POST`, `PUT`, `PATCH`, `DELETE`) are rejected at registration time
- Allowlist and regex-based redaction pipeline
- Bearer token API auth, localhost-only by default

Planned next milestones include contacts endpoints, SSE streaming, and optional HMAC-signed webhook forwarding. These are tracked in [docs/plan.md](docs/plan.md) and are not claimed as complete yet.

## Quick Start / Login

```bash
# 1. Install dependencies
npm install

# 2. Copy the example config
cp config.example.yml config.yml

# 3. Optional but recommended: set a stable API token in config.yml
# api:
#   bearerToken: "replace-with-a-long-random-token"

# 4. Run locally; first launch prints a QR code
npm run dev
```

Then connect WhatsApp:

1. Open WhatsApp on your phone.
2. Go to **Settings / Menu → Linked Devices → Link a Device**.
3. Scan the QR code printed in the terminal.
4. Keep the bridge running while first-run history sync completes.
5. Open `http://127.0.0.1:3000/ui`.
6. Paste the bearer token into the UI:
   - If `api.bearerToken` is set, use that value.
   - If it is empty, use the auto-generated token printed in the startup logs.

### History sync notes

- The project requests full WhatsApp Web history with Baileys `syncFullHistory: true`.
- It stores both incoming and outgoing messages by default (`privacy.includeFromMe: true`) so the local database can show complete conversations.
- WhatsApp/Baileys can only return the history that WhatsApp Web provides for the linked account/device. Very old or unavailable messages may not be returned by WhatsApp itself.
- First sync can take time for large accounts. Leave the process running until message counts stop increasing.
- The bridge remains read-only: it does not expose send endpoints and does not call WhatsApp send/mutate APIs.

## Documentation

- [Architecture & Implementation Plan](docs/plan.md)
- Current API:
  - `GET /health` — unauthenticated liveness probe
  - `GET /ui` — unauthenticated static local UI shell; data calls still require bearer token
  - `GET /status` — authenticated bridge status (`Authorization: Bearer <token>`)
  - `GET /chats?limit=50&offset=0` — authenticated chat list
  - `GET /chats/:jid/messages?limit=50&before=unixTs` — authenticated messages for one chat

## Tech Stack

TypeScript · Node.js · Fastify · Zod · SQLite (better-sqlite3 + Drizzle ORM) · Pino · Vitest

## License

MIT — see [LICENSE](LICENSE).
Not affiliated with Meta Platforms, Inc. or WhatsApp LLC.
