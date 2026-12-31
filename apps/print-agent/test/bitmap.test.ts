import { describe, expect, it } from 'vitest';
import type { KitchenTicketPrintPayload } from '@dar/contracts';
import { BitmapUnavailable, renderTicketBitmap } from '../src/bitmap';
import { rasterCommand } from '../src/escpos';

const payload: KitchenTicketPrintPayload = {
  ticketId: 'c6a0fa98-f221-4efa-b21d-4c9e93a42de7',
  station: 'مشويات',
  tableLabel: '12',
  round: 3,
  placedAt: '2026-12-31T10:49:00.000Z',
  timezone: 'Africa/Cairo',
  items: [
    { quantity: 2, name: 'كفتة مشوية', nameAlt: 'Grilled kofta', note: 'بدون سمسم' },
    { quantity: 1, name: 'شاي بالنعناع', nameAlt: 'Mint tea', note: null },
  ],
};

describe('renderTicketBitmap', () => {
  it('produces a raster one bit per dot, padded to whole bytes per row', async () => {
    const bitmap = await renderTicketBitmap(payload);
    const bytesPerRow = Math.ceil(bitmap.widthDots / 8);

    expect(bitmap.widthDots).toBe(576);
    expect(bytesPerRow).toBe(72);
    expect(bitmap.raster.byteLength).toBe(bytesPerRow * bitmap.heightDots);
  });

  it('has ink on it: shaped Arabic is pixels, not an empty strip', async () => {
    const bitmap = await renderTicketBitmap(payload);
    const dark = [...bitmap.raster].filter((byte) => byte !== 0).length;
    expect(dark).toBeGreaterThan(200);
  });

  it('grows taller with more lines, so nothing is clipped', async () => {
    const short = await renderTicketBitmap({ ...payload, items: [payload.items[0]!] });
    const tall = await renderTicketBitmap(payload);
    expect(tall.heightDots).toBeGreaterThan(short.heightDots);
  });

  it('leaves a PNG behind so a person can look at it', async () => {
    const bitmap = await renderTicketBitmap(payload);
    expect(bitmap.png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('refuses rather than degrading when the font is not there', async () => {
    await expect(
      renderTicketBitmap(payload, { fontPath: '/nonexistent/font.ttf' }),
    ).rejects.toThrow(BitmapUnavailable);
  });
});

describe('rasterCommand', () => {
  it('writes the GS v 0 header with the width in bytes and the height in dots', async () => {
    const bitmap = await renderTicketBitmap(payload);
    const bytes = rasterCommand(bitmap);
    const header = [...bytes.subarray(2, 10)];

    expect(header[0]).toBe(0x1d);
    expect(header[1]).toBe(0x76);
    expect(header[2]).toBe(0x30);
    expect(header[3]).toBe(0x00);
    expect(header[4]).toBe(72);
    expect(header[5]).toBe(0);
    expect(header[6]).toBe(bitmap.heightDots & 0xff);
    expect(header[7]).toBe((bitmap.heightDots >> 8) & 0xff);
    expect(bytes.byteLength).toBe(2 + 8 + bitmap.raster.byteLength + 6);
  });

  it('ends with feed and cut, like the text ticket', async () => {
    const bytes = rasterCommand(await renderTicketBitmap(payload));
    expect([...bytes.subarray(bytes.length - 6)]).toEqual([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x00]);
  });
});
