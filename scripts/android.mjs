// Android shell: copy dist/ into a Capacitor project and (optionally) build a
// debug APK. The APK is entirely offline — the web assets are unpacked into the
// app bundle and loaded from https://localhost inside the WebView.
//
//   npm run android:add      (once)  scaffold android/
//   npm run android:sync             copy the latest dist/
//   npm run android:apk              build app-debug.apk (needs JDK 17 + SDK)
//
// No Android SDK on this machine means only the first two run locally; the APK
// build is done by .github/workflows/release.yml.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const step = process.argv[2] ?? 'sync';
const cap = (args) => execFileSync('npx', ['cap', ...args], { cwd: root, stdio: 'inherit' });

if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('dist/ is missing — run npm run build first');
  process.exit(1);
}

switch (step) {
  case 'add':
    cap(['add', 'android']);
    break;
  case 'sync':
    cap(['sync', 'android']);
    break;
  case 'apk': {
    cap(['sync', 'android']);
    execFileSync('./gradlew', ['assembleDebug'], {
      cwd: join(root, 'android'),
      stdio: 'inherit',
    });
    console.log('APK: android/app/build/outputs/apk/debug/app-debug.apk');
    break;
  }
  default:
    console.error('usage: node scripts/android.mjs [add|sync|apk]');
    process.exit(1);
}
