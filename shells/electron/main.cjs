// Desktop shell (Electron). Loads the same dist/ the web build serves — no game
// logic lives here, only a window, a fullscreen key, and a guarantee that the
// app makes no network calls.

const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const shotArg = process.argv.find((a) => a.startsWith('--shot='));

// The offline promise, enforced rather than advertised: every http(s) request
// is cancelled. file:// and data: (the inlined fonts/audio) still load.
function makeOffline(ses) {
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) => {
    callback({ cancel: true });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 480,
    minHeight: 480,
    backgroundColor: '#12121f',
    autoHideMenuBar: true,
    title: '24 點 全牌挑戰',
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: !shotArg,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  makeOffline(session.defaultSession);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  win.loadFile(path.join(__dirname, 'dist', 'index.html'));

  if (shotArg) {
    // Used by the release check: render offscreen-ish, save a PNG, exit.
    win.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 1200));
      const image = await win.webContents.capturePage();
      fs.writeFileSync(shotArg.split('=')[1], image.toPNG());
      app.quit();
    });
  }

  return win;
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
