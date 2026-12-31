import { PrintQueueClient } from './client';
import { runForever, runOnce } from './agent';
import { filePrinter, networkPrinter, type Printer } from './printer';
import type { PrintScript } from './escpos';

/**
 * The print agent, one per branch, running on a box inside the restaurant.
 *
 *   PRINTER_HOST=192.168.1.50 pnpm --filter @dar/print-agent start
 *   DRY_RUN_DIR=/tmp/paper pnpm --filter @dar/print-agent start   # no hardware
 *
 * `--once` prints one job and exits, which is what the tests and a cron would
 * use. Without a printer host it refuses to start rather than pretending.
 */
async function main(): Promise<void> {
  const apiBaseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
  const deviceToken = process.env.KDS_DEVICE_TOKEN ?? 'dev-kds-token';
  const script = (process.env.PRINT_SCRIPT ?? 'latin') as PrintScript;
  const pollMs = Number(process.env.PRINT_POLL_MS ?? 2_000);
  // 80mm paper is 576 dots at 203dpi, 58mm is 384.
  const widthDots = Number(process.env.PRINT_WIDTH_DOTS ?? 576);
  const dryRunDir = process.env.DRY_RUN_DIR;
  const printerId = process.env.PRINT_PRINTER_ID?.trim();
  const once = process.argv.includes('--once');

  const printer: Printer = dryRunDir
    ? filePrinter(dryRunDir)
    : networkPrinter(process.env.PRINTER_HOST ?? '127.0.0.1', Number(process.env.PRINTER_PORT ?? 9100));

  if (!dryRunDir && !process.env.PRINTER_HOST) {
    console.error('Set PRINTER_HOST for a real printer, or DRY_RUN_DIR for a dry run.');
    process.exitCode = 1;
    return;
  }
  // No identity, no queue: an agent that does not say which printer it is would
  // otherwise pull every station's tickets onto one roll of paper.
  if (!printerId) {
    console.error(
      'Set PRINT_PRINTER_ID to the printer this agent drives (see the station rows in the database).',
    );
    process.exitCode = 1;
    return;
  }

  const log = (message: string): void => {
    console.info(`[print-agent] ${message}`);
  };
  log(
    `queue ${apiBaseUrl}, printer ${printer.describe}, id ${printerId}, script ${script}, width ${widthDots}`,
  );

  const options = {
    client: new PrintQueueClient({ apiBaseUrl, deviceToken, printerId }),
    printer,
    script,
    widthDots,
    log,
    pollMs,
  };

  if (once) {
    log(`result: ${await runOnce(options)}`);
    return;
  }
  await runForever(options);
}

void main();
