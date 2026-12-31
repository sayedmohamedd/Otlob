import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import type { PrintJob, PrintJobs } from '@dar/contracts';
import { printFailureSchema } from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceGuard } from '../auth/device.guard';
import { invalid } from '../common/domain-error';
import { activeBranchScope } from '../common/scope';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrintService } from './print.service';
import { z } from 'zod';

const listQuerySchema = z.object({
  status: z.enum(['QUEUED', 'CLAIMED', 'PRINTED', 'FAILED', 'CANCELLED', 'all']).default('QUEUED'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * The print agent's side of the queue. It polls, claims one job, prints it and
 * reports back; a failure puts the job back with a backoff until it gives up.
 */
@Controller('v1/print-jobs')
@UseGuards(DeviceGuard)
export class PrintController {
  constructor(
    private readonly printing: PrintService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(listQuerySchema)) query: { status: string; limit: number },
  ): Promise<PrintJobs> {
    return {
      serverTime: new Date().toISOString(),
      jobs: await this.printing.list(
        await activeBranchScope(this.prisma),
        query.status,
        query.limit,
      ),
    };
  }

  /**
   * The next job that is due, for this printer only, honouring the retry
   * backoff. An agent that will not say which printer it is gets no job at all:
   * draining another station's queue is how the wrong food gets cooked.
   */
  @Get('next')
  async next(@Headers('x-printer-id') printerId?: string): Promise<{ job: PrintJob | null }> {
    return {
      job: await this.printing.claimable(await activeBranchScope(this.prisma), requirePrinter(printerId)),
    };
  }

  @Post(':id/claim')
  async claim(
    @Param('id') id: string,
    @Headers('x-printer-id') printerId?: string,
  ): Promise<PrintJob> {
    return this.printing.claim(id, requirePrinter(printerId));
  }

  @Post(':id/printed')
  async printed(@Param('id') id: string): Promise<PrintJob> {
    return this.printing.markPrinted(id);
  }

  @Post(':id/failed')
  async failed(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(printFailureSchema)) body: { error: string },
  ): Promise<PrintJob> {
    return this.printing.markFailed(id, body.error);
  }
}

/** Every queue call has to name the printer it is for. */
function requirePrinter(printerId: string | undefined): string {
  const trimmed = printerId?.trim();
  if (!trimmed) {
    throw invalid(
      'PRINTER_ID_REQUIRED',
      'A print agent must send x-printer-id: the queue routes tickets by printer, not by whoever asks first',
    );
  }
  return trimmed;
}
