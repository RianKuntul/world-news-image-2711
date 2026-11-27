// draw.ts — draws "The World in One Day", a newspaper front page summing up
// Friday 27 November 2026, and writes it as a 1024x1024 PNG.
// Written from scratch for the news-image-20261127 competition.
// Node 22 standard library only (node:fs, node:zlib, node:path).

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// PNG encoder: raw RGB scanlines (filter 0), zlib deflate, CRC32 per chunk.
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(pixels: Uint8Array, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const src = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter byte: none
    src.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Canvas: an RGB pixel buffer with small drawing primitives.
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

class Canvas {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fillRect(0, 0, w, h, bg);
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * this.w + xx) * 3;
        this.px[i] = c[0];
        this.px[i + 1] = c[1];
        this.px[i + 2] = c[2];
      }
    }
  }
  hline(x: number, y: number, w: number, c: RGB, t = 1): void {
    this.fillRect(x, y, w, t, c);
  }
  vline(x: number, y: number, h: number, c: RGB, t = 1): void {
    this.fillRect(x, y, t, h, c);
  }
  // Bresenham line.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  // Filled circle by horizontal spans.
  disc(cx: number, cy: number, r: number, c: RGB): void {
    for (let dy = -r; dy <= r; dy++) {
      const span = Math.floor(Math.sqrt(r * r - dy * dy));
      this.fillRect(cx - span, cy + dy, span * 2 + 1, 1, c);
    }
  }
  // Filled triangle, scanline fill.
  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      const edges: Array<[number, number, number, number]> = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
      for (const [ax, ay, bx, by] of edges) {
        if ((ay <= y && by > y) || (by <= y && ay > y)) {
          xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
        }
      }
      if (xs.length >= 2) {
        const lo = Math.floor(Math.min(...xs));
        const hi = Math.ceil(Math.max(...xs));
        this.fillRect(lo, y, hi - lo + 1, 1, c);
      }
    }
  }
  // Rectangle outline.
  frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
    this.fillRect(x, y, w, t, c);
    this.fillRect(x, y + h - t, w, t, c);
    this.fillRect(x, y, t, h, c);
    this.fillRect(x + w - t, y, t, h, c);
  }
}

// ---------------------------------------------------------------------------
// A 5x7 bitmap font, drawn from my own glyph patterns. Uppercase letters,
// digits and common punctuation; text is rendered in capitals throughout.
// Each glyph is 7 rows of 5 bits, '#' = ink.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '#.##.', '#..##'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  '*': ['.....', '.#.#.', '..#..', '#####', '..#..', '.#.#.', '.....'],
  '$': ['..#..', '.####', '#.#.#', '.###.', '..#.#', '####.', '..#..'],
};

// Width of one glyph cell in pixels at scale 1 (5 px glyph + 1 px gap).
const CELL = 6;

function textWidth(text: string, scale: number): number {
  return text.length * CELL * scale - scale;
}

function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, color: RGB): void {
  // Normalise typographic punctuation to glyphs this font carries.
  const clean = text.toUpperCase().replace(/[\u2019\u2018]/g, "'").replace(/[\u2014\u2013]/g, '-').replace(/\u2022/g, '-');
  let cx = x;
  for (const ch of clean) {
    const glyph = GLYPHS[ch] ?? GLYPHS['?'];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === '#') {
          cv.fillRect(cx + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cx += CELL * scale;
  }
}

// Word-wrap plain text to a pixel width; returns lines of wrapped text.
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? cur + ' ' + word : word;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawPara(cv: Canvas, text: string, x: number, y: number, maxWidth: number, scale: number, color: RGB, lineGap = 3): number {
  const lines = wrapText(text, maxWidth, scale);
  const lh = 7 * scale + lineGap;
  lines.forEach((ln, i) => drawText(cv, ln, x, y + i * lh, scale, color));
  return y + lines.length * lh;
}

// ---------------------------------------------------------------------------
// Palette — a broadsheet: warm paper, ink navy, and one accent per story.
// ---------------------------------------------------------------------------

const PAPER: RGB = [247, 242, 231];
const INK: RGB = [18, 24, 38];
const NAVY: RGB = [20, 33, 61];
const NAVY_SOFT: RGB = [38, 54, 92];
const GOLD: RGB = [201, 162, 39];
const RED: RGB = [178, 44, 36];
const TEAL: RGB = [24, 110, 110];
const RUST: RGB = [196, 90, 26];
const SLATE: RGB = [90, 96, 110];
const WHITE: RGB = [255, 255, 255];
const CARD_BG: RGB = [255, 255, 255];
const RULE: RGB = [18, 24, 38];

// ---------------------------------------------------------------------------
// Layout: masthead, hero (New Zealand deadlock + seat chart), six story
// cards in two rows of three, and an "also today" footer strip.
// ---------------------------------------------------------------------------

const MARGIN = 28;

function masthead(cv: Canvas): void {
  cv.fillRect(0, 0, W, 118, NAVY);
  const title = 'THE WORLD IN ONE DAY';
  drawText(cv, title, Math.floor((W - textWidth(title, 6)) / 2), 18, 6, WHITE);
  cv.hline(MARGIN, 76, W - 2 * MARGIN, GOLD, 3);
  const date = 'FRIDAY 27 NOVEMBER 2026';
  drawText(cv, date, Math.floor((W - textWidth(date, 3)) / 2), 88, 3, GOLD);
}

// A stacked parliament bar: 130 seats — Right bloc 65 (navy), Opportunity 7
// (gold), Left bloc 58 (teal). A marker at seat 66 shows the majority line.
function seatChart(cv: Canvas, x: number, y: number, w: number): void {
  const barH = 34;
  const total = 130;
  const segments: Array<{ seats: number; color: RGB; label: string }> = [
    { seats: 65, color: NAVY_SOFT, label: 'RIGHT BLOC 65' },
    { seats: 7, color: GOLD, label: 'OPPORTUNITY 7' },
    { seats: 58, color: TEAL, label: 'LEFT BLOC 58' },
  ];
  let sx = x;
  const labelSpans: Array<{ text: string; cx: number; color: RGB }> = [];
  for (const seg of segments) {
    const sw = Math.round((seg.seats / total) * w);
    cv.fillRect(sx, y, sw, barH, seg.color);
    // Label centred inside its own segment, in white (ink on the gold one).
    const inBar = seg.seats === 7 ? '7' : seg.label;
    const labelColor: RGB = seg.seats === 7 ? INK : WHITE;
    labelSpans.push({ text: inBar, cx: sx + Math.floor(sw / 2), color: labelColor });
    sx += sw;
  }
  cv.frame(x, y, w, barH, INK, 2);
  // Majority marker at seat 66 of 130.
  const markX = x + Math.round((66 / total) * w);
  cv.vline(markX, y - 6, barH + 12, RED, 3);
  // Labels drawn last so they sit on top of the marker line.
  for (const span of labelSpans) {
    drawText(cv, span.text, span.cx - Math.floor(textWidth(span.text, 2) / 2), y + 10, 2, span.color);
  }
  const note = '66 FOR A MAJORITY';
  drawText(cv, note, markX - Math.floor(textWidth(note, 2) / 2), y + barH + 10, 2, RED);
}

function hero(cv: Canvas): void {
  const y = 130;
  const h = 296;
  cv.fillRect(MARGIN, y, W - 2 * MARGIN, h, CARD_BG);
  cv.frame(MARGIN, y, W - 2 * MARGIN, h, INK, 2);
  // Kicker strip.
  cv.fillRect(MARGIN, y, W - 2 * MARGIN, 30, RED);
  drawText(cv, 'LEAD STORY  -  WELLINGTON', MARGIN + 14, y + 8, 2, WHITE);
  // Headline, left two-thirds.
  const hx = MARGIN + 18;
  let hy = y + 48;
  drawText(cv, 'HUNG', hx, hy, 9, INK);
  hy += 9 * 7 + 8;
  drawText(cv, 'PARLIAMENT', hx, hy, 9, INK);
  hy += 9 * 7 + 8;
  drawText(cv, 'IN NEW ZEALAND', hx, hy, 5, RED);
  hy += 5 * 7 + 14;
  drawPara(
    cv,
    'THE FINAL COUNT GIVES NEITHER BLOC A MAJORITY. LUXON\u2019S COALITION AND THE LABOUR-LED BLOC TIE AT 65 SEATS EACH IN THE 130-SEAT HOUSE.',
    hx,
    hy,
    560,
    2,
    INK,
  );
  // Seat chart, right third, stacked under a caption.
  const chartX = MARGIN + 620;
  const chartW = W - 2 * MARGIN - 620 - 18;
  drawText(cv, 'WHO HOLDS THE HOUSE?', chartX, y + 52, 2, SLATE);
  seatChart(cv, chartX, y + 86, chartW);
  drawPara(
    cv,
    'THE NEW CENTRIST OPPORTUNITY PARTY WON SEVEN SEATS. ITS LEADER QIULAE WONG NOW DECIDES WHO GOVERNS.',
    chartX,
    y + 178,
    chartW,
    2,
    INK,
  );
}

// Small pictogram helpers, one per card, drawn with plain shapes.
function iconFlame(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  cv.tri(x + 8 * s, y, x + 16 * s, y + 14 * s, x, y + 14 * s, c);
  cv.tri(x + 3 * s, y + 8 * s, x + 13 * s, y + 8 * s, x + 8 * s, y + 18 * s, [255, 196, 66]);
  cv.disc(x + 8 * s, y + 12 * s, 2 * s, [255, 220, 120]);
}
function iconShip(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  // Hull: a wide trapezoid drawn as two triangles, bow to the right.
  cv.tri(x, y + 10 * s, x + 18 * s, y + 10 * s, x + 14 * s, y + 17 * s, c);
  cv.tri(x, y + 10 * s, x + 4 * s, y + 17 * s, x + 14 * s, y + 17 * s, c);
  // Mast and sail.
  cv.fillRect(x + 8 * s, y + 1 * s, 2 * s, 9 * s, c);
  cv.tri(x + 10 * s, y + 2 * s, x + 15 * s, y + 9 * s, x + 10 * s, y + 9 * s, WHITE);
  // Waves under the hull.
  cv.hline(x - 2 * s, y + 19 * s, 22 * s, TEAL, 2);
  cv.hline(x + 2 * s, y + 22 * s, 14 * s, TEAL, 2);
}
function iconFire(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  iconFlame(cv, x, y, s, c);
  cv.fillRect(x + 2 * s, y + 18 * s, 14 * s, 2 * s, INK);
  cv.fillRect(x, y + 21 * s, 18 * s, 2 * s, INK);
}
function iconMountain(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  cv.tri(x, y + 16 * s, x + 9 * s, y + 2 * s, x + 18 * s, y + 16 * s, c);
  cv.tri(x + 6 * s, y + 7 * s, x + 9 * s, y + 2 * s, x + 12 * s, y + 7 * s, WHITE);
  cv.fillRect(x, y + 18 * s, 18 * s, 2 * s, INK);
  cv.disc(x + 14 * s, y + 5 * s, 2 * s, GOLD);
}
function iconJet(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  cv.tri(x + 2 * s, y + 8 * s, x + 18 * s, y + 4 * s, x + 18 * s, y + 12 * s, c);
  cv.tri(x + 6 * s, y + 8 * s, x + 12 * s, y + 2 * s, x + 12 * s, y + 14 * s, c);
  cv.tri(x + 4 * s, y + 9 * s, x + 8 * s, y + 15 * s, x + 10 * s, y + 9 * s, c);
}
function iconChart(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  cv.fillRect(x, y + 12 * s, 4 * s, 8 * s, c);
  cv.fillRect(x + 6 * s, y + 8 * s, 4 * s, 12 * s, c);
  cv.fillRect(x + 12 * s, y + 4 * s, 4 * s, 16 * s, RED);
  cv.line(x, y + 20 * s, x + 18 * s, y + 20 * s, INK);
}

interface StoryCard {
  tag: string;
  accent: RGB;
  headline: string;
  body: string;
  icon: (cv: Canvas, x: number, y: number, s: number, c: RGB) => void;
}

function storyCard(cv: Canvas, x: number, y: number, w: number, h: number, card: StoryCard): void {
  cv.fillRect(x, y, w, h, CARD_BG);
  cv.frame(x, y, w, h, INK, 2);
  cv.fillRect(x, y, w, 26, card.accent);
  drawText(cv, card.tag, x + 10, y + 7, 2, WHITE);
  // Pictogram in the top-right corner of the headline area.
  card.icon(cv, x + w - 46, y + 38, 2, card.accent);
  const tx = x + 12;
  const tw = w - 24 - 48;
  let ty = y + 40;
  ty = drawPara(cv, card.headline, tx, ty, tw, 3, INK, 4);
  cv.hline(tx, ty + 6, w - 24, RULE, 1);
  drawPara(cv, card.body, tx, ty + 16, w - 24, 2, INK, 4);
}

const CARDS_ROW_1: StoryCard[] = [
  {
    tag: 'MIDDLE EAST',
    accent: RED,
    headline: 'SAUDI OIL UNDER FIRE',
    body: 'A HOUTHI PROJECTILE HIT THE JAZAN REFINERY, KILLING ONE WORKER. THE GROUP ALSO CLAIMED A STRIKE ON RAS TANURA. BRENT JUMPED PAST $93.',
    icon: iconFlame,
  },
  {
    tag: 'MEDITERRANEAN',
    accent: TEAL,
    headline: 'TANKER SINKS OFF IBIZA',
    body: 'THE DIESEL TANKER MED EMRE KEPT OVER 30 MILES OFF IBIZA WITH UP TO 7,000 TONNES OF DIESEL ABOARD. ONE CREW MEMBER DIED; 16 WERE RESCUED. NO MAJOR SPILL.',
    icon: iconShip,
  },
  {
    tag: 'EGYPT',
    accent: RUST,
    headline: 'CAIRO HIGHWAY INFERNO',
    body: 'A FUEL TANKER OVERTURNED ON CAIRO\u2019S RING ROAD AND BURST INTO FLAMES, KILLING 31 PEOPLE AND BURNING 27 VEHICLES. PROSECUTORS DETAINED THE 21-YEAR-OLD DRIVER.',
    icon: iconFire,
  },
];

const CARDS_ROW_2: StoryCard[] = [
  {
    tag: 'INDONESIA',
    accent: [110, 74, 30],
    headline: 'MINE FLOOD KILLS 14',
    body: 'FLOODWATER SWAMPED AN ILLEGAL GOLD MINE, LEAVING 14 DEAD AND 12 MISSING. RESCUERS KEPT DIGGING AS FAMILIES WAITED AT THE PITHEAD.',
    icon: iconMountain,
  },
  {
    tag: 'UKRAINE',
    accent: NAVY_SOFT,
    headline: '$621.9M IN F-16 AID',
    body: 'WASHINGTON APPROVED A $621.9 MILLION F-16 PACKAGE FOR UKRAINE, PAID FOR BY EUROPEAN ALLIES, AS RUSSIA WARNED OF A NEW MASS STRIKE ON ENERGY SITES.',
    icon: iconJet,
  },
  {
    tag: 'ECONOMY',
    accent: [24, 110, 110],
    headline: 'SEOUL RAISES RATES',
    body: 'SOUTH KOREA\u2019S CENTRAL BANK LIFTED INTEREST RATES AND RAISED ITS GROWTH FORECAST, A RARE HIKE AS MOST CENTRAL BANKS HOLD STEADY.',
    icon: iconChart,
  },
];

function cardRows(cv: Canvas): void {
  const gap = 14;
  const cw = Math.floor((W - 2 * MARGIN - 2 * gap) / 3);
  const ch = 238;
  const y1 = 440;
  const y2 = 692;
  CARDS_ROW_1.forEach((card, i) => storyCard(cv, MARGIN + i * (cw + gap), y1, cw, ch, card));
  CARDS_ROW_2.forEach((card, i) => storyCard(cv, MARGIN + i * (cw + gap), y2, cw, ch, card));
}

function footer(cv: Canvas): void {
  const y = 944;
  cv.fillRect(MARGIN, y, W - 2 * MARGIN, 56, NAVY);
  drawText(cv, 'ALSO TODAY: KIM JONG UN VOWS TO EXPAND NORTH KOREA\u2019S NUCLEAR ARSENAL', MARGIN + 12, y + 9, 2, GOLD);
  drawText(cv, 'THANKSGIVING STORMS BATTER THE US  \u2022  GERARD DEPARDIEU TO STAND TRIAL', MARGIN + 12, y + 32, 2, WHITE);
}

// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------

function main(): void {
  const cv = new Canvas(W, H, PAPER);
  masthead(cv);
  hero(cv);
  cardRows(cv);
  footer(cv);
  const out = encodePng(cv.px, W, H);
  const here = dirname(fileURLToPath(import.meta.url));
  writeFileSync(join(here, 'entry.png'), out);
  console.log(`wrote entry.png (${out.length} bytes, ${W}x${H})`);
}

main();
