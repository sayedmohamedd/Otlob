import { describe, expect, it } from 'vitest';
import type { KitchenTicketPrintPayload } from '@dar/contracts';
import { ArabicNeedsBitmap, BadTimezone, formatPlacedTime, previewTicket, renderTicket } from '../src/escpos';

const payload: KitchenTicketPrintPayload = {
  ticketId: '2fb395b3-9ae6-4d71-9d95-a8ceb2e12e63',
  station: 'مشويات',
  tableLabel: '12',
  round: 3,
  placedAt: '2026-12-31T10:36:29.839Z',
  timezone: 'Africa/Cairo',
  items: [
    { quantity: 2, name: 'كفتة مشوية', nameAlt: 'Grilled kofta', note: 'بدون سمسم' },
    { quantity: 1, name: 'شاي', nameAlt: 'Tea', note: null },
  ],
};

const text = (bytes: Buffer): string => bytes.toString('latin1');

describe('renderTicket', () => {
  it('starts the printer and prints the table number at double size', () => {
    const bytes = renderTicket(payload);
    expect([...bytes.subarray(0, 2)]).toEqual([0x1b, 0x40]);
    expect(bytes.includes(Buffer.from([0x1d, 0x21, 0x11]))).toBe(true);
    expect(text(bytes)).toContain('TABLE 12');
  });

  it('prints each line with its quantity, in the Latin name', () => {
    const bytes = renderTicket(payload);
    expect(text(bytes)).toContain('2 x Grilled kofta');
    expect(text(bytes)).toContain('1 x Tea');
    expect(text(bytes)).toContain('ROUND 3');
  });

  it('puts a note in bold and turns bold off again', () => {
    const withLatinNote: KitchenTicketPrintPayload = {
      ...payload,
      items: [{ quantity: 2, name: 'كفتة', nameAlt: 'Grilled kofta', note: 'no sesame' }],
    };
    const bytes = text(renderTicket(withLatinNote));
    const boldOn = bytes.indexOf('\x1bE\x01');
    const note = bytes.indexOf('>> no sesame');
    const boldOff = bytes.indexOf('\x1bE\x00');
    expect(boldOn).toBeGreaterThan(-1);
    expect(note).toBeGreaterThan(boldOn);
    expect(boldOff).toBeGreaterThan(note);
  });

  it('points at the screen when the note is Arabic, instead of printing letters apart', () => {
    const bytes = text(renderTicket(payload));
    expect(bytes).toContain('>> NOTE IN ARABIC - SEE THE SCREEN');
    expect(bytes).not.toContain('بدون');
  });

  it('feeds and cuts, so the ticket comes off the roll', () => {
    const bytes = renderTicket(payload);
    const tail = bytes.subarray(bytes.length - 3);
    expect([...tail]).toEqual([0x1d, 0x56, 0x00]);
    expect(text(bytes)).toContain('\x1bd\x03');
  });

  it('never prints a price, a total or a currency', () => {
    const bytes = text(renderTicket(payload));
    for (const forbidden of ['EGP', 'ج.م', 'TOTAL', 'price']) {
      expect(bytes).not.toContain(forbidden);
    }
  });

  it('refuses Arabic rather than printing separated letters', () => {
    const arabicOnly: KitchenTicketPrintPayload = {
      ...payload,
      items: [{ quantity: 1, name: 'كفتة', nameAlt: 'كفتة', note: null }],
    };
    expect(() => renderTicket(arabicOnly, { script: 'latin' })).toThrow(ArabicNeedsBitmap);
  });

  it('prints Arabic bytes only when the caller asks for the Arabic script', () => {
    const bytes = renderTicket(
      { ...payload, items: [{ quantity: 1, name: 'كفتة', nameAlt: 'Kofta', note: null }] },
      { script: 'arabic' },
    );
    expect(bytes.toString('utf8')).toContain('كفتة');
  });

  it('has a preview that says the same thing in one line per item', () => {
    expect(previewTicket(payload)).toContain('2 x Grilled kofta (بدون سمسم)');
  });

  it('refuses an unknown timezone instead of printing UTC', () => {
    expect(() => formatPlacedTime('2026-12-31T10:36:29.839Z', 'Mars/Olympus')).toThrow(BadTimezone);
  });
});
