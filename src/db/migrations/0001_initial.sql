-- chats
CREATE TABLE IF NOT EXISTS chats (
  jid        TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('individual','group')),
  is_allowed INTEGER NOT NULL DEFAULT 1,
  last_msg_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- contacts
CREATE TABLE IF NOT EXISTS contacts (
  jid        TEXT PRIMARY KEY,
  name       TEXT,
  push_name  TEXT,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- messages
CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  chat_jid      TEXT NOT NULL REFERENCES chats(jid),
  sender_jid    TEXT NOT NULL,
  sender_name   TEXT,
  body          TEXT,
  media_type    TEXT,
  media_path    TEXT,
  timestamp     INTEGER NOT NULL,
  is_redacted   INTEGER NOT NULL DEFAULT 0,
  raw_json      TEXT,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_messages_chat_ts ON messages(chat_jid, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_messages_ts ON messages(timestamp DESC);

-- webhook dead-letter queue
CREATE TABLE IF NOT EXISTS webhook_dlq (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  payload    TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  retry_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
