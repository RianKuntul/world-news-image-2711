// news-image-20261127 — draw.ts (v2)
// Draws Friday 27 November 2026 world news as one 1024x1024 PNG.
// Pure Node standard library: a tiny software rasteriser (rects, circles,
// triangles, a 5x7 bitmap font) plus a hand-rolled PNG encoder (zlib + CRC32).
// No network, no dependencies, deterministic output.
//
// v2 is a different composition from v1: a navy masthead with a gold kicker
// (v1 was a red masthead), a red deck line under the hero headline, coloured
// tag chips on the grid cards, and a divider in the "ALSO TODAY" strip —
// the same seven stories, laid out with a clearer hierarchy.
//
// Stories (all reported on Friday 27 November 2026):
//   Hero: New Zealand's ruling coalition falls one seat short of a majority
//         in the final election count (65 of 130 seats).
//   Grid: Mount Mayon erupts in the Philippines; Houthis claim a strike on
//         Saudi Arabia's Ras Tanura oil hub; a Russian military plane crashes
//         in Siberia killing 19; a mine flood in Indonesia kills 13.
//   Strip: a diesel tanker capsizes off Ibiza; the US approved nearly
//         900,000 AI chips for China, a House panel discloses.
//
// Run: node draw.ts        (writes entry.png beside this file)
//      node --experimental-strip-types draw.ts   (older Node 22)

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// 5x7 bitmap font: each glyph is 7 rows, 5 bits wide (bit 4 = leftmost pixel).
// ---------------------------------------------------------------------------
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "*": [0, 0x04, 0x15, 0x0e, 0x15, 0x04, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
};

// ---------------------------------------------------------------------------
// Canvas: RGB pixel buffer with simple drawing primitives.
// ---------------------------------------------------------------------------
type RGB = [number, number, number];

const PAPER: RGB = [246, 241, 231];
const INK: RGB = [20, 33, 61];
const RED: RGB = [178, 34, 34];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [70, 70, 70];
const GOLD: RGB = [201, 162, 39];
const LIGHTGREY: RGB = [180, 180, 175];
const ORANGE: RGB = [255, 140, 0];
const YELLOW: RGB = [255, 220, 0];

const px = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPixel(xx, yy, c);
    }
  }
}

// Filled triangle (scanline).
function fillTriangle(
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB,
): void {
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [x0, y0, x1, y1],
      [x1, y1, x2, y2],
      [x2, y2, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(Math.round(ax + ((y - ay) / (by - ay)) * (bx - ax)));
      }
    }
    if (xs.length >= 2) {
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      for (let x = lo; x <= hi; x++) setPixel(x, y, c);
    }
  }
}

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale; // 5px glyph + 1px gap, per char
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  const up = s.toUpperCase();
  for (let ci = 0; ci < up.length; ci++) {
    const glyph = FONT[up[ci]] ?? FONT["?"];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row] & (1 << (4 - col))) {
          fillRect(x + ci * 6 * scale + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
  }
}

function centreText(y: number, s: string, scale: number, c: RGB): void {
  drawText(Math.round((W - textWidth(s, scale)) / 2), y, s, scale, c);
}

/** Word-wrap a string to lines that fit maxWidth at the given scale. */
function wrap(s: string, scale: number, maxWidth: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (textWidth(test, scale) <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Draw wrapped text, returning the y just below the last line. */
function drawWrapped(x: number, y: number, s: string, scale: number, maxWidth: number, c: RGB, maxLines = 99): number {
  const lines = wrap(s, scale, maxWidth).slice(0, maxLines);
  let yy = y;
  for (const line of lines) {
    drawText(x, yy, line, scale, c);
    yy += 7 * scale + 4;
  }
  return yy;
}

// ---------------------------------------------------------------------------
// PNG encoder: 8-bit RGB, filter 0, zlib deflate, CRC32.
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
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// v2 layout: navy masthead with gold kicker, hero story with a 130-dot
// parliament chart and a red deck line, 2x2 grid with tag chips,
// "ALSO TODAY" strip with a divider between the two briefs.
// Seven stories in total, all reported on Friday 27 November 2026.
// ---------------------------------------------------------------------------
interface GridStory {
  tag: string;
  colour: RGB;
  headline: string;
  body: string;
}

const GRID: GridStory[] = [
  {
    tag: "PHILIPPINES",
    colour: [178, 34, 34],
    headline: "MAYON ERUPTS, ASH 3,000 METRES HIGH",
    body: "Ash cloud rises 3,000 metres; a bigger blast is feared.",
  },
  {
    tag: "SAUDI ARABIA",
    colour: [120, 72, 20],
    headline: "HOUTHIS CLAIM STRIKE ON RAS TANURA",
    body: "Rebels claim a hit on the kingdom's biggest oil hub; crude tops $95.",
  },
  {
    tag: "SIBERIA",
    colour: [0, 91, 150],
    headline: "MILITARY PLANE CRASH KILLS 19",
    body: "A transport plane comes down in western Siberia; all 19 aboard die.",
  },
  {
    tag: "INDONESIA",
    colour: [43, 63, 120],
    headline: "MINE FLOOD KILLS 13, 13 STILL TRAPPED",
    body: "Flood water swamps a mine; rescuers hunt for 13 workers underground.",
  },
];

/** Small pictogram for a grid story, drawn inside its coloured box. */
function drawIcon(kind: string, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (kind === "PHILIPPINES") {
    // Volcano: mountain triangle, ash plume, lava at the crater.
    fillTriangle(cx, y + 34, cx - 46, y + 108, cx + 46, y + 108, [90, 60, 50]);
    fillTriangle(cx, y + 34, cx - 12, y + 62, cx + 12, y + 62, ORANGE);
    fillCircle(cx - 14, y + 22, 11, [200, 200, 200]);
    fillCircle(cx + 6, y + 12, 13, [220, 220, 220]);
    fillCircle(cx + 22, y + 26, 9, [200, 200, 200]);
  } else if (kind === "SAUDI ARABIA") {
    // Oil derrick: triangle frame + flame.
    fillTriangle(cx, y + 18, cx - 26, y + 84, cx + 26, y + 84, WHITE);
    fillRect(cx - 5, y + 28, 10, 56, [120, 72, 20]);
    fillRect(cx - 32, y + 84, 64, 6, WHITE);
    fillCircle(cx, y + 12, 9, ORANGE);
  } else if (kind === "SIBERIA") {
    // Jet silhouette + burst.
    fillTriangle(x + 10, cy - 7, x + w - 10, cy - 7, x + 10, cy + 7, WHITE);
    fillTriangle(x + 40, cy - 28, x + 60, cy - 7, x + 40, cy - 7, WHITE);
    fillTriangle(x + 40, cy + 28, x + 60, cy + 7, x + 40, cy + 7, WHITE);
    fillCircle(x + w - 14, cy - 26, 8, RED);
    fillCircle(x + w - 6, cy - 14, 5, YELLOW);
  } else {
    // Mine shaft: dark tunnel arch, blue flood water at the bottom.
    fillRect(cx - 34, y + 34, 68, 74, [30, 30, 30]);
    fillCircle(cx, y + 34, 34, [30, 30, 30]);
    fillRect(x + 8, y + 92, w - 16, 6, [0, 120, 200]);
    fillRect(x + 8, y + 102, w - 16, 6, [0, 160, 230]);
    fillCircle(cx, y + 22, 7, YELLOW);
  }
}

function draw(): void {
  fillRect(0, 0, W, H, PAPER);

  // Navy masthead with a gold kicker.
  fillRect(0, 0, W, 150, INK);
  centreText(24, "THE DAY IN ONE PICTURE", 3, GOLD);
  centreText(72, "FRIDAY 27 NOVEMBER 2026", 4, WHITE);
  fillRect(32, 134, W - 64, 3, WHITE);

  // Hero story: New Zealand's final election count.
  const hx = 32;
  const hy = 166;
  const hw = W - 64;
  const hh = 296;
  fillRect(hx, hy, hw, hh, WHITE);
  fillRect(hx, hy, 8, hh, INK);
  drawText(hx + 28, hy + 20, "TOP STORY - NEW ZEALAND", 2, RED);
  drawWrapped(hx + 28, hy + 52, "COALITION ONE SEAT SHORT OF A MAJORITY", 4, 600, INK, 2);
  drawText(hx + 28, hy + 128, "LUXON NEEDS THE OPPORTUNITY PARTY TO STAY IN POWER", 2, RED);
  drawWrapped(
    hx + 28, hy + 162,
    "Final results give Luxon's centre-right coalition 65 of 130 seats. To stay in power he must win the support of the centrist Opportunity Party, which won seven.",
    2, 600, GREY, 4,
  );
  // 130 dots: one for each seat in New Zealand's parliament, coloured by bloc.
  const dx = hx + 660;
  const dy = hy + 20;
  drawText(dx, dy, "130 SEATS IN PARLIAMENT", 2, INK);
  const cols = 13;
  const rows = 10;
  const spacing = 20;
  const dotX0 = dx + 4;
  const dotY0 = dy + 40;
  for (let i = 0; i < 130; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const colour: RGB =
      i < 65 ? INK : i < 101 ? RED : i < 108 ? GOLD : LIGHTGREY;
    fillCircle(dotX0 + col * spacing, dotY0 + row * spacing, 7, colour);
  }
  drawText(dx, dy + 236, "NAVY COALITION 65 - RED LABOUR 36", 1, INK);
  drawText(dx, dy + 248, "GOLD OPPORTUNITY 7 - GREY OTHERS 22", 1, INK);

  // 2x2 grid of stories.
  const gx = 32;
  const gy = 478;
  const cw = 472;
  const ch = 172;
  const gap = 16;
  for (let i = 0; i < GRID.length; i++) {
    const s = GRID[i];
    const x = gx + (i % 2) * (cw + gap);
    const y = gy + Math.floor(i / 2) * (ch + gap);
    fillRect(x, y, cw, ch, WHITE);
    fillRect(x, y, cw, 6, s.colour);
    fillRect(x + 12, y + 20, 110, 132, s.colour);
    drawIcon(s.tag, x + 12, y + 20, 110, 132);
    const tx = x + 136;
    fillRect(tx - 6, y + 14, textWidth(s.tag, 2) + 12, 22, s.colour);
    drawText(tx, y + 18, s.tag, 2, WHITE);
    drawWrapped(tx, y + 46, s.headline, 2, cw - 150, INK, 3);
    drawWrapped(tx, y + 112, s.body, 2, cw - 150, GREY, 3);
  }

  // "ALSO TODAY" strip: two more briefs from the day.
  const sx = 32;
  const sy = 854;
  fillRect(sx, sy, W - 64, 108, INK);
  drawText(sx + 20, sy + 14, "ALSO TODAY", 2, YELLOW);
  fillRect(sx + 492, sy + 40, 2, 56, [90, 110, 160]);
  drawWrapped(
    sx + 20, sy + 42,
    "DIESEL TANKER CAPSIZES OFF IBIZA, ONE CREW MEMBER DEAD",
    2, 440, WHITE, 3,
  );
  drawWrapped(
    sx + 520, sy + 42,
    "US APPROVED NEARLY 900,000 AI CHIPS FOR CHINA, HOUSE PANEL SAYS",
    2, 440, WHITE, 3,
  );

  // Footer.
  fillRect(32, 980, W - 64, 3, INK);
  centreText(992, "REPORTED 27 NOV 2026 - DRAWN BY CODE, NO PHOTOGRAPHS", 1, [90, 90, 90]);
}

draw();

writeFileSync(new URL("./entry.png", import.meta.url), encodePng());
