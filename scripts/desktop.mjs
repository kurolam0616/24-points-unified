// Desktop packaging. One staging folder, two targets:
//
//   npm run desktop:linux  -> out/24points-linux-x64/  (+ .tar.gz)
//   npm run desktop:win    -> out/24points-win32-x64/  (+ .zip, runs on Windows)
//
// No wine and no cross-compiler are needed: @electron/packager downloads the
// target platform's Electron runtime and repacks this folder around it. The
// game itself is the very same dist/ the browser build produces.

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] ?? 'linux';
const platform = target === 'win' ? 'win32' : 'linux';
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const stage = join(root, 'build', 'desktop-stage');

if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('dist/ is missing — run npm run build first');
  process.exit(1);
}

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, 'dist'), join(stage, 'dist'), { recursive: true });
mkdirSync(join(stage, 'build'), { recursive: true });
cpSync(join(root, 'build', 'icon.png'), join(stage, 'build', 'icon.png'));
cpSync(join(root, 'shells', 'electron', 'main.cjs'), join(stage, 'main.cjs'));

writeFileSync(
  join(stage, 'package.json'),
  JSON.stringify(
    {
      name: '24points',
      productName: '24 Points',
      version: pkg.version,
      description: pkg.description,
      main: 'main.cjs',
      license: 'MIT',
    },
    null,
    2,
  ),
);

const out = join(root, 'out');
rmSync(join(out, `24points-${platform}-x64`), { recursive: true, force: true });

const paths = await packager({
  dir: stage,
  out,
  name: '24points',
  platform,
  arch: 'x64',
  overwrite: true,
  prune: true,
  asar: true,
  appVersion: pkg.version,
  icon: join(root, 'build', 'icon.png'),
  ignore: [/^\/(build|out|node_modules)\//],
  win32metadata: { ProductName: '24 Points', CompanyName: 'Kuro', FileDescription: '24 點 全牌挑戰' },
});

console.log('packaged:', paths.join(', '));

const dirName = `24points-${platform}-x64`;
const built = join(out, dirName);

if (platform === 'linux') {
  execFileSync('tar', ['-czf', join(out, `${dirName}.tar.gz`), '-C', out, dirName], { stdio: 'inherit' });
  console.log(`archive: out/${dirName}.tar.gz`);
  console.log(`run:     ${join(built, '24points')}`);
} else {
  // python3 ships a zip writer; no extra dependency needed for a Windows archive.
  execFileSync('python3', ['-m', 'zipfile', '-c', join(out, `${dirName}.zip`), built], { stdio: 'inherit' });
  console.log(`archive: out/${dirName}.zip`);
  console.log(`run:     ${join(built, '24points.exe')}`);
}
