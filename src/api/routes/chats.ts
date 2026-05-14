import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { DrizzleDB } from '../../db/client.js';
import { listChats, listMessages } from '../../db/repository.js';

const PaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const MessageCursorSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.coerce.number().int().optional(),
  after: z.coerce.number().int().optional(),
});

export async function chatRoutes(
  fastify: FastifyInstance,
  opts: { db: DrizzleDB }
): Promise<void> {
  fastify.get('/chats', async (request, reply) => {
    const result = PaginationSchema.safeParse(request.query);
    if (!result.success) {
      return reply.code(400).send({ error: 'Bad Request', details: result.error.flatten() });
    }
    const { limit, offset } = result.data;
    const chats = listChats(opts.db, { limit, offset });
    return reply.code(200).send({ chats, total: chats.length });
  });

  fastify.get('/chats/:jid/messages', async (request, reply) => {
    const { jid } = request.params as { jid: string };
    const result = MessageCursorSchema.safeParse(request.query);
    if (!result.success) {
      return reply.code(400).send({ error: 'Bad Request', details: result.error.flatten() });
    }
    const { limit, before, after } = result.data;
    const msgs = listMessages(opts.db, { chatJid: jid, limit, before, after });
    return reply.code(200).send({ messages: msgs });
  });
}
