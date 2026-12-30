import { randomUUID } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

const HEADER = 'x-request-id';

/**
 * Every request gets an id, echoed back in the header and in any error body.
 */
export function attachRequestId(
  request: FastifyRequest & { requestId?: string },
  reply: FastifyReply,
  done: () => void,
): void {
  const incoming = request.headers[HEADER];
  const requestId = typeof incoming === 'string' && incoming.length > 0 ? incoming : randomUUID();
  request.requestId = requestId;
  void reply.header(HEADER, requestId);
  done();
}
