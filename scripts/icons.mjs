// Icons — all of them derived from the one artwork that is actually in use:
// assets/branding/icon-1024.png (the pixel "24" + fanned cards logo from the
// shipped Android app).
//
//   npm run icons
//
// Targets: PWA (192/512 + apple-touch), Electron/desktop (PNG + ICO),
// Android legacy mipmaps, Android round icons, and the adaptive-icon foreground
// at 108 dp with padding so the launcher mask never eats the red frame.

import { execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets', 'branding', 'icon-1024.png');
const RES = join(root, 'android', 'app', 'src', 'main', 'res');

if (!existsSync(SRC)) {
  console.error(`missing logo: ${SRC}`);
  process.exit(1);
}

/** The logo's own field colour, sampled from the artwork (Android adaptive bg). */
const LOGO_NAVY = '#052651';

const run = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });

/** Plain square resize. */
function png(size, out) {
  mkdirSync(dirname(out), { recursive: true });
  run(['-i', SRC, '-vf', `scale=${size}:${size}:flags=lanczos`, '-frames:v', '1', out]);
  console.log(`  ${size.toString().padStart(4)}px  ${out.replace(root + '/', '')}`);
}

/** Square resize with `content` fraction of the canvas, centred on transparent. */
function adaptive(size, out, content = 0.76) {
  mkdirSync(dirname(out), { recursive: true });
  const inner = Math.round(size * content);
  // NOTE: input 0 is the transparent canvas (lavfi), input 1 is the artwork.
  // Using [0:v] here (the canvas) rendered the whole foreground black — the
  // launcher then showed a black square, which is exactly what shipped once.
  const filter = [
    `[1:v]scale=${inner}:${inner}:flags=lanczos[ic]`,
    `color=c=black@0.0:s=${size}x${size}:d=1[bg]`,
    `[bg][ic]overlay=(W-w)/2:(H-h)/2:format=auto`,
  ].join(';');
  run(['-f', 'lavfi', '-i', `color=c=black@0.0:s=${size}x${size}:d=1`, '-i', SRC,
    '-filter_complex', filter, '-frames:v', '1', '-pix_fmt', 'rgba', out]);
  console.log(`  ${size.toString().padStart(4)}px  ${out.replace(root + '/', '')} (adaptive fg)`);
}

console.log('PWA / web');
png(512, join(root, 'public', 'icon-512.png'));
png(192, join(root, 'public', 'icon-192.png'));
png(180, join(root, 'public', 'apple-touch-icon.png'));

console.log('desktop');
png(1024, join(root, 'build', 'icon.png'));
png(256, join(root, 'build', 'icon-256.png'));

// Windows wants a real .ico. A PNG-in-ICO entry is all Vista+ needs.
const png256 = readFileSync(join(root, 'build', 'icon-256.png'));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0);
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png256.length, 8);
entry.writeUInt32LE(22, 12);
writeFileSync(join(root, 'build', 'icon.ico'), Buffer.concat([header, entry, png256]));
console.log('  icon.ico');

if (existsSync(RES)) {
  console.log('android');
  const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const fg = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
  for (const [density, size] of Object.entries(legacy)) {
    const dir = join(RES, `mipmap-${density}`);
    png(size, join(dir, 'ic_launcher.png'));
    copyFileSync(join(dir, 'ic_launcher.png'), join(dir, 'ic_launcher_round.png'));
  }
  for (const [density, size] of Object.entries(fg)) {
    adaptive(size, join(RES, `mipmap-${density}`, 'ic_launcher_foreground.png'));
  }
  const bgXml = join(RES, 'values', 'ic_launcher_background.xml');
  if (existsSync(bgXml)) {
    const xml = readFileSync(bgXml, 'utf8');
    writeFileSync(bgXml, xml.replace(/<color name="ic_launcher_background">#[0-9A-Fa-f]{6,8}<\/color>/, `<color name="ic_launcher_background">${LOGO_NAVY}</color>`));
    console.log(`  adaptive background ${LOGO_NAVY}`);
  }
} else {
  console.log('android/ not present — skipped (run npm run android:add first)');
}

console.log('\nicons regenerated from assets/branding/icon-1024.png');
