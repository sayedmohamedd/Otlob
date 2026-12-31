import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../config.module';
import type { AppConfig } from '../config';

export interface SessionClaim {
  readonly sessionId: string;
}

/**
 * The customer's credential. It is issued when a QR code is resolved and names
 * one session only, so a phone at table 12 cannot post an order to table 4
 * (design 4.1: customer auth is a session token, four hours).
 */
@Injectable()
export class SessionTokenService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  issue(sessionId: string, now: number = Date.now()): string {
    const expiresAt = now + this.config.SESSION_TOKEN_TTL_SECONDS * 1000;
    const payload = `${sessionId}.${expiresAt}`;
    return `${payload}.${this.sign(payload)}`;
  }

  verify(token: string, now: number = Date.now()): SessionClaim | null {
    const [sessionId, expiresAt, signature] = token.split('.');
    if (!sessionId || !expiresAt || !signature) return null;
    if (!equal(signature, this.sign(`${sessionId}.${expiresAt}`))) return null;
    if (!Number.isFinite(Number(expiresAt)) || Number(expiresAt) < now) return null;
    return { sessionId };
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.config.SESSION_TOKEN_SECRET)
      .update(payload)
      .digest('hex')
      .slice(0, 32);
  }
}

function equal(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
