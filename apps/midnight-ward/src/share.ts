import { BLANK_OFFERS, CARD_SET, ITEM_TYPES, KINDS, LIMITS, TEMPLATES, TILES, checkDrawing, levelOf, normalize } from './drawing';
import type { Drawing, Kind } from './drawing';
import type { LevelDef } from './levels';

/**
 * The share code of a drawn night. `v1.` and then URL-safe base64 of these bytes, bits most significant first:
 *
 *   2 bits    the height of the room minus 7
 *   3 bits    each tile inside the room, row by row, 7 to a row: `.#BWwsnc` (`TILES`)
 *   2 bits    the template of the girl, the wisp, the shade, the snuffer
 *   2 bits    the bells, the salt, the candles
 *   2 bits    the number of cards, then 3 bits for each card (an index into `CARD_SET`)
 *   0 or 4+   only when the drawing has a blank card: a 1 bit, 1 bit for the number of blank cards minus one, then 2 bits for each (an index into
 *             `BLANK_OFFERS`). A drawing with none has no such tail, so its code is what it was before blank cards. Padding is zeros, so a 1 here is a tail.
 *   0-7 bits  zero padding up to a whole byte
 *   8 bits    the check byte: CRC-8 (polynomial 0x07) of every byte before it
 *
 * The longest code, with a room of 9 rows, 3 cards and the tail of a blank card, is 34 characters (a tail of 4 bits more than a code with no blank card, which a byte boundary absorbs). One drawing has one code: a decoded code is encoded again and must be
 * the code it came from, so that padding that is not zero, or a template for a kind with no ghost, is rejected and no night has two spellings.
 */
export const VERSION = 1;
export const PREFIX = `v${VERSION}.`;

/** The longest code of any drawing, from the layout above. */
export const MAX_CODE_LENGTH = 40;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const INTERIOR_WIDTH = LIMITS.width - 2;
const TEMPLATE_KINDS: readonly Kind[] = KINDS;

class Writer {
  readonly bits: number[] = [];
  put(value: number, width: number): void {
    for (let i = width - 1; i >= 0; i--) this.bits.push((value >> i) & 1);
  }
  bytes(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | (this.bits[i + j] ?? 0);
      out.push(byte);
    }
    return out;
  }
}

class Reader {
  at = 0;
  constructor(private readonly bytes: readonly number[], private readonly end: number) {}
  /** The bits not read yet. */
  get left(): number {
    return this.end - this.at;
  }
  take(width: number): number {
    let value = 0;
    for (let i = 0; i < width; i++) {
      if (this.at >= this.end) throw new RangeError('short');
      value = (value << 1) | ((this.bytes[this.at >> 3]! >> (7 - (this.at & 7))) & 1);
      this.at++;
    }
    return value;
  }
}

/** CRC-8 with the polynomial 0x07 over a list of bytes. */
export function crc8(bytes: readonly number[]): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

/** Base64 without padding, in the URL-safe alphabet. */
export function toBase64Url(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]!;
    if (i + 1 < bytes.length) out += ALPHABET[(n >> 6) & 63]!;
    if (i + 2 < bytes.length) out += ALPHABET[n & 63]!;
  }
  return out;
}

/** The bytes of a URL-safe base64 text, or `null` when it is not one (a character outside the alphabet, or a length no byte count makes). */
export function fromBase64Url(text: string): number[] | null {
  if (text.length % 4 === 1) return null;
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of text) {
    const index = ALPHABET.indexOf(ch);
    if (index < 0) return null;
    value = (value << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 255);
      value &= (1 << bits) - 1;
    }
  }
  return bytes;
}

/** The code of a complete drawing. Throws for one that is not complete: the editor only asks for a code when the drawing is. */
export function encodeDrawing(drawing: Drawing): string {
  const problems = checkDrawing(drawing);
  if (problems.length > 0) throw new Error(`the drawing is not complete: ${problems[0]}`);
  const d = normalize(drawing);
  const w = new Writer();
  w.put(d.rows.length - LIMITS.minHeight, 2);
  for (const row of d.rows.slice(1, -1)) for (const ch of row.slice(1, -1)) w.put(TILES.indexOf(ch), 3);
  for (const kind of TEMPLATE_KINDS) w.put(d.templates[kind], 2);
  for (const type of ITEM_TYPES) w.put(d.items[type], 2);
  w.put(d.cards.length, 2);
  for (const card of d.cards) w.put(card, 3);
  if (d.blanks && d.blanks.length > 0) {
    w.put(1, 1);
    w.put(d.blanks.length - 1, 1);
    for (const offer of d.blanks) w.put(offer, 2);
  }
  const bytes = w.bytes();
  return PREFIX + toBase64Url([...bytes, crc8(bytes)]);
}

export type Decoded = { ok: true; drawing: Drawing } | { ok: false; reason: string };

const fail = (reason: string): Decoded => ({ ok: false, reason });

/**
 * Reads a share code. It never throws: a code that cannot be read gives the reason, as a short sentence for a player. A code is read only
 * when it is exactly what `encodeDrawing` makes of the drawing in it.
 */
export function decodeDrawing(code: unknown): Decoded {
  try {
    return read(code);
  } catch {
    return fail('The code could not be read.');
  }
}

function read(code: unknown): Decoded {
  if (typeof code !== 'string' || code.length === 0) return fail('The link holds no night.');
  if (code.length > MAX_CODE_LENGTH) return fail('The code is too long to be a night.');
  const version = /^v(\d+)\./.exec(code);
  if (!version) return fail('The link is not a night code.');
  if (version[1] !== String(VERSION)) return fail(`The night was drawn with version ${version[1]} of the editor, which this game cannot read.`);
  const body = code.slice(PREFIX.length);
  const bytes = fromBase64Url(body);
  if (bytes === null || bytes.length < 3) return fail('The code has a character that does not belong, or is cut short.');
  const data = bytes.slice(0, -1);
  if (crc8(data) !== bytes.at(-1)) return fail('The code is damaged: its check byte does not match.');

  const r = new Reader(data, data.length * 8);
  const height = r.take(2) + LIMITS.minHeight;
  if (height > LIMITS.maxHeight) return fail('The room is taller than any night.');
  const rows = ['#########'];
  for (let y = 0; y < height - 2; y++) {
    let row = '#';
    for (let x = 0; x < INTERIOR_WIDTH; x++) row += TILES[r.take(3)]!;
    rows.push(row + '#');
  }
  rows.push('#########');
  const templates = { girl: 0, wisp: 0, shade: 0, snuffer: 0 };
  for (const kind of TEMPLATE_KINDS) {
    const t = r.take(2);
    if (t >= TEMPLATES[kind].length) return fail(`The ${kind} has a page that does not exist.`);
    templates[kind] = t;
  }
  const items = { bell: 0, salt: 0, candle: 0 };
  for (const type of ITEM_TYPES) items[type] = r.take(2);
  const cards: number[] = [];
  const count = r.take(2);
  for (let i = 0; i < count; i++) {
    const card = r.take(3);
    if (card >= CARD_SET.length) return fail('A card in the code is not one of the cards of the nights.');
    cards.push(card);
  }
  const drawing: Drawing = { rows, templates, items, cards };
  // A tail only when the next bit is a 1: zeros are the padding of a drawing with no blank card.
  if (r.left > 0 && r.take(1) === 1) {
    const blanks: number[] = [];
    const count = r.take(1) + 1;
    for (let i = 0; i < count; i++) {
      const offer = r.take(2);
      if (offer >= BLANK_OFFERS.length) return fail('A blank card in the code is not one of the offers of the editor.');
      blanks.push(offer);
    }
    drawing.blanks = blanks;
  }
  const problems = checkDrawing(drawing);
  if (problems.length > 0) return fail(problems[0]!);
  if (encodeDrawing(drawing) !== code) return fail('The code is not the way the editor writes this night.');
  return { ok: true, drawing };
}

/** The hash that plays a drawn night, and the hash that opens it in the editor. */
export const playHash = (code: string): string => `#/drawn/${encodeURIComponent(code)}`;
export const editHash = (code: string): string => `#/draw/${encodeURIComponent(code)}`;

/** The whole address of a page that plays the night: the page's own address without its hash, then the hash. */
export function shareLink(code: string, page: string): string {
  return `${page.replace(/#.*$/, '')}${playHash(code)}`;
}

export type LevelFromCode = { ok: true; level: LevelDef; drawing: Drawing } | { ok: false; reason: string };

/** The level a code holds, ready for the play screen. */
export function levelFromCode(code: unknown): LevelFromCode {
  const decoded = decodeDrawing(code);
  if (!decoded.ok) return decoded;
  return { ok: true, level: levelOf(decoded.drawing, code as string), drawing: decoded.drawing };
}
