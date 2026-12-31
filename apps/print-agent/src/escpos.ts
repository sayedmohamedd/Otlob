import { modifierLabel, type KitchenTicketPrintPayload } from '@dar/contracts';

/**
 * ESC/POS, written by hand.
 *
 * A kitchen ticket is a work order: the table number at the largest size the
 * printer has, the round, the items, the notes in bold, and no prices (design
 * 7.1). Nothing here needs a library, and every byte is something a test can
 * assert on.
 *
 * Arabic: ESC/POS cannot shape it. A printer given Arabic bytes prints separated
 * letters, which is worse than no paper. So the renderer refuses Arabic in text
 * mode and says so; the bitmap path (`GS v 0`) is the fix and is not built yet.
 * `latin` mode prints the Latin name of each dish, which every printer renders.
 */
const ESC = 0x1b;
const GS = 0x1d;

const COMMAND = {
  init: [ESC, 0x40],
  alignLeft: [ESC, 0x61, 0x00],
  alignCenter: [ESC, 0x61, 0x01],
  boldOn: [ESC, 0x45, 0x01],
  boldOff: [ESC, 0x45, 0x00],
  doubleSize: [GS, 0x21, 0x11],
  normalSize: [GS, 0x21, 0x00],
  cut: [GS, 0x56, 0x00],
  feed: (lines: number): number[] => [ESC, 0x64, lines],
} as const;

export type PrintScript = 'latin' | 'arabic';

export class ArabicNeedsBitmap extends Error {
  constructor() {
    super('Arabic text needs the bitmap path (GS v 0), which is not built yet');
    this.name = 'ArabicNeedsBitmap';
  }
}

const hasArabic = (value: string): boolean => /[\u0600-\u06FF]/.test(value);

/**
 * The time the round was placed, in the branch's own timezone, as 24-hour HH:MM.
 * A kitchen reads the wall clock, not UTC, and lateness is measured against it.
 */
export class BadTimezone extends Error {
  constructor(timezone: string) {
    super(`the branch timezone "${timezone}" is not a timezone this machine knows`);
    this.name = 'BadTimezone';
  }
}

export function formatPlacedTime(placedAt: string, timezone: string): string {
  const date = new Date(placedAt);
  if (Number.isNaN(date.getTime())) {
    throw new BadTimezone(`placedAt is not a date (${placedAt})`);
  }
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(date);
  } catch {
    // Printing UTC here would put a plausible, wrong time in a kitchen that
    // measures lateness from it. A failed job with a reason is the honest end.
    throw new BadTimezone(timezone);
  }
}

export interface RenderOptions {
  /** `latin` prints the Latin dish name; `arabic` is handled by the raster path. */
  readonly script?: PrintScript;
  /** Defaults to 48 columns, which is what 576 dots of 80mm paper holds. */
  readonly columns?: number;
}

export function renderTicket(
  payload: KitchenTicketPrintPayload,
  options: RenderOptions = {},
): Buffer {
  const script = options.script ?? 'latin';
  const columns = options.columns ?? 48;
  const placedTime = formatPlacedTime(payload.placedAt, payload.timezone);
  const parts: number[] = [];

  const push = (bytes: readonly number[]): void => {
    parts.push(...bytes);
  };
  const text = (value: string): void => {
    if (script === 'latin' && hasArabic(value)) throw new ArabicNeedsBitmap();
    push([...Buffer.from(value, 'utf8')]);
  };
  const line = (value = ''): void => {
    text(value);
    push([0x0a]);
  };

  push(COMMAND.init);
  push(COMMAND.alignCenter);
  push(COMMAND.doubleSize);
  line(`TABLE ${payload.tableLabel}`);
  push(COMMAND.normalSize);
  line(`ROUND ${payload.round}`);
  push(COMMAND.alignLeft);
  line('-'.repeat(columns));
  line(placedTime);

  for (const item of payload.items) {
    const name = script === 'latin' ? item.nameAlt : item.name;
    line(`${item.quantity} x ${name}`);
    // Modifiers first, the note last: the structured choices are part of the
    // dish, and the free-text note is the guest's last word on top of them.
    for (const modifier of item.modifiers ?? []) {
      line(
        `   + ${
          script === 'latin'
            ? modifierLabel(modifier.groupAlt, modifier.nameAlt)
            : modifierLabel(modifier.group, modifier.name)
        }`,
      );
    }
    if (item.note) {
      push(COMMAND.boldOn);
      // A note is free text and is often Arabic. A printer that cannot shape
      // Arabic would print separated letters, so the ticket says a note exists
      // and where to read it instead of printing something unreadable.
      line(
        script === 'latin' && hasArabic(item.note)
          ? '  >> NOTE IN ARABIC - SEE THE SCREEN'
          : `  >> ${item.note}`,
      );
      push(COMMAND.boldOff);
    }
  }

  line('-'.repeat(columns));
  line(`TICKET ${payload.ticketId.slice(0, 8)}`);
  push(COMMAND.feed(3));
  push(COMMAND.cut);
  return Buffer.from(parts);
}

/**
 * `GS v 0`, the raster command every modern thermal printer understands: a mode
 * byte, the width and height in dots, then one bit per dot, 1 = black.
 */
export function rasterCommand(bitmap: {
  readonly widthDots: number;
  readonly heightDots: number;
  readonly raster: Buffer;
}): Buffer {
  const bytesPerRow = Math.ceil(bitmap.widthDots / 8);
  const header = Buffer.from([
    GS,
    0x76,
    0x30,
    0x00,
    bytesPerRow & 0xff,
    (bytesPerRow >> 8) & 0xff,
    bitmap.heightDots & 0xff,
    (bitmap.heightDots >> 8) & 0xff,
  ]);
  const trailer = Buffer.from([ESC, 0x64, 0x03, GS, 0x56, 0x00]);
  return Buffer.concat([Buffer.from(COMMAND.init), header, bitmap.raster, trailer]);
}

/** A human-readable preview of the same ticket, for the dry-run log. */
export function previewTicket(payload: KitchenTicketPrintPayload, options: RenderOptions = {}): string {
  const script = options.script ?? 'latin';
  return [
    `TABLE ${payload.tableLabel}`,
    `ROUND ${payload.round}`,
    ...payload.items.map(
      (item) => `${item.quantity} x ${script === 'latin' ? item.nameAlt : item.name}${item.note ? ` (${item.note})` : ''}`,
    ),
  ].join('\n');
}
