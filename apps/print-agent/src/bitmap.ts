import { existsSync } from 'node:fs';
import type { KitchenTicketPrintPayload } from '@dar/contracts';

/**
 * The Arabic path: render the ticket to a 1-bit bitmap and send it as an
 * ESC/POS raster (`GS v 0`). ESC/POS cannot shape Arabic, so the only honest way
 * to put an Arabic dish name or note on paper is to send pixels (design 7.1).
 *
 * Nothing here degrades silently. If the renderer or the font is missing, this
 * throws `BitmapUnavailable` and the job fails where the kitchen can see it,
 * because a ticket with letters printed apart is worse than a failed job.
 */
export class BitmapUnavailable extends Error {
  constructor(reason: string) {
    super(`The Arabic bitmap path is unavailable: ${reason}`);
    this.name = 'BitmapUnavailable';
  }
}

/** 80mm paper at 203dpi is 576 dots wide; 58mm is 384. */
export const PAPER_DOTS = 576;

const FONT_CANDIDATES = [
  process.env.PRINT_FONT,
  '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansArabicUI-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

const LATIN_CANDIDATES = [
  process.env.PRINT_FONT_LATIN,
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

const BOLD_CANDIDATES = [
  process.env.PRINT_FONT_BOLD,
  '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansArabicUI-Bold.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

export interface BitmapTicket {
  readonly widthDots: number;
  readonly heightDots: number;
  /** One bit per dot, 1 = black, rows padded to whole bytes. */
  readonly raster: Buffer;
  /** The same image as PNG, so a dry run leaves something a person can look at. */
  readonly png: Buffer;
}

interface CanvasModule {
  createCanvas: (width: number, height: number) => {
    getContext: (kind: '2d') => {
      fillStyle: string;
      font: string;
      textAlign: 'left' | 'right' | 'center';
      textBaseline: string;
      direction: 'ltr' | 'rtl';
      fillRect: (x: number, y: number, w: number, h: number) => void;
      fillText: (text: string, x: number, y: number) => void;
      getImageData: (x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray };
      measureText: (text: string) => { width: number };
    };
    toBuffer: (mime: 'image/png') => Buffer;
  };
  GlobalFonts: { registerFromPath: (path: string, name: string) => unknown | null };
}

/**
 * The canvas is loaded on demand so the text path keeps working on a box where
 * the native module will not load at all.
 */
async function loadCanvas(): Promise<CanvasModule> {
  try {
    const module = (await import('@napi-rs/canvas')) as unknown as CanvasModule;
    return module;
  } catch (error) {
    throw new BitmapUnavailable(
      `the canvas module did not load (${error instanceof Error ? error.message : String(error)})`,
    );
  }
}

function firstExisting(paths: readonly string[]): string | null {
  for (const path of paths) {
    if (existsSync(path)) return path;
  }
  return null;
}

/**
 * A line is a run of segments, because a ticket line mixes scripts: the quantity
 * is Latin and the dish is Arabic. Each segment is drawn in the face that has
 * the glyphs for it, right to left, so nothing comes out as a box.
 */
interface Segment {
  readonly text: string;
  readonly latin: boolean;
}

interface Line {
  readonly segments: readonly Segment[];
  readonly size: number;
  readonly bold: boolean;
  readonly gap: number;
}

/** Line plan, so the height is computed rather than guessed. */
function layout(payload: KitchenTicketPrintPayload): { readonly lines: Line[]; readonly height: number } {
  const lines: Line[] = [
    { segments: [{ text: `طاولة ${payload.tableLabel}`, latin: false }], size: 76, bold: true, gap: 24 },
    { segments: [{ text: `دور ${payload.round}`, latin: false }], size: 34, bold: true, gap: 16 },
  ];

  for (const item of payload.items) {
    lines.push({
      segments: [
        { text: `${item.quantity} x`, latin: true },
        { text: item.name, latin: false },
      ],
      size: 36,
      bold: false,
      gap: item.note ? 8 : 14,
    });
    if (item.note) {
      lines.push({ segments: [{ text: item.note, latin: false }], size: 30, bold: true, gap: 16 });
    }
  }

  lines.push({
    segments: [{ text: payload.ticketId.slice(0, 8), latin: true }],
    size: 24,
    bold: false,
    gap: 10,
  });

  // 32 at the top and 32 at the bottom, so a descender on the last line is
  // never cut off by the edge of the raster.
  const height = lines.reduce((total, line) => total + line.size + line.gap, 64);
  return { lines, height };
}

export async function renderTicketBitmap(
  payload: KitchenTicketPrintPayload,
  options: { widthDots?: number; fontPath?: string; boldFontPath?: string } = {},
): Promise<BitmapTicket> {
  const widthDots = options.widthDots ?? PAPER_DOTS;
  const regularPath = options.fontPath ?? firstExisting(FONT_CANDIDATES);
  if (!regularPath) {
    throw new BitmapUnavailable('no Arabic font was found on this machine (set PRINT_FONT)');
  }
  if (!existsSync(regularPath)) {
    throw new BitmapUnavailable(`there is no font at ${regularPath}`);
  }
  const boldPath = options.boldFontPath ?? firstExisting(BOLD_CANDIDATES) ?? regularPath;

  const latinPath = firstExisting(LATIN_CANDIDATES) ?? regularPath;
  const { createCanvas, GlobalFonts } = await loadCanvas();
  try {
    // A font that will not load comes back empty rather than throwing, and the
    // canvas then draws in some default face. That is exactly the silent
    // degradation this path must not do, so the registration is checked.
    const registered = [
      GlobalFonts.registerFromPath(regularPath, 'Ticket'),
      GlobalFonts.registerFromPath(boldPath, 'TicketBold'),
      GlobalFonts.registerFromPath(latinPath, 'TicketLatin'),
    ];
    if (registered.some((key) => !key)) {
      throw new BitmapUnavailable(`the font at ${regularPath} could not be read`);
    }
  } catch (error) {
    if (error instanceof BitmapUnavailable) throw error;
    throw new BitmapUnavailable(
      `the font at ${regularPath} could not be registered (${error instanceof Error ? error.message : String(error)})`,
    );
  }

  const { lines, height } = layout(payload);
  const canvas = createCanvas(widthDots, height);
  const context = canvas.getContext('2d');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, widthDots, height);
  context.fillStyle = '#000000';
  context.direction = 'rtl';
  context.textAlign = 'right';
  context.textBaseline = 'top';

  const margin = 16;
  let y = margin;
  for (const line of lines) {
    let right = widthDots - margin;
    for (const segment of line.segments) {
      const family = segment.latin ? 'TicketLatin' : line.bold ? 'TicketBold' : 'Ticket';
      context.font = `${line.size}px ${family}`;
      context.direction = segment.latin ? 'ltr' : 'rtl';
      context.textAlign = 'right';
      const width = context.measureText(segment.text).width;
      context.fillText(segment.text, right, y);
      right -= width + line.size * 0.25;
    }
    y += line.size + line.gap;
  }

  const png = canvas.toBuffer('image/png');
  const image = context.getImageData(0, 0, widthDots, height).data;
  const bytesPerRow = Math.ceil(widthDots / 8);
  const raster = Buffer.alloc(bytesPerRow * height);

  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < widthDots; column += 1) {
      const offset = (row * widthDots + column) * 4;
      const alpha = image[offset + 3] ?? 0;
      const luminance =
        (image[offset] ?? 255) * 0.299 + (image[offset + 1] ?? 255) * 0.587 + (image[offset + 2] ?? 255) * 0.114;
      // A dot prints when it is dark enough to read; transparent paper stays white.
      if (alpha > 128 && luminance < 128) {
        const index = row * bytesPerRow + (column >> 3);
        raster[index] = (raster[index] ?? 0) | (0x80 >> (column & 7));
      }
    }
  }

  // A blank raster is a failed print dressed as a success. Nothing on a kitchen
  // ticket is shorter than a few hundred dark bytes.
  const inked = raster.reduce((count, byte) => count + (byte === 0 ? 0 : 1), 0);
  if (inked < 50) {
    throw new BitmapUnavailable('the rendered ticket came out blank');
  }

  return { widthDots, heightDots: height, raster, png };
}
