import { existsSync } from 'node:fs';
import { modifierLabel, type KitchenTicketPrintPayload } from '@dar/contracts';
import { formatPlacedTime } from './escpos';

/**
 * The Arabic path: render the ticket to a 1-bit bitmap and send it as an
 * ESC/POS raster (`GS v 0`). ESC/POS cannot shape Arabic, so the only honest way
 * to put an Arabic dish name or note on paper is to send pixels (design 7.1).
 *
 * Nothing here degrades silently. If the renderer or the font is missing, or the
 * page comes out blank, this throws `BitmapUnavailable` and the job fails where
 * the kitchen can see it, because a ticket with letters printed apart is worse
 * than a failed job.
 */
export class BitmapUnavailable extends Error {
  constructor(reason: string) {
    super(`The Arabic bitmap path is unavailable: ${reason}`);
    this.name = 'BitmapUnavailable';
  }
}

/** 80mm paper at 203dpi is 576 dots wide; 58mm is 384. */
export const PAPER_DOTS = 576;
/** Ink needs a little air above it and the cutter needs some below. */
const PAD_TOP = 8;
const PAD_BOTTOM = 14;

const FONT_CANDIDATES = [
  process.env.PRINT_FONT,
  '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansArabicUI-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

const BOLD_CANDIDATES = [
  process.env.PRINT_FONT_BOLD,
  '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansArabicUI-Bold.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

const LATIN_CANDIDATES = [
  process.env.PRINT_FONT_LATIN,
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);

export interface BitmapTicket {
  readonly widthDots: number;
  readonly heightDots: number;
  /** One bit per dot, 1 = black, rows padded to whole bytes. */
  readonly raster: Buffer;
  /** The same image as PNG, so a dry run leaves something a person can look at. */
  readonly png: Buffer;
}

interface Context2D {
  fillStyle: string;
  font: string;
  textAlign: 'left' | 'right' | 'center';
  textBaseline: string;
  direction: 'ltr' | 'rtl';
  fillRect: (x: number, y: number, w: number, h: number) => void;
  fillText: (text: string, x: number, y: number) => void;
  measureText: (text: string) => { width: number };
  getImageData: (x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray };
  drawImage: (
    source: unknown,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => void;
}

interface Canvas {
  getContext: (kind: '2d') => Context2D;
  toBuffer: (mime: 'image/png') => Buffer;
  width: number;
  height: number;
}

interface CanvasModule {
  createCanvas: (width: number, height: number) => Canvas;
  GlobalFonts: { registerFromPath: (path: string, name: string) => unknown | null };
}

/** Loaded on demand, so the text path keeps working where the native module will not load. */
async function loadCanvas(): Promise<CanvasModule> {
  try {
    return (await import('@napi-rs/canvas')) as unknown as CanvasModule;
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
 * and the time are Latin and the dish is Arabic. Each segment is drawn in the
 * face that has the glyphs for it, right to left, so nothing comes out as a box.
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
  /** Dots to pull the line back from the right edge, for a modifier under its dish. */
  readonly indent?: number;
}

/**
 * Line plan. The gaps are ink-to-ink: the renderer measures each line and spaces
 * the ink. Sizes are in dots at 80mm (576) and scale with the paper, so a 58mm
 * head prints the same ticket smaller rather than a clipped one.
 */
function layout(
  payload: KitchenTicketPrintPayload,
  widthDots: number,
): { readonly lines: Line[]; readonly height: number; readonly margin: number } {
  const scale = widthDots / PAPER_DOTS;
  const px = (dots: number): number => Math.max(12, Math.round(dots * scale));
  const placedTime = formatPlacedTime(payload.placedAt, payload.timezone);
  const lines: Line[] = [
    {
      segments: [{ text: `طاولة ${payload.tableLabel}`, latin: false }],
      size: px(76),
      bold: true,
      gap: px(16),
    },
    {
      // The time sits on the round line, at a size a cook reads across the pass:
      // lateness is measured from it.
      segments: [
        { text: `دور ${payload.round}`, latin: false },
        { text: placedTime, latin: true },
      ],
      size: px(40),
      bold: true,
      gap: px(14),
    },
  ];

  for (const item of payload.items) {
    lines.push({
      segments: [
        { text: `${item.quantity} x`, latin: true },
        { text: item.name, latin: false },
      ],
      size: px(36),
      bold: false,
      gap: item.note || item.modifiers?.length ? px(8) : px(12),
    });
    for (const modifier of item.modifiers ?? []) {
      lines.push({
        segments: [
          { text: '+', latin: true },
          // Group and option together: "بصل" alone would read as extra onion.
          { text: modifierLabel(modifier.group, modifier.name), latin: false },
        ],
        size: px(28),
        bold: false,
        gap: px(4),
        indent: px(26),
      });
    }
    if (item.note) {
      lines.push({ segments: [{ text: item.note, latin: false }], size: px(30), bold: true, gap: px(14) });
    }
  }

  lines.push({
    segments: [{ text: payload.ticketId.slice(0, 8), latin: true }],
    size: px(22),
    bold: false,
    gap: px(16),
  });

  // Generous on purpose: the raster is cropped to the ink afterwards, so this is
  // a ceiling, not the paper length.
  const height = lines.reduce((total, line) => total + line.size * 2 + line.gap, 48);
  return { lines, height, margin: px(16) };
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

  const { lines, height: canvasHeight, margin } = layout(payload, widthDots);
  const canvas = createCanvas(widthDots, canvasHeight);
  const context = canvas.getContext('2d');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, widthDots, canvasHeight);
  context.fillStyle = '#000000';
  context.textBaseline = 'top';

  const drawLine = (target: Context2D, line: Line, top: number): void => {
    let right = widthDots - margin - (line.indent ?? 0);
    for (const segment of line.segments) {
      const family = segment.latin ? 'TicketLatin' : line.bold ? 'TicketBold' : 'Ticket';
      target.font = `${line.size}px ${family}`;
      target.direction = segment.latin ? 'ltr' : 'rtl';
      target.textAlign = 'right';
      const width = target.measureText(segment.text).width;
      target.fillText(segment.text, right, top);
      right -= width + line.size * 0.3;
    }
  };

  // Em boxes lie about Arabic: a 76px line's ink can reach past its 40px
  // neighbour and touch it. So each line is measured on a scratch canvas and the
  // lines are stacked by ink, which is also what makes the ticket as short as its
  // content and no shorter.
  const tallest = lines.reduce((most, line) => Math.max(most, line.size), 0);
  const scratch = createCanvas(widthDots, tallest * 3);
  const scratchContext = scratch.getContext('2d');
  const measureInk = (line: Line): { top: number; bottom: number } => {
    scratchContext.fillStyle = '#ffffff';
    scratchContext.fillRect(0, 0, widthDots, tallest * 3);
    scratchContext.fillStyle = '#000000';
    scratchContext.textBaseline = 'top';
    drawLine(scratchContext, line, 0);
    const pixels = scratchContext.getImageData(0, 0, widthDots, tallest * 3).data;
    let top = -1;
    let bottom = -1;
    for (let row = 0; row < tallest * 3; row += 1) {
      for (let column = 0; column < widthDots; column += 1) {
        const offset = (row * widthDots + column) * 4;
        const alpha = pixels[offset + 3] ?? 0;
        const luminance =
          (pixels[offset] ?? 255) * 0.299 +
          (pixels[offset + 1] ?? 255) * 0.587 +
          (pixels[offset + 2] ?? 255) * 0.114;
        if (alpha > 128 && luminance < 128) {
          if (top < 0) top = row;
          bottom = row;
          break;
        }
      }
    }
    if (top < 0) throw new BitmapUnavailable('a ticket line rendered blank');
    return { top, bottom };
  };

  let y = PAD_TOP;
  for (const line of lines) {
    const ink = measureInk(line);
    drawLine(context, line, y - ink.top);
    y += ink.bottom - ink.top + 1 + line.gap;
  }

  const image = context.getImageData(0, 0, widthDots, canvasHeight).data;
  const isDark = (row: number, column: number): boolean => {
    const offset = (row * widthDots + column) * 4;
    const alpha = image[offset + 3] ?? 0;
    const luminance =
      (image[offset] ?? 255) * 0.299 +
      (image[offset + 1] ?? 255) * 0.587 +
      (image[offset + 2] ?? 255) * 0.114;
    return alpha > 128 && luminance < 128;
  };

  // The paper length is the ink, not the canvas: blank dots are paper and time
  // on every ticket a kitchen prints.
  let firstRow = -1;
  let lastRow = -1;
  for (let row = 0; row < canvasHeight; row += 1) {
    let inked = false;
    for (let column = 0; column < widthDots; column += 1) {
      if (isDark(row, column)) {
        inked = true;
        break;
      }
    }
    if (inked) {
      if (firstRow < 0) firstRow = row;
      lastRow = row;
    }
  }
  if (firstRow < 0) throw new BitmapUnavailable('the rendered ticket came out blank');

  const top = Math.max(0, firstRow - PAD_TOP);
  const bottom = Math.min(canvasHeight - 1, lastRow + PAD_BOTTOM);
  const heightDots = bottom - top + 1;
  const bytesPerRow = Math.ceil(widthDots / 8);
  const raster = Buffer.alloc(bytesPerRow * heightDots);

  for (let row = 0; row < heightDots; row += 1) {
    for (let column = 0; column < widthDots; column += 1) {
      if (!isDark(top + row, column)) continue;
      const index = row * bytesPerRow + (column >> 3);
      raster[index] = (raster[index] ?? 0) | (0x80 >> (column & 7));
    }
  }

  const cropped = createCanvas(widthDots, heightDots);
  cropped
    .getContext('2d')
    .drawImage(canvas, 0, top, widthDots, heightDots, 0, 0, widthDots, heightDots);

  return {
    widthDots,
    heightDots,
    raster,
    png: cropped.toBuffer('image/png'),
  };
}
