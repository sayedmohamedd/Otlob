import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

interface ExceptionBody {
  readonly code?: string;
  readonly message?: string | readonly string[];
  readonly details?: unknown;
}

function readBody(exception: unknown): ExceptionBody {
  if (!(exception instanceof HttpException)) return {};
  const response = exception.getResponse();
  if (typeof response === 'string') return { message: response };
  return response as ExceptionBody;
}

/**
 * Every error leaves this API in the shape the contracts describe:
 * { error: { code, message, details, requestId } }. The request id is what lets
 * a support call find the exact request in the logs.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const reply = context.getResponse<FastifyReply>();
    const request = context.getRequest<FastifyRequest & { requestId?: string }>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = readBody(exception);
    const requestId = request.requestId ?? 'unknown';

    if (status >= 500) {
      this.logger.error(`${request.method} ${request.url} failed`, exception);
    }

    void reply.status(status).send({
      error: {
        code: body.code ?? (status >= 500 ? 'INTERNAL' : 'VALIDATION_FAILED'),
        message: Array.isArray(body.message)
          ? body.message.join('; ')
          : (body.message ?? 'Request failed'),
        ...(body.details === undefined ? {} : { details: body.details }),
        requestId,
      },
    });
  }
}
