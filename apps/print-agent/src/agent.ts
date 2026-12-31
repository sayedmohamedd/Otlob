import type { PrintJob } from '@dar/contracts';
import { ArabicNeedsBitmap, renderTicket, type PrintScript } from './escpos';
import type { PrintQueueClient } from './client';
import type { Printer } from './printer';

export interface AgentOptions {
  readonly client: PrintQueueClient;
  readonly printer: Printer;
  readonly script: PrintScript;
  readonly log: (message: string) => void;
}

export type PassResult = 'idle' | 'printed' | 'failed';

/**
 * One pass of the loop: ask for the next job that is due, claim it, print it,
 * report what happened. Claim before print, so a crash mid-print leaves a
 * CLAIMED job that the backoff brings back rather than a job that silently
 * vanished.
 */
export async function runOnce(options: AgentOptions): Promise<PassResult> {
  const { client, printer, script, log } = options;

  const candidate = await client.next();
  if (!candidate) return 'idle';

  const job = await client.claim(candidate.id);
  log(`claimed ${job.id} (${job.kind}, attempt ${job.attempts})`);

  try {
    const bytes = renderTicket(job.payload, { script });
    await printer.send(bytes, `${job.kind.toLowerCase()}-${job.id}`);
    await client.printed(job.id);
    log(`printed ${job.id}: ${bytes.byteLength} bytes to ${printer.describe}`);
    return 'printed';
  } catch (error) {
    const reason =
      error instanceof ArabicNeedsBitmap
        ? error.message
        : error instanceof Error
          ? error.message
          : 'unknown printer error';
    const after = await client.failed(job.id, reason);
    log(`failed ${job.id}: ${reason} (now ${after.status}, attempt ${after.attempts})`);
    return 'failed';
  }
}

/** Keep the loop going until the process is stopped. */
export async function runForever(options: AgentOptions & { pollMs: number }): Promise<never> {
  for (;;) {
    try {
      await runOnce(options);
    } catch (error) {
      options.log(`loop error: ${error instanceof Error ? error.message : String(error)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, options.pollMs));
  }
}

export type { PrintJob };
