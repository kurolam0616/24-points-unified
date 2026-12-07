// Font coverage gate — dependency-free (no fontTools, no Python) so CI can run it.
//
// Collects every character the source can draw, reads the cmap of the bundled
// fonts, and fails if any character is in neither. Without this, a missing glyph
// silently becomes a system fallback on one platform and tofu on another.
//
//   node scripts/font_check.mjs

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Characters produced at runtime (scores, card ranks, punctuation from tr()).
const RUNTIME =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' +
  " ,.:;!?()[]{}<>/\\|-+=*_#'\"%&@~^`×÷−＋－＝";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (['.ts', '.css', '.html'].includes(extname(p))) out.push(p);
  }
  return out;
}

function collectChars() {
  const chars = new Set([...RUNTIME]);
  const files = walk(join(root, 'src'));
  const html = join(root, 'index.html');
  files.push(html);
  for (const f of files) {
    let text;
    try {
      text = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    for (const ch of text) {
      if (ch >= ' ' && ch !== '\u007f' && ch !== ' ') chars.add(ch);
    }
  }
  chars.delete(' ');
  return chars;
}

/** Minimal TrueType/OpenType cmap reader: formats 4 and 12 (all we ship). */
function fontCharset(file) {
  const buf = readFileSync(file);
  const numTables = buf.readUInt16BE(4);
  let cmapOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = buf.toString('ascii', rec, rec + 4);
    if (tag === 'cmap') {
      cmapOffset = buf.readUInt32BE(rec + 8);
      break;
    }
  }
  if (cmapOffset < 0) throw new Error(`no cmap in ${file}`);

  const subtableCount = buf.readUInt16BE(cmapOffset + 2);
  const codes = new Set();
  for (let i = 0; i < subtableCount; i++) {
    const rec = cmapOffset + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const offset = cmapOffset + buf.readUInt32BE(rec + 4);
    // Unicode subtables only (0/3, 0/4, 3/1, 3/10)
    if (!((platform === 0) || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const format = buf.readUInt16BE(offset);
    if (format === 4) {
      const segX2 = buf.readUInt16BE(offset + 6);
      const ends = offset + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = buf.readUInt16BE(ends + s);
        const start = buf.readUInt16BE(starts + s);
        const delta = buf.readInt16BE(deltas + s);
        const rangeOffset = buf.readUInt16BE(ranges + s);
        if (start === 0xffff) continue;
        for (let c = start; c <= end && c <= 0xfffe; c++) {
          if (rangeOffset === 0) {
            const glyph = (c + delta) & 0xffff;
            if (glyph !== 0) codes.add(c);
          } else {
            const gi = ranges + s + rangeOffset + (c - start) * 2;
            if (gi + 1 < buf.length) {
              const glyph = buf.readUInt16BE(gi);
              if (glyph !== 0) codes.add(c);
            }
          }
        }
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(offset + 12);
      for (let g = 0; g < groups; g++) {
        const rec2 = offset + 16 + g * 12;
        const start = buf.readUInt32BE(rec2);
        const end = buf.readUInt32BE(rec2 + 4);
        for (let c = start; c <= end; c++) codes.add(c);
      }
    }
  }
  return codes;
}

const needed = collectChars();
const fontDir = join(root, 'src', 'assets', 'fonts');
const fonts = ['NotoTC-Regular.otf', 'NotoTC-Bold.otf', 'NotoSym-Regular.ttf', 'NotoSym-Bold.ttf'];

const coverage = new Map();
for (const f of fonts) coverage.set(f, fontCharset(join(fontDir, f)));

const union = new Set();
for (const set of coverage.values()) for (const c of set) union.add(c);

const missing = [...needed].filter((ch) => !union.has(ch.codePointAt(0)));

console.log(`characters the source can draw : ${needed.size}`);
for (const [f, set] of coverage) console.log(`  ${f.padEnd(22)} ${set.size} code points`);
console.log(`union coverage                : ${[...needed].filter((c) => union.has(c.codePointAt(0))).length}/${needed.size}`);

if (missing.length) {
  const pretty = missing
    .map((c) => `${JSON.stringify(c)}(U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`)
    .join(' ');
  console.error(`\nMISSING GLYPHS — these would fall back to an OS font or render as tofu:\n  ${pretty}`);
  console.error('\nRun: python3 scripts/font_build.py   (needs python3-fonttools)');
  process.exit(1);
}

console.log('FONT COVERAGE OK — every drawable character is in a bundled font');
