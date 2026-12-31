import { Body, Controller, Post } from '@nestjs/common';
import {
  sessionResolveRequestSchema,
  type SessionResolveRequest,
  type TableSessionView,
} from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { SessionService } from './session.service';

@Controller('v1/sessions')
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Post('resolve')
  async resolve(
    @Body(new ZodValidationPipe(sessionResolveRequestSchema)) body: SessionResolveRequest,
  ): Promise<TableSessionView> {
    return this.sessions.resolve(body.table);
  }
}
