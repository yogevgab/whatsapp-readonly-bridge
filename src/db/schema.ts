import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const chats = sqliteTable('chats', {
  jid: text('jid').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ['individual', 'group'] }).notNull(),
  isAllowed: integer('is_allowed', { mode: 'boolean' }).notNull().default(true),
  lastMsgAt: integer('last_msg_at'),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const contacts = sqliteTable('contacts', {
  jid: text('jid').primaryKey(),
  name: text('name'),
  pushName: text('push_name'),
  isBlocked: integer('is_blocked', { mode: 'boolean' })
    .notNull()
    .default(false),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    chatJid: text('chat_jid')
      .notNull()
      .references(() => chats.jid),
    senderJid: text('sender_jid').notNull(),
    senderName: text('sender_name'),
    body: text('body'),
    mediaType: text('media_type'),
    mediaPath: text('media_path'),
    timestamp: integer('timestamp').notNull(),
    isRedacted: integer('is_redacted', { mode: 'boolean' })
      .notNull()
      .default(false),
    rawJson: text('raw_json'),
    createdAt: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index('idx_messages_chat_ts').on(table.chatJid, table.timestamp),
    index('idx_messages_ts').on(table.timestamp),
  ]
);

export const webhookDlq = sqliteTable('webhook_dlq', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  eventType: text('event_type').notNull(),
  payload: text('payload').notNull(),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
  retryAt: integer('retry_at')
    .notNull()
    .default(sql`(unixepoch())`),
});
