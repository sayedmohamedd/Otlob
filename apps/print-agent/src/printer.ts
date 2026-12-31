import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

export interface Printer {
  readonly describe: string;
  /** `preview` is a PNG of the same ticket, written by a dry run and ignored by a printer. */
  send(bytes: Buffer, name: string, preview?: Buffer): Promise<void>;
}

/**
 * A network thermal printer on port 9100, the ESC/POS standard. The cloud never
 * reaches the printer: this agent holds the connection, which is why it runs
 * inside the restaurant (design 7.1).
 */
export function networkPrinter(host: string, port = 9100): Printer {
  return {
    describe: `${host}:${port}`,
    send: (bytes) =>
      new Promise((resolve, reject) => {
        const socket = connect({ host, port });
        const timer = setTimeout(() => {
          socket.destroy();
          reject(new Error(`printer at ${host}:${port} did not accept the ticket`));
        }, 5_000);
        socket.once('error', (error) => {
          clearTimeout(timer);
          reject(error);
        });
        socket.once('connect', () => {
          socket.write(bytes, () => {
            socket.end();
            clearTimeout(timer);
            resolve();
          });
        });
      }),
  };
}

/**
 * Dry run: write the exact bytes to a file instead of a printer. The loop is
 * then verifiable without hardware, and the file is what a printer would have
 * received, byte for byte.
 */
export function filePrinter(directory: string): Printer {
  mkdirSync(directory, { recursive: true });
  return {
    describe: `dry run into ${directory}`,
    send: (bytes, name, preview) =>
      new Promise((resolve, reject) => {
        if (preview) writeFileSync(join(directory, `${name}.png`), preview);
        const path = join(directory, `${name}.bin`);
        const stream = createWriteStream(path);
        stream.once('error', reject);
        stream.once('finish', () => resolve());
        stream.end(bytes);
      }),
  };
}
