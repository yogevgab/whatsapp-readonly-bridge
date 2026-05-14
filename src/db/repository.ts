import { eq, and, lt, gt, desc, asc, sql } from 'drizzle-orm';
import { chats, contacts, messages } from './schema.js';
import type { DrizzleDB } from './client.js';
import type { NormalizedMessage } from '../adapters/types.js';

export type Chat = typeof chats.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Message = typeof messages.$inferSelect;

// --- Messages ---

export function insertMessage(db: DrizzleDB, msg: NormalizedMessage): void {
  // Ensure the chat exists first (upsert with minimal data if missing)
  db.insert(chats)
    .values({
      jid: msg.chatJid,
      name: msg.chatName,
      type: msg.isGroup ? 'group' : 'individual',
    })
    .onConflictDoNothing()
    .run();

  db.insert(messages)
    .values({
      id: msg.id,
      chatJid: msg.chatJid,
      senderJid: msg.senderJid,
      senderName: msg.senderName,
      body: msg.body,
      mediaType: msg.mediaType,
      mediaPath: msg.mediaLocalPath,
      timestamp: Math.floor(msg.timestamp.getTime() / 1000),
      isRedacted: msg.isRedacted,
      rawJson: msg.rawJson,
    })
    .onConflictDoNothing()
    .run();
}

export function getMessage(db: DrizzleDB, id: string): Message | undefined {
  return db.select().from(messages).where(eq(messages.id, id)).get();
}

export function listMessages(
  db: DrizzleDB,
  opts: {
    chatJid?: string;
    limit?: number;
    before?: number;
    after?: number;
  }
): Message[] {
  const limit = opts.limit ?? 50;
  const conditions = [];

  if (opts.chatJid) {
    conditions.push(eq(messages.chatJid, opts.chatJid));
  }
  if (opts.before !== undefined) {
    conditions.push(lt(messages.timestamp, opts.before));
  }
  if (opts.after !== undefined) {
    conditions.push(gt(messages.timestamp, opts.after));
  }

  const query = db
    .select()
    .from(messages)
    .orderBy(desc(messages.timestamp))
    .limit(limit);

  if (conditions.length === 0) {
    return query.all();
  }
  if (conditions.length === 1) {
    return query.where(conditions[0]!).all();
  }
  return query.where(and(...conditions)).all();
}

export function getMessageCount(db: DrizzleDB): number {
  const result = db
    .select({ count: sql<number>`count(*)` })
    .from(messages)
    .get();
  return result?.count ?? 0;
}

// --- Chats ---

export function upsertChat(
  db: DrizzleDB,
  chat: { jid: string; name: string; type: 'individual' | 'group' }
): void {
  db.insert(chats)
    .values({
      jid: chat.jid,
      name: chat.name,
      type: chat.type,
    })
    .onConflictDoUpdate({
      target: chats.jid,
      set: {
        name: chat.name,
        type: chat.type,
        updatedAt: sql`(unixepoch())`,
      },
    })
    .run();
}

export function getChat(db: DrizzleDB, jid: string): Chat | undefined {
  return db.select().from(chats).where(eq(chats.jid, jid)).get();
}

export function listChats(
  db: DrizzleDB,
  opts: { limit?: number; offset?: number }
): Chat[] {
  return db
    .select()
    .from(chats)
    .orderBy(asc(chats.jid))
    .limit(opts.limit ?? 50)
    .offset(opts.offset ?? 0)
    .all();
}

// --- Contacts ---

export function upsertContact(
  db: DrizzleDB,
  contact: { jid: string; name?: string; pushName?: string }
): void {
  db.insert(contacts)
    .values({
      jid: contact.jid,
      name: contact.name ?? null,
      pushName: contact.pushName ?? null,
    })
    .onConflictDoUpdate({
      target: contacts.jid,
      set: {
        name: contact.name ?? null,
        pushName: contact.pushName ?? null,
        updatedAt: sql`(unixepoch())`,
      },
    })
    .run();
}

export function listContacts(
  db: DrizzleDB,
  opts: { limit?: number; offset?: number }
): Contact[] {
  return db
    .select()
    .from(contacts)
    .orderBy(asc(contacts.jid))
    .limit(opts.limit ?? 50)
    .offset(opts.offset ?? 0)
    .all();
}
