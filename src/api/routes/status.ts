import type { FastifyInstance } from 'fastify';
import type { WhatsAppAdapter } from '../../adapters/base.js';
import type { DrizzleDB } from '../../db/client.js';
import { getMessageCount } from '../../db/repository.js';

export async function statusRoutes(
  fastify: FastifyInstance,
  opts: { adapter: WhatsAppAdapter; db: DrizzleDB }
): Promise<void> {
  fastify.get('/status', async (_request, reply) => {
    const count = getMessageCount(opts.db);
    return reply.code(200).send({
      status: opts.adapter.getStatus(),
      uptime: process.uptime(),
      messageCount: count,
      version: '0.1.0',
    });
  });
}
