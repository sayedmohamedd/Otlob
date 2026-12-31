import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { unauthorized } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { SessionTokenService } from './session-token.service';

export type ScopedRequest = FastifyRequest & { session?: { sessionId: string } };

/** Reads the customer's bearer token and puts the session claim on the request. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly tokens: SessionTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ScopedRequest>();
    const header = request.headers.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
    const claim = token === '' ? null : this.tokens.verify(token);
    if (!claim) throw unauthorized('The session token is missing or has expired');
    request.session = claim;
    return true;
  }
}
