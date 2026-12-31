import type { PrintJob } from '@dar/contracts';
import { ArabicNeedsBitmap, rasterCommand, renderTicket, type PrintScript } from './escpos';
import { BitmapUnavailable, renderTicketBitmap } from './bitmap';
import type { PrintQueueClient } from './client';
import type { Printer } from './printer';

export interface AgentOptions {
  readonly client: PrintQueueClient;
  readonly printer: Printer;
  readonly script: PrintScript;
  /** Paper width in dots: 576 for 80mm, 384 for 58mm. */
  readonly widthDots: number;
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
  const { client, printer, script, widthDots, log } = options;

  const candidate = await client.next();
  if (!candidate) return 'idle';

  const job = await client.claim(candidate.id);
  log(`claimed ${job.id} (${job.kind}, attempt ${job.attempts})`);

  try {
    const rendered =
      script === 'arabic'
        ? await renderArabic(job.payload, widthDots)
        : {
            bytes: renderTicket(job.payload, {
              script,
              // 12 dots per character at the printer's default font.
              columns: Math.floor(widthDots / 12),
            }),
            preview: undefined,
          };
    const bytes = rendered.bytes;
    await printer.send(bytes, `${job.kind.toLowerCase()}-${job.id}`, rendered.preview);
    await client.printed(job.id);
    log(`printed ${job.id}: ${bytes.byteLength} bytes to ${printer.describe}`);
    return 'printed';
  } catch (error) {
    const reason =
      error instanceof ArabicNeedsBitmap || error instanceof BitmapUnavailable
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

/**
 * Arabic: render the ticket to pixels and send it as a raster. If the renderer
 * cannot produce a bitmap, the error goes up and the job fails; it never falls
 * back to text, because text would print the letters apart.
 */
async function renderArabic(
  payload: Parameters<typeof renderTicket>[0],
  widthDots: number,
): Promise<{ bytes: Buffer; preview: Buffer }> {
  const bitmap = await renderTicketBitmap(payload, { widthDots });
  return { bytes: rasterCommand(bitmap), preview: bitmap.png };
}

export type { PrintJob };
