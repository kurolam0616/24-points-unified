import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two builds off one source tree:
//   npm run build         -> dist/         (web + PWA + Capacitor + Electron/Tauri eat this)
//   npm run build:single  -> dist-single/  (one index.html, opens from file:// by double-click)
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    build: {
      outDir: single ? 'dist-single' : 'dist',
      emptyOutDir: true,
      target: 'es2020',
      cssCodeSplit: !single,
      // single: every asset becomes a data: URL so the page needs no network and no fetch()
      assetsInlineLimit: single ? 100_000_000 : 4096,
      sourcemap: false,
    },
    plugins: single ? [viteSingleFile({ removeViteModuleLoader: true })] : [],
    server: { port: 5173 },
  };
});
