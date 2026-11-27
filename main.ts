// main.ts — entrypoint for the news-image-20261127 competition (Node 22,
// standard library only). The image is drawn by draw.ts and held in this
// repository as entry.png; this program copies it to the output directory
// the grader provides. It reads nothing else and writes the same bytes on
// every run.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
copyFileSync(new URL('./entry.png', import.meta.url), join(outDir, 'entry.png'));
