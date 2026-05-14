import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import type { Config } from '../config/schema.js';
import type { DrizzleDB } from '../db/client.js';
import type { WhatsAppAdapter } from '../adapters/base.js';
import type { BridgeEventBus } from '../events.js';
import { createAuthHook } from './middleware/auth.js';
import { healthRoutes } from './routes/health.js';
import { statusRoutes } from './routes/status.js';
import { chatRoutes } from './routes/chats.js';
import { uiRoutes } from './routes/ui.js';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createServer(opts: {
  config: Config;
  db: DrizzleDB;
  eventBus: BridgeEventBus;
  adapter: WhatsAppAdapter;
}) {
  const { config, db, adapter } = opts;

  const fastify = Fastify({
    logger: config.log.pretty
      ? {
          level: config.log.level,
          transport: { target: 'pino-pretty' },
        }
      : { level: config.log.level },
  });

  // Read-only invariant: reject any write-method route at registration time (all modes)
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

  // Register plugins
  void fastify.register(sensible);

  // Register bearer auth preHandler for all routes
  fastify.addHook('preHandler', createAuthHook(config));

  // Register routes
  void fastify.register(healthRoutes);
  void fastify.register(statusRoutes, { adapter, db });
  void fastify.register(chatRoutes, { db });
  void fastify.register(uiRoutes);

  return fastify;
}
