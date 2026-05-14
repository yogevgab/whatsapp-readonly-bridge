# whatsapp-readonly-bridge — Architecture & Implementation Plan

> **Status**: MVP skeleton implemented; later milestones planned
> **Date**: 2026-05-14
> **Tech stack**: TypeScript · Node.js · Fastify · Zod · SQLite (better-sqlite3 + Drizzle ORM) · Pino · Vitest

---

## 1. Goal & Guiding Principles

A **read-only** WhatsApp connector that ingests messages from a local WhatsApp Web session, persists them locally, and exposes read-only API surfaces for AI assistants (e.g. Hermes). The public API **cannot send messages** — by design, not by convention. REST message/query endpoints, SSE, and optional webhooks are planned milestones beyond the current MVP skeleton.

| Principle | Implication |
|---|---|
| Read-only by design | No send/delete/react endpoint exists; no capability stub |
| Local-first | Default: bind to 127.0.0.1; no data leaves the machine without explicit config |
| Privacy-first | Allowlist and redaction pipeline before any data reaches the API layer |
| Adapter pattern | WhatsApp Web (Baileys) is one adapter; official WABA or future adapters are others |
| Open-source publishable | No proprietary keys or secrets committed; clear legal/risk disclosure |

---

## 2. Legal & Platform Caveats

> **Read this before using or distributing.**

- **WhatsApp Terms of Service**: The project uses the unofficial WhatsApp Web protocol through Baileys. This may be restricted by WhatsApp's current terms and could put linked accounts at risk. Review the current terms before use and prefer accounts you control for testing.
- **No warranty**: This software is provided AS IS for personal research and education. The authors accept no liability.
- **Not affiliated** with Meta Platforms, Inc. or WhatsApp LLC.
- **GDPR / privacy law**: Persisting other people's messages locally may carry legal obligations depending on jurisdiction. You are responsible for compliance.
- **Preferred alternative**: For production or commercial use, use the [official WhatsApp Business API](https://developers.facebook.com/docs/whatsapp/). An official adapter is planned (see Milestone 6).
- **License**: MIT. Contributions welcome. See `CONTRIBUTING.md`.

---

## 3. Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│                    WhatsApp Adapter Layer                      │
│   Baileys (multi-device WA Web)  │  future: WABA official API │
│   src/adapters/baileys/          │  src/adapters/waba/        │
└──────────────────────┬─────────────────────────────────────────┘
                       │ RawMessageEvent
                       ▼
┌────────────────────────────────────────────────────────────────┐
│                    Ingestion Pipeline                          │
│   Normalizer → Allowlist Filter → Redaction Engine            │
│   src/pipeline/                                                │
└──────────────────────┬─────────────────────────────────────────┘
                       │ NormalizedMessage (clean, possibly redacted)
                       ▼
┌────────────────────────────────────────────────────────────────┐
│                    Persistence Layer                           │
│   SQLite via better-sqlite3 + Drizzle ORM                     │
│   src/db/                  data/bridge.db                      │
└──────────────────┬─────────────────┬───────────────────────────┘
                   │                 │
         ┌─────────▼──────┐  ┌───────▼───────────────┐
         │   REST API     │  │   SSE Event Stream    │
         │   (Fastify)    │  │   GET /stream         │
         │ src/api/routes │  │ src/api/routes/stream │
         └─────────┬──────┘  └───────┬───────────────┘
                   └────────┬────────┘
                            │ (read-only; no write routes exist)
                            ▼
              ┌─────────────────────────┐
              │   Webhook Forwarder     │  (optional, off by default)
              │   HMAC-signed HTTP POST │
              │   src/webhook/          │
              └─────────────────────────┘
                            │
                            ▼
                  AI assistant / Hermes
```

### Key invariants enforced in code

1. The `WhatsAppAdapter` interface exposes only `onMessage`, `onChatUpdate`, `onConnectionStatus` — no send method.
2. All Fastify routes are `GET` or `HEAD`. Any `POST`/`PUT`/`DELETE` route registration throws at startup in test mode.
3. Webhook payloads are assembled from the `NormalizedMessage` type, which is produced **after** the redaction pipeline — raw WhatsApp payloads never leave the process.

---

## 4. Component Design

### 4.1 WhatsApp Adapter — Baileys

Library: **`@whiskeysockets/baileys`** (MIT, actively maintained, multi-device, no Puppeteer).

Why Baileys over `whatsapp-web.js`:
- No Chrome/Puppeteer dependency (lighter, more reliable in headless/server environments)
- Supports WA multi-device protocol (phone can go offline; bridge stays connected)
- Typed event bus; easier to map to normalized types

Auth: QR code on first run, credentials persisted to `data/auth/` (gitignored). On reconnect, re-uses stored credentials.

```
src/adapters/
  base.ts          # WhatsAppAdapter interface + shared event types
  baileys/
    index.ts       # BaileysAdapter: connects, emits normalized events
    auth.ts        # file-based auth state store
    mapper.ts      # baileys proto events → RawMessageEvent
  types.ts         # RawMessageEvent, RawChatEvent, ConnectionStatus
```

**`WhatsAppAdapter` interface** (abridged):
```typescript
interface WhatsAppAdapter {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): ConnectionStatus;
  on(event: 'message', handler: (e: RawMessageEvent) => void): this;
  on(event: 'chat.update', handler: (e: RawChatEvent) => void): this;
  on(event: 'connection', handler: (s: ConnectionStatus) => void): this;
  // Intentionally no: send(), sendReaction(), deleteMessage(), etc.
}
```

### 4.2 Ingestion Pipeline

Three sequential stages; each is a pure function `(input) => output | null` (null = drop message).

```
src/pipeline/
  normalizer.ts   # RawMessageEvent → NormalizedMessage
  allowlist.ts    # NormalizedMessage → NormalizedMessage | null
  redaction.ts    # NormalizedMessage → NormalizedMessage (body may be scrubbed)
  index.ts        # compose(normalize, allowlist, redact)
```

**`NormalizedMessage`**:
```typescript
interface NormalizedMessage {
  id: string;            // WhatsApp message ID
  chatJid: string;       // JID of the chat
  chatName: string;
  senderJid: string;
  senderName: string;
  body: string | null;   // text (post-redaction)
  mediaType: MediaType | null;
  mediaLocalPath: string | null;  // set only if media was downloaded
  timestamp: Date;
  isGroup: boolean;
  isRedacted: boolean;
  rawJson?: string;      // stored only if config.db.storeRaw is true
}
```

**Allowlist filter**: If `privacy.allowlist.enabled = true`, drops messages from chats not in `privacy.allowlist.jids[]`. Default: disabled (all chats pass).

**Redaction engine**: Applies configured regex patterns to `body`. Matched text replaced with `[REDACTED:<ruleName>]`. Built-in rules (opt-in): credit card numbers, SSNs, phone numbers. Custom rules configurable via YAML.

### 4.3 Persistence (SQLite + Drizzle)

```
src/db/
  schema.ts        # Drizzle table definitions
  migrations/
    0001_initial.sql
  repository.ts    # typed query functions (no raw SQL in routes)
```

**Schema**:

```sql
-- chats
CREATE TABLE chats (
  jid        TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('individual','group')),
  is_allowed INTEGER NOT NULL DEFAULT 1,
  last_msg_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- contacts
CREATE TABLE contacts (
  jid        TEXT PRIMARY KEY,
  name       TEXT,
  push_name  TEXT,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- messages
CREATE TABLE messages (
  id            TEXT PRIMARY KEY,
  chat_jid      TEXT NOT NULL REFERENCES chats(jid),
  sender_jid    TEXT NOT NULL,
  sender_name   TEXT,
  body          TEXT,
  media_type    TEXT,
  media_path    TEXT,
  timestamp     INTEGER NOT NULL,
  is_redacted   INTEGER NOT NULL DEFAULT 0,
  raw_json      TEXT,    -- null unless config.db.storeRaw = true
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_messages_chat_ts ON messages(chat_jid, timestamp DESC);
CREATE INDEX idx_messages_ts ON messages(timestamp DESC);

-- webhook dead-letter queue
CREATE TABLE webhook_dlq (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  payload    TEXT NOT NULL,  -- JSON
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  retry_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
```

### 4.4 REST & SSE API (Fastify)

**Base URL**: `http://127.0.0.1:3000` (default; configurable but warns if non-localhost)

**Authentication**: Bearer token in `Authorization: Bearer <token>` header. Token is required and auto-generated + printed on first run if not set in config. No token = 401 on all routes.

**Routes**:

```
GET  /health                         # 200 {ok:true} — no auth required (for probes)
GET  /status                         # connection status, phone number, uptime, message count

GET  /chats                          # ?limit=50&cursor=<opaque> — paginated
GET  /chats/:jid                     # single chat
GET  /chats/:jid/messages            # ?limit=50&before=<ts>&after=<ts>

GET  /messages/:id                   # single message

GET  /contacts                       # paginated

GET  /stream                         # SSE — event: message.new | chat.update | connection
                                     #       data: NormalizedMessage | ChatUpdate | ConnectionStatus

GET  /config                         # current effective config (secrets redacted)
```

All list endpoints support cursor-based pagination (`cursor` param, opaque base64-encoded offset). Responses are `application/json`. SSE endpoint is `text/event-stream`.

**No** `POST`, `PUT`, `PATCH`, or `DELETE` routes exist. A startup check asserts this.

### 4.5 Webhook Forwarder

```
src/webhook/
  forwarder.ts    # HTTP POST with retry + DLQ
  signer.ts       # HMAC-SHA256 signature: X-Bridge-Signature-256
```

Payload:
```json
{
  "event": "message.new",
  "timestamp": "2026-05-14T10:00:00.000Z",
  "data": { /* NormalizedMessage */ }
}
```

Header: `X-Bridge-Signature-256: sha256=<hex-hmac>` (same pattern as GitHub webhooks).

Retry: exponential backoff, up to `config.webhook.retryAttempts` (default 3). Failed deliveries go to `webhook_dlq` and are retried by a background job that runs every 60 seconds.

---

## 5. Configuration

File: `config.yml` (or `config.json`). All keys can be overridden via environment variables using the `BRIDGE_` prefix (e.g. `BRIDGE_API_PORT=8080`).

```yaml
adapter:
  type: baileys          # only option in MVP; future: waba
  authDir: ./data/auth

database:
  path: ./data/bridge.db
  storeRaw: false        # if true, original WA JSON stored in messages.raw_json

api:
  host: 127.0.0.1        # WARN if changed to 0.0.0.0
  port: 3000
  bearerToken: ""        # REQUIRED. Auto-generated + printed on first run if empty.

privacy:
  allowlist:
    enabled: false
    jids: []             # ["1234567890@s.whatsapp.net", "12345-67890@g.us"]
  redaction:
    enabled: true
    builtinRules:
      creditCard: false  # opt-in
      ssn: false
      phoneNumbers: false
    customRules: []
    # - name: myRule
    #   pattern: 'regex here'

media:
  download: false        # auto-download incoming media
  storagePath: ./data/media
  maxSizeMb: 50

webhook:
  enabled: false
  url: ""                # must be HTTPS in non-dev mode
  secret: ""             # HMAC signing key — treat as password
  events: [message.new]
  retryAttempts: 3
  timeoutMs: 5000

log:
  level: info            # trace|debug|info|warn|error
  pretty: false          # true for local dev (pino-pretty)
```

Config is loaded and validated with **Zod** at startup; hard exit with clear error message on schema violation.

---

## 6. Threat Model

### Assets
- WhatsApp session credentials (`data/auth/`) — allow reading all WA messages
- Persisted message database (`data/bridge.db`) — full message history
- Webhook secret — allows forging delivery confirmations
- API bearer token — read access to all ingested data

### Threat Actors & Mitigations

| Threat | Impact | Mitigation |
|---|---|---|
| Session auth file stolen | Full WA account read access | Restrict `data/auth/` to `700`; document to use FDE; future: encrypt with KDF |
| DB file stolen | Full message history | Restrict `data/bridge.db` to `600`; `storeRaw: false` by default reduces exposure |
| API token leaked | Read access to all API data | Token stored only in config (not in code); rotate with env var |
| Webhook intercepted in transit | Message content exposure | Enforce HTTPS for webhook URL (warn/block on HTTP in non-dev mode); HMAC signature |
| SSRF via webhook URL | Internal network scanning | Validate webhook URL against SSRF blocklist (link-local, loopback, RFC1918 blocked by default) |
| Malformed WA message causes crash/injection | DoS or log injection | Normalize & validate all WA input through Zod before persistence; pino auto-escapes |
| Process compromise | All of the above | Principle of least privilege; run as non-root; future: sandbox with seccomp |
| Linked device noticed by contacts | Social/OPSEC | Document: Baileys appears as a linked device; contacts with "linked devices" visibility can see it |
| Account ban by WhatsApp | Service disruption | Document risk prominently; do not spam or send messages; rate-limit ingestion logging |

### Out of scope for MVP
- At-rest encryption of `bridge.db` (planned, post-MVP)
- Multi-tenant isolation
- Network egress firewall
- Formal audit

---

## 7. Repository Structure

```
whatsapp-readonly-bridge/
├── docs/
│   ├── plan.md                  # this file
│   ├── threat-model.md          # expanded threat model (link from README)
│   └── api-reference.md         # auto-generated or hand-written API docs
│
├── src/
│   ├── adapters/
│   │   ├── base.ts              # WhatsAppAdapter interface
│   │   ├── types.ts             # RawMessageEvent, RawChatEvent, ConnectionStatus
│   │   └── baileys/
│   │       ├── index.ts         # BaileysAdapter class
│   │       ├── auth.ts          # file-based auth state (useMultiFileAuthState)
│   │       └── mapper.ts        # baileys events → RawMessageEvent
│   │
│   ├── pipeline/
│   │   ├── index.ts             # compose pipeline stages
│   │   ├── normalizer.ts        # RawMessageEvent → NormalizedMessage
│   │   ├── allowlist.ts         # drop messages not in allowlist
│   │   └── redaction.ts         # apply redaction rules to body
│   │
│   ├── db/
│   │   ├── schema.ts            # Drizzle table definitions
│   │   ├── migrations/
│   │   │   └── 0001_initial.sql
│   │   ├── client.ts            # better-sqlite3 + drizzle setup
│   │   └── repository.ts        # typed query functions
│   │
│   ├── api/
│   │   ├── server.ts            # Fastify instance setup, plugin registration
│   │   ├── middleware/
│   │   │   └── auth.ts          # bearer token hook
│   │   └── routes/
│   │       ├── health.ts
│   │       ├── status.ts
│   │       ├── chats.ts
│   │       ├── messages.ts
│   │       ├── contacts.ts
│   │       ├── stream.ts        # SSE
│   │       └── config.ts
│   │
│   ├── webhook/
│   │   ├── forwarder.ts         # HTTP POST + retry
│   │   ├── signer.ts            # HMAC-SHA256
│   │   └── dlq.ts               # dead-letter queue background job
│   │
│   ├── config/
│   │   ├── schema.ts            # Zod config schema
│   │   └── loader.ts            # load YAML + env overrides + validate
│   │
│   ├── logger.ts                # pino instance (singleton)
│   ├── events.ts                # in-process EventEmitter for pipeline → API bridge
│   └── index.ts                 # main entrypoint: wire everything, start server
│
├── tests/
│   ├── unit/
│   │   ├── pipeline/
│   │   │   ├── allowlist.test.ts
│   │   │   └── redaction.test.ts
│   │   ├── webhook/
│   │   │   └── signer.test.ts
│   │   └── config/
│   │       └── loader.test.ts
│   └── integration/
│       ├── api/
│       │   ├── chats.test.ts
│       │   ├── messages.test.ts
│       │   └── stream.test.ts
│       └── db/
│           └── repository.test.ts
│
├── data/                        # gitignored entirely
│   ├── bridge.db
│   ├── auth/
│   └── media/
│
├── .env.example                 # documents env var names, no real values
├── .gitignore
├── config.example.yml
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .eslintrc.cjs
├── .prettierrc
├── Dockerfile                   # optional, Milestone 5
├── docker-compose.yml           # optional, Milestone 5
├── LICENSE                      # MIT
├── CONTRIBUTING.md
└── README.md
```

`data/` is gitignored unconditionally. A pre-commit hook verifies no file from `data/` is staged.

---

## 8. Key Dependencies

| Package | Version | Purpose |
|---|---|---|
| `@whiskeysockets/baileys` | `^6.x` | WhatsApp Web protocol adapter |
| `fastify` | `^5.x` | HTTP server |
| `@fastify/sensible` | `^6.x` | Error helpers, HTTP status codes |
| `zod` | `^3.x` | Runtime config validation, request param validation |
| `better-sqlite3` | `^11.x` | SQLite driver (sync, simpler than async for this use case) |
| `drizzle-orm` | `^0.40.x` | Type-safe query builder over better-sqlite3 |
| `drizzle-kit` | `^0.30.x` | Migration generator |
| `pino` | `^9.x` | Structured logging |
| `pino-pretty` | `^13.x` | Dev log formatting (devDependency) |
| `yaml` | `^2.x` | Config file parsing |
| `vitest` | `^3.x` | Test runner |
| `typescript` | `^5.x` | |
| `tsx` | `^4.x` | TS execution for dev/scripts |

---

## 9. Milestones

### Milestone 0 — Repo Scaffold *(do now)*
- [ ] `package.json` with all deps
- [ ] `tsconfig.json`
- [ ] `vitest.config.ts`
- [ ] `.gitignore` (must include `data/`, `*.db`, `auth/`)
- [ ] `config.example.yml`
- [ ] `.env.example`
- [ ] `src/logger.ts`
- [ ] `src/config/schema.ts` (Zod)
- [ ] `src/config/loader.ts`
- [ ] `README.md` skeleton
- [ ] GitHub Actions CI: typecheck + vitest

### Milestone 1 — SQLite + Baileys Adapter *(~1 week)*
- [ ] `src/db/schema.ts` (Drizzle table definitions)
- [ ] `src/db/migrations/0001_initial.sql`
- [ ] `src/db/client.ts`
- [ ] `src/db/repository.ts` (insert/query functions)
- [ ] `src/adapters/base.ts` + `types.ts`
- [ ] `src/adapters/baileys/auth.ts`
- [ ] `src/adapters/baileys/mapper.ts`
- [ ] `src/adapters/baileys/index.ts`
- [ ] `src/index.ts` (connect adapter → insert to DB, no API yet)
- Manual test: scan QR, receive a message, verify it appears in DB

### Milestone 2 — Pipeline *(~3 days)*
- [ ] `src/pipeline/normalizer.ts`
- [ ] `src/pipeline/allowlist.ts`
- [ ] `src/pipeline/redaction.ts`
- [ ] `src/pipeline/index.ts`
- [ ] `src/events.ts` (EventEmitter connecting pipeline → downstream)
- Unit tests for each pipeline stage

### Milestone 3 — REST & SSE API *(~1 week)*
- [ ] `src/api/server.ts` (Fastify setup, bearer auth hook)
- [ ] `src/api/middleware/auth.ts`
- [ ] `src/api/routes/health.ts`
- [ ] `src/api/routes/status.ts`
- [ ] `src/api/routes/chats.ts` (list + single)
- [ ] `src/api/routes/messages.ts` (by chat + single)
- [ ] `src/api/routes/contacts.ts`
- [ ] `src/api/routes/stream.ts` (SSE)
- [ ] `src/api/routes/config.ts`
- Integration tests (Fastify inject, SQLite in-memory)
- Startup assertion: no POST/PUT/DELETE routes registered

### Milestone 4 — Webhook Forwarder *(~3 days)*
- [ ] `src/webhook/signer.ts`
- [ ] `src/webhook/forwarder.ts`
- [ ] `src/webhook/dlq.ts` (background retry job)
- Unit tests for HMAC signing
- Integration test: mock HTTP server, verify payload + signature

### Milestone 5 — Hardening & Polish *(~1 week)*
- [ ] SSRF protection for webhook URL
- [ ] `data/` permission enforcement on startup
- [ ] Bearer token auto-generation on first run
- [ ] Docker + docker-compose
- [ ] `docs/api-reference.md`
- [ ] Full test coverage sweep
- [ ] `CONTRIBUTING.md`
- v0.1.0 tag + GitHub release

### Milestone 6 — Future (post-MVP)
- Official WhatsApp Business API adapter
- At-rest encryption for `bridge.db` (SQLCipher or application-layer)
- Web UI dashboard (read-only message browser)
- Multi-account support
- Hermes plugin manifest

---

## 10. First Implementation Tasks (Ordered)

These are the exact first tasks to execute when starting to code, in order:

1. **`package.json`**: init with all dependencies from §8; add scripts: `dev`, `build`, `test`, `typecheck`, `db:generate`, `db:migrate`
2. **`tsconfig.json`**: `"target": "ES2022"`, `"module": "Node16"`, strict mode, `"outDir": "dist"`
3. **`vitest.config.ts`**: include `tests/**/*.test.ts`; set `globals: true`
4. **`.gitignore`**: include `data/`, `node_modules/`, `dist/`, `.env`, `*.db`
5. **`src/logger.ts`**: export singleton pino instance; read `LOG_LEVEL` + `LOG_PRETTY` from env
6. **`src/config/schema.ts`**: full Zod schema for `Config` matching §5
7. **`src/config/loader.ts`**: load `config.yml` (or `CONFIG_PATH` env), merge env overrides, parse with Zod, throw on invalid
8. **`src/adapters/types.ts`**: `RawMessageEvent`, `RawChatEvent`, `ConnectionStatus` types
9. **`src/adapters/base.ts`**: `WhatsAppAdapter` interface — events only, no send methods
10. **`src/db/schema.ts`**: Drizzle schema for `chats`, `contacts`, `messages`, `webhook_dlq`
11. **`src/db/client.ts`**: open better-sqlite3 DB, run pending migrations, export `db`
12. **`src/db/repository.ts`**: `insertMessage`, `listMessages`, `getChat`, `listChats`, `upsertContact`
13. **`src/adapters/baileys/auth.ts`**: wrap Baileys `useMultiFileAuthState` for `config.adapter.authDir`
14. **`src/adapters/baileys/mapper.ts`**: map Baileys `messages.upsert` event → `RawMessageEvent[]`
15. **`src/adapters/baileys/index.ts`**: `BaileysAdapter` implementing `WhatsAppAdapter`; emit QR to stdout for scanning
16. **`src/pipeline/normalizer.ts`**: `RawMessageEvent → NormalizedMessage`
17. **`src/pipeline/allowlist.ts`**: filter by `config.privacy.allowlist`
18. **`src/pipeline/redaction.ts`**: apply regex rules, set `isRedacted` flag
19. **`src/pipeline/index.ts`**: compose the three stages
20. **`src/events.ts`**: `BridgeEventBus` (typed EventEmitter) for `message` events
21. **`src/api/server.ts`**: Fastify instance, register sensible, bearer-auth hook, startup no-write assertion
22. **`src/api/routes/health.ts`** + **`status.ts`**: first two working endpoints
23. **`src/index.ts`**: wire config → logger → DB → adapter → pipeline → event bus → API server; graceful shutdown

After task 23, the system should: scan QR, ingest messages, persist to SQLite, serve `GET /health` and `GET /status`. Everything else builds on this working skeleton.

---

## 11. Open Questions

- **Media handling**: Should the API serve media files directly (with auth), or only expose local file paths? Leaning toward paths-only for MVP to avoid bandwidth/complexity.
- **Message history backfill**: Baileys can request historical messages. Should we do a backfill on first connect? Risks: high volume, unclear depth. Recommend: off by default, opt-in flag.
- **Group metadata**: Group names, participant lists — should these be stored and exposed? Privacy implication: group membership is sensitive. Recommend: store group name only, not participant list, in MVP.
- **Hermes integration spec**: What exact format does Hermes expect for webhook payloads? May need an adapter/transform layer. Defer to a Hermes-specific plugin module.
