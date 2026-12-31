import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { APP_CONFIG } from '../config.module';
import type { AppConfig } from '../config';
import { unauthorized } from '../common/domain-error';

/**
 * The kitchen screen's credential. A device token, not a password: replacing a
 * screen must not mean changing anyone's login (design 2.1). It may arrive in
 * the header, or in the query for the event stream, because EventSource cannot
 * set headers.
 */
@Injectable()
export class DeviceGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const header = request.headers['x-device-token'];
    const query = (request.query ?? {}) as { token?: unknown };
    const candidate =
      typeof header === 'string' ? header : typeof query.token === 'string' ? query.token : '';
    if (candidate === '' || candidate !== this.config.KDS_DEVICE_TOKEN) {
      throw unauthorized('This device is not registered for the kitchen');
    }
    return true;
  }
}
