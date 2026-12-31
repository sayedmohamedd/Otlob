import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@dar/contracts';

/**
 * A rule the domain refused, carried to the client with a stable code. The
 * exception filter turns it into the one error shape the API uses.
 */
export class DomainError extends HttpException {
  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super({ code, message, ...(details === undefined ? {} : { details }) }, status);
  }
}

export const notFound = (code: ErrorCode, message: string): DomainError =>
  new DomainError(404, code, message);

export const conflict = (code: ErrorCode, message: string, details?: unknown): DomainError =>
  new DomainError(409, code, message, details);

export const invalid = (code: ErrorCode, message: string, details?: unknown): DomainError =>
  new DomainError(400, code, message, details);

export const unauthorized = (message: string): DomainError =>
  new DomainError(401, 'UNAUTHORIZED', message);
