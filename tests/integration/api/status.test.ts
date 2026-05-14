import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { EventEmitter } from 'events';
import { createServer } from '../../../src/api/server.js';
import { createDb } from '../../../src/db/client.js';
import { BridgeEventBus } from '../../../src/events.js';
import { ConfigSchema } from '../../../src/config/schema.js';
import type { WhatsAppAdapter } from '../../../src/adapters/base.js';
import type { ConnectionStatus } from '../../../src/adapters/types.js';
import type { FastifyInstance } from 'fastify';

const TEST_TOKEN = 'integration-test-token-abc123';

function makeMockAdapter(): WhatsAppAdapter {
  const emitter = new EventEmitter();
  const adapter = emitter as unknown as WhatsAppAdapter & EventEmitter;
  adapter.connect = async () => {};
  adapter.disconnect = async () => {};
  adapter.getStatus = (): ConnectionStatus => 'open';
  return adapter;
}

describe('GET /status', () => {
  let fastify: FastifyInstance;

  beforeAll(async () => {
    const config = ConfigSchema.parse({ api: { bearerToken: TEST_TOKEN } });
    const db = createDb(':memory:');
    const eventBus = new BridgeEventBus();
    const adapter = makeMockAdapter();

    fastify = createServer({ config, db, eventBus, adapter });
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  it('returns 401 without auth header', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/status',
    });
    expect(response.statusCode).toBe(401);
  });

  it('returns 401 with wrong token', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/status',
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(response.statusCode).toBe(401);
  });

  it('returns 200 with expected shape when auth is valid', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/status',
      headers: { Authorization: `Bearer ${TEST_TOKEN}` },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json<{
      status: string;
      uptime: number;
      messageCount: number;
      version: string;
    }>();
    expect(body.status).toBe('open');
    expect(typeof body.uptime).toBe('number');
    expect(body.messageCount).toBe(0);
    expect(body.version).toBe('0.1.0');
  });

  it('returns 401 when Authorization header is malformed (no Bearer prefix)', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/status',
      headers: { Authorization: TEST_TOKEN },
    });
    expect(response.statusCode).toBe(401);
  });

  it('keeps auth tokens isolated across multiple server instances', async () => {
    const firstConfig = ConfigSchema.parse({ api: { bearerToken: 'first-token' } });
    const secondConfig = ConfigSchema.parse({ api: { bearerToken: 'second-token' } });
    const first = createServer({
      config: firstConfig,
      db: createDb(':memory:'),
      eventBus: new BridgeEventBus(),
      adapter: makeMockAdapter(),
    });
    const second = createServer({
      config: secondConfig,
      db: createDb(':memory:'),
      eventBus: new BridgeEventBus(),
      adapter: makeMockAdapter(),
    });

    await first.ready();
    await second.ready();

    try {
      const firstResponse = await first.inject({
        method: 'GET',
        url: '/status',
        headers: { Authorization: 'Bearer first-token' },
      });
      const secondResponse = await second.inject({
        method: 'GET',
        url: '/status',
        headers: { Authorization: 'Bearer second-token' },
      });
      const crossResponse = await first.inject({
        method: 'GET',
        url: '/status',
        headers: { Authorization: 'Bearer second-token' },
      });

      expect(firstResponse.statusCode).toBe(200);
      expect(secondResponse.statusCode).toBe(200);
      expect(crossResponse.statusCode).toBe(401);
    } finally {
      await first.close();
      await second.close();
    }
  });
});
