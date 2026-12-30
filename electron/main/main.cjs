const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { assertEnvelope, createStateFiles, writeAtomic } = require('./state-files.cjs');

const entry = path.join(__dirname, '../../dist/darts-tournament/browser/index.html');
const entryUrl = pathToFileURL(entry).href;

function handle(channel, action) {
  ipcMain.handle(channel, (event, ...args) => {
    const frame = event.senderFrame;
    const window = BrowserWindow.fromWebContents(event.sender);
    if (
      !window ||
      !frame ||
      frame !== event.sender.mainFrame ||
      frame.url.split('#')[0] !== entryUrl
    ) {
      throw new Error('Unexpected request origin');
    }
    return action(window, ...args);
  });
}

function createWindow(files) {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: '#f5f4f0',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  if (
    app.isPackaged &&
    (process.platform === 'win32' || (process.platform === 'linux' && process.env.APPIMAGE))
  ) {
    window.webContents.once('did-finish-load', () => {
      const { autoUpdater } = require('electron-updater');
      const check = require('./updates.cjs').createUpdateCheck(window, dialog, autoUpdater, files);
      void check();
    });
  }
  window.loadFile(entry);
}

let files;
function start() {
  files = createStateFiles(app.getPath('userData'));
  handle('darts:load', () => files.load());
  handle('darts:load-backup', () => files.loadBackup());
  handle('darts:save', (_window, contents, previous) => files.save(contents, previous));
  handle('darts:export', async (window, contents) => {
    assertEnvelope(contents);
    const selection = await dialog.showSaveDialog(window, {
      defaultPath: 'darts-tournament.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (selection.canceled || !selection.filePath) return false;
    await writeAtomic(selection.filePath, contents);
    return true;
  });
  handle('darts:fullscreen', (window) => window.setFullScreen(!window.isFullScreen()));
  createWindow(files);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(files);
  });
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) {
      if (app.isReady()) createWindow(files);
      return;
    }
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  void app.whenReady().then(start);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
} else {
  app.quit();
}
