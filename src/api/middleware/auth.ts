import { randomUUID, timingSafeEqual } from 'crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Config } from '../../config/schema.js';
import logger from '../../logger.js';

function tokensEqual(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

export function createAuthHook(config: Config) {
  // Resolve token once per server instance; keep it closure-local for test isolation.
  const effectiveToken =
    config.api.bearerToken.length > 0 ? config.api.bearerToken : randomUUID();

  if (config.api.bearerToken.length === 0) {
    logger.warn(
      { token: effectiveToken },
      '*** No bearerToken configured — auto-generated token for this session ***'
    );
  }

  return async function authPreHandler(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    // Skip auth for health check and the read-only web UI page
    if (
      request.url === '/health' ||
      request.url.startsWith('/health?') ||
      request.url === '/ui' ||
      request.url.startsWith('/ui?')
    ) {
      return;
    }

    const authHeader = request.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      await reply.code(401).send({ error: 'Unauthorized', code: 'MISSING_TOKEN' });
      return;
    }

    const token = authHeader.slice('Bearer '.length);
    if (!tokensEqual(token, effectiveToken)) {
      await reply.code(401).send({ error: 'Unauthorized', code: 'INVALID_TOKEN' });
      return;
    }
  };
}
