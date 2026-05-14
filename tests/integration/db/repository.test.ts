import { describe, it, expect, beforeEach } from 'vitest';
import { createDb } from '../../../src/db/client.js';
import {
  insertMessage,
  getMessage,
  listMessages,
  upsertChat,
  getChat,
  listChats,
  upsertContact,
  listContacts,
  getMessageCount,
} from '../../../src/db/repository.js';
import type { DrizzleDB } from '../../../src/db/client.js';
import type { NormalizedMessage } from '../../../src/adapters/types.js';

function makeMsg(overrides: Partial<NormalizedMessage> = {}): NormalizedMessage {
  return {
    id: 'msg-1',
    chatJid: 'chat1@s.whatsapp.net',
    chatName: 'Chat 1',
    senderJid: 'sender@s.whatsapp.net',
    senderName: 'Sender',
    fromMe: false,
    body: 'Hello',
    mediaType: null,
    mediaLocalPath: null,
    timestamp: new Date('2026-01-01T00:00:00Z'),
    isGroup: false,
    isRedacted: false,
    ...overrides,
  };
}

describe('repository (in-memory SQLite)', () => {
  let db: DrizzleDB;

  beforeEach(() => {
    db = createDb(':memory:');
  });

  describe('chats', () => {
    it('upsertChat then getChat returns correct data', () => {
      upsertChat(db, { jid: 'chat1@s.whatsapp.net', name: 'Chat 1', type: 'individual' });
      const chat = getChat(db, 'chat1@s.whatsapp.net');
      expect(chat).toBeDefined();
      expect(chat?.name).toBe('Chat 1');
      expect(chat?.type).toBe('individual');
    });

    it('upsertChat updates name on conflict', () => {
      upsertChat(db, { jid: 'chat1@s.whatsapp.net', name: 'Old Name', type: 'individual' });
      upsertChat(db, { jid: 'chat1@s.whatsapp.net', name: 'New Name', type: 'individual' });
      const chat = getChat(db, 'chat1@s.whatsapp.net');
      expect(chat?.name).toBe('New Name');
    });

    it('listChats returns inserted chats', () => {
      upsertChat(db, { jid: 'a@s.whatsapp.net', name: 'A', type: 'individual' });
      upsertChat(db, { jid: 'b@s.whatsapp.net', name: 'B', type: 'group' });
      const chats = listChats(db, { limit: 10 });
      expect(chats.length).toBe(2);
    });

    it('getChat returns undefined for missing JID', () => {
      const chat = getChat(db, 'missing@s.whatsapp.net');
      expect(chat).toBeUndefined();
    });
  });

  describe('messages', () => {
    beforeEach(() => {
      // Pre-create chat to satisfy foreign key
      upsertChat(db, { jid: 'chat1@s.whatsapp.net', name: 'Chat 1', type: 'individual' });
    });

    it('insertMessage then getMessage returns correct data', () => {
      insertMessage(db, makeMsg());
      const msg = getMessage(db, 'msg-1');
      expect(msg).toBeDefined();
      expect(msg?.body).toBe('Hello');
      expect(msg?.senderName).toBe('Sender');
    });

    it('insertMessage is idempotent (onConflictDoNothing)', () => {
      insertMessage(db, makeMsg());
      insertMessage(db, makeMsg()); // should not throw
      expect(getMessageCount(db)).toBe(1);
    });

    it('getMessage returns undefined for missing id', () => {
      expect(getMessage(db, 'nonexistent')).toBeUndefined();
    });

    it('listMessages with chatJid filter', () => {
      upsertChat(db, { jid: 'chat2@s.whatsapp.net', name: 'Chat 2', type: 'individual' });
      insertMessage(db, makeMsg({ id: 'msg-1', chatJid: 'chat1@s.whatsapp.net' }));
      insertMessage(db, makeMsg({ id: 'msg-2', chatJid: 'chat2@s.whatsapp.net' }));

      const msgs = listMessages(db, { chatJid: 'chat1@s.whatsapp.net' });
      expect(msgs.length).toBe(1);
      expect(msgs[0]?.id).toBe('msg-1');
    });

    it('getMessageCount returns correct count', () => {
      expect(getMessageCount(db)).toBe(0);
      insertMessage(db, makeMsg({ id: 'msg-1' }));
      insertMessage(db, makeMsg({ id: 'msg-2' }));
      expect(getMessageCount(db)).toBe(2);
    });

    it('listMessages returns all when no filter', () => {
      insertMessage(db, makeMsg({ id: 'msg-1' }));
      insertMessage(db, makeMsg({ id: 'msg-2' }));
      const msgs = listMessages(db, {});
      expect(msgs.length).toBe(2);
    });
  });

  describe('contacts', () => {
    it('upsertContact and listContacts', () => {
      upsertContact(db, { jid: 'a@s.whatsapp.net', name: 'Alice', pushName: 'Alice' });
      upsertContact(db, { jid: 'b@s.whatsapp.net', name: 'Bob' });
      const list = listContacts(db, { limit: 10 });
      expect(list.length).toBe(2);
      const alice = list.find((c) => c.jid === 'a@s.whatsapp.net');
      expect(alice?.name).toBe('Alice');
      expect(alice?.pushName).toBe('Alice');
    });

    it('upsertContact updates on conflict', () => {
      upsertContact(db, { jid: 'a@s.whatsapp.net', name: 'Old' });
      upsertContact(db, { jid: 'a@s.whatsapp.net', name: 'New', pushName: 'NewPush' });
      const list = listContacts(db, { limit: 10 });
      expect(list[0]?.name).toBe('New');
      expect(list[0]?.pushName).toBe('NewPush');
    });
  });
});
