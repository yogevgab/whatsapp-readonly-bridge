import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { EventEmitter } from 'events';
import { createServer } from '../../../src/api/server.js';
import { createDb } from '../../../src/db/client.js';
import { upsertChat, insertMessage } from '../../../src/db/repository.js';
import { BridgeEventBus } from '../../../src/events.js';
import { ConfigSchema } from '../../../src/config/schema.js';
import type { WhatsAppAdapter } from '../../../src/adapters/base.js';
import type { ConnectionStatus } from '../../../src/adapters/types.js';
import type { FastifyInstance } from 'fastify';

function makeMockAdapter(): WhatsAppAdapter {
  const emitter = new EventEmitter();
  const adapter = emitter as unknown as WhatsAppAdapter & EventEmitter;
  adapter.connect = async () => {};
  adapter.disconnect = async () => {};
  adapter.getStatus = (): ConnectionStatus => 'closed';
  return adapter;
}

const BEARER = 'test-chats-token';
const AUTH = { Authorization: `Bearer ${BEARER}` };

describe('GET /chats', () => {
  let fastify: FastifyInstance;
  let db: ReturnType<typeof createDb>;

  beforeAll(async () => {
    const config = ConfigSchema.parse({ api: { bearerToken: BEARER } });
    db = createDb(':memory:');
    const eventBus = new BridgeEventBus();
    const adapter = makeMockAdapter();

    upsertChat(db, { jid: 'alice@s.whatsapp.net', name: 'Alice', type: 'individual' });
    upsertChat(db, { jid: 'group-1@g.us', name: 'Team Chat', type: 'group' });

    fastify = createServer({ config, db, eventBus, adapter });
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  it('requires authentication', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/chats' });
    expect(res.statusCode).toBe(401);
  });

  it('serves the visual UI shell without auth while keeping chat data protected', async () => {
    const ui = await fastify.inject({ method: 'GET', url: '/ui' });
    expect(ui.statusCode).toBe(200);
    expect(ui.headers['content-type']).toContain('text/html');
    expect(ui.body).toContain('WhatsApp Bridge');

    const protectedData = await fastify.inject({ method: 'GET', url: '/chats' });
    expect(protectedData.statusCode).toBe(401);
  });

  it('returns chat list with correct shape', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/chats', headers: AUTH });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ chats: unknown[]; total: number }>();
    expect(Array.isArray(body.chats)).toBe(true);
    expect(typeof body.total).toBe('number');
  });

  it('returns seeded chats', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/chats', headers: AUTH });
    const body = res.json<{ chats: Array<{ jid: string; name: string; type: string }> }>();
    expect(body.chats.length).toBeGreaterThanOrEqual(2);
    const jids = body.chats.map((c) => c.jid);
    expect(jids).toContain('alice@s.whatsapp.net');
    expect(jids).toContain('group-1@g.us');
  });

  it('respects limit and offset query params', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats?limit=1&offset=0',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ chats: unknown[] }>();
    expect(body.chats.length).toBe(1);
  });

  it('rejects limit > 200', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats?limit=999',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('GET /chats/:jid/messages', () => {
  let fastify: FastifyInstance;
  let db: ReturnType<typeof createDb>;

  beforeAll(async () => {
    const config = ConfigSchema.parse({ api: { bearerToken: BEARER } });
    db = createDb(':memory:');
    const eventBus = new BridgeEventBus();
    const adapter = makeMockAdapter();

    upsertChat(db, { jid: 'bob@s.whatsapp.net', name: 'Bob', type: 'individual' });

    insertMessage(db, {
      id: 'msg-1',
      chatJid: 'bob@s.whatsapp.net',
      chatName: 'Bob',
      senderJid: 'bob@s.whatsapp.net',
      senderName: 'Bob',
      fromMe: false,
      body: 'Hello there',
      mediaType: null,
      mediaLocalPath: null,
      timestamp: new Date(1_700_000_000_000),
      isGroup: false,
      isRedacted: false,
    });

    insertMessage(db, {
      id: 'msg-2',
      chatJid: 'bob@s.whatsapp.net',
      chatName: 'Bob',
      senderJid: 'me@s.whatsapp.net',
      senderName: 'Me',
      fromMe: true,
      body: 'Hi Bob',
      mediaType: null,
      mediaLocalPath: null,
      timestamp: new Date(1_700_001_000_000),
      isGroup: false,
      isRedacted: false,
    });

    fastify = createServer({ config, db, eventBus, adapter });
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  it('requires authentication', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/bob%40s.whatsapp.net/messages',
    });
    expect(res.statusCode).toBe(401);
  });

  it('returns messages for a chat', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/bob%40s.whatsapp.net/messages',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ messages: Array<{ id: string; body: string | null }> }>();
    expect(Array.isArray(body.messages)).toBe(true);
    expect(body.messages.length).toBe(2);
    const ids = body.messages.map((m) => m.id);
    expect(ids).toContain('msg-1');
    expect(ids).toContain('msg-2');
  });

  it('returns empty array for unknown chat', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/nobody%40s.whatsapp.net/messages',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ messages: unknown[] }>();
    expect(body.messages).toEqual([]);
  });

  it('respects limit query param', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/bob%40s.whatsapp.net/messages?limit=1',
      headers: AUTH,
    });
    const body = res.json<{ messages: unknown[] }>();
    expect(body.messages.length).toBe(1);
  });

  it('rejects limit > 200', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/bob%40s.whatsapp.net/messages?limit=999',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(400);
  });

  it('accepts before and after timestamp cursor params', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/chats/bob%40s.whatsapp.net/messages?before=1700001000',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ messages: Array<{ id: string }> }>();
    // Only msg-1 has timestamp < 1700001000
    expect(body.messages.every((m) => m.id === 'msg-1')).toBe(true);
  });
});
