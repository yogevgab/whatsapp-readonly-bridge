import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { EventEmitter } from 'events';
import { createServer } from '../../../src/api/server.js';
import { createDb } from '../../../src/db/client.js';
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

describe('GET /health', () => {
  let fastify: FastifyInstance;

  beforeAll(async () => {
    const config = ConfigSchema.parse({ api: { bearerToken: 'test-token' } });
    const db = createDb(':memory:');
    const eventBus = new BridgeEventBus();
    const adapter = makeMockAdapter();

    fastify = createServer({ config, db, eventBus, adapter });
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  it('returns 200 with {ok: true} without auth header', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/health',
    });
    expect(response.statusCode).toBe(200);
    const body = response.json<{ ok: boolean; timestamp: string }>();
    expect(body.ok).toBe(true);
    expect(typeof body.timestamp).toBe('string');
  });

  it('returns 200 even with wrong auth (health has no auth)', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/health',
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(response.statusCode).toBe(200);
  });

  it('returns 200 with no headers at all', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/health',
    });
    expect(response.statusCode).toBe(200);
  });
});
