import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import type { PrintJob, PrintJobs } from '@dar/contracts';
import { printFailureSchema } from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceGuard } from '../auth/device.guard';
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

  /** The next job that is due, honouring the retry backoff. */
  @Get('next')
  async next(): Promise<{ job: PrintJob | null }> {
    return { job: await this.printing.claimable(await activeBranchScope(this.prisma)) };
  }

  @Post(':id/claim')
  async claim(@Param('id') id: string): Promise<PrintJob> {
    return this.printing.claim(id);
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
