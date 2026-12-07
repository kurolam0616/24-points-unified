// Icons — rendered with ffmpeg (drawtext + the game's own font), so the PWA,
// the Android shell and the desktop window all share one source of truth.
//
//   npm run icons        -> public/icon-192.png, public/icon-512.png, build/icon.png

import { execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const font = join(root, 'src/assets/fonts/NotoTC-Bold.ttf');

if (!existsSync(font)) {
  console.error(`missing font: ${font}`);
  process.exit(1);
}

mkdirSync(join(root, 'public'), { recursive: true });
mkdirSync(join(root, 'build'), { recursive: true });

const sizes = [
  [512, 'public/icon-512.png'],
  [192, 'public/icon-192.png'],
  [512, 'build/icon.png'],
  [256, 'build/icon-256.png'],
];

for (const [size, out] of sizes) {
  const big = Math.round(size * 0.5);
  const small = Math.round(size * 0.085);
  const filter = [
    `drawbox=x=0:y=0:w=${size}:h=${size}:color=0x1a1a2e@1:t=fill`,
    `drawbox=x=${Math.round(size * 0.06)}:y=${Math.round(size * 0.06)}:w=${Math.round(size * 0.88)}:h=${Math.round(size * 0.88)}:color=0xffd54f@1:t=${Math.round(size * 0.018)}`,
    `drawtext=fontfile=${font}:text='24':fontcolor=0xffd54f:fontsize=${big}:x=(w-text_w)/2:y=(h-text_h)/2-${Math.round(size * 0.05)}`,
    `drawtext=fontfile=${font}:text='點':fontcolor=0x81c784:fontsize=${small * 3}:x=(w-text_w)/2:y=h-${Math.round(size * 0.3)}`,
  ].join(',');

  execFileSync(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x1a1a2e:s=${size}x${size}:d=1`, '-vf', filter, '-frames:v', '1', join(root, out)],
    { stdio: 'inherit' },
  );
  console.log(`icon ${size} -> ${out}`);
}

// Electron wants a 512 PNG named icon.png in build/; Capacitor uses the same art.
copyFileSync(join(root, 'public/icon-192.png'), join(root, 'public/apple-touch-icon.png'));

// Windows wants a real .ico. A PNG-in-ICO entry is all Vista+ needs, so this is
// written by hand instead of pulling in an image library.
const png256 = readFileSync(join(root, 'build/icon-256.png'));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // 0 = 256 px
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png256.length, 8);
entry.writeUInt32LE(22, 12); // offset: 6 + 16
writeFileSync(join(root, 'build/icon.ico'), Buffer.concat([header, entry, png256]));
console.log('icon.ico written');
