import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Create a bare Fastify instance with the read-only onRoute hook.
 * Mirrors the hook in src/api/server.ts.
 */
function createTestServer() {
  const fastify = Fastify({ logger: false });

  fastify.addHook('onRoute', (routeOptions) => {
    const method = routeOptions.method;
    const methods = Array.isArray(method) ? method : [method];
    for (const m of methods) {
      if (WRITE_METHODS.has(m.toUpperCase())) {
        throw new Error(
          `Read-only server: registering ${m.toUpperCase()} ${routeOptions.url} is not allowed`
        );
      }
    }
  });

  return fastify;
}

describe('Read-only invariants (onRoute hook)', () => {
  it('allows registering a GET route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.get('/test', async () => ({ ok: true }));
    }).not.toThrow();
  });

  it('allows registering a HEAD route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.head('/test', async () => ({}));
    }).not.toThrow();
  });

  it('allows registering an OPTIONS route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.options('/test', async () => ({}));
    }).not.toThrow();
  });

  it('throws when registering a POST route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.post('/test', async () => ({ ok: true }));
    }).toThrow('Read-only server');
  });

  it('throws when registering a PUT route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.put('/test', async () => ({ ok: true }));
    }).toThrow('Read-only server');
  });

  it('throws when registering a PATCH route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.patch('/test', async () => ({ ok: true }));
    }).toThrow('Read-only server');
  });

  it('throws when registering a DELETE route', () => {
    const fastify = createTestServer();
    expect(() => {
      fastify.delete('/test', async () => ({ ok: true }));
    }).toThrow('Read-only server');
  });
});
