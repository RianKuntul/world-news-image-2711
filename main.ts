// news-image-20261127 — main.ts (v2)
// Entry program: copies the entry image beside this file to the output
// directory, then checks the copy is whole and inside the 1 MiB gate.
// Node 22, standard library only.
//
// v2 adds the size guard and a confirmation line: v1 copied silently, so a
// bad or oversized file would only surface at the gate.
//
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Writes $MAKEFUN_OUTPUT_DIR/entry.png (default /output/entry.png).

import { copyFileSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const out = join(outDir, "entry.png");
mkdirSync(outDir, { recursive: true });
copyFileSync(new URL("./entry.png", import.meta.url), out);
const size = statSync(out).size;
if (size > 1048576) {
  throw new Error(`entry.png is ${size} bytes, over the 1 MiB limit`);
}
console.log(`wrote ${out} (${size} bytes)`);
