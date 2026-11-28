const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { loadMarketData } = require('../lib/fred.cjs');
const { SERIES } = require('../lib/catalog.cjs');

app.setName('美債股市研究室');
let mainWindow, loading;
const uiFile = path.join(__dirname, '../ui/index.html');
const trustedUrl = pathToFileURL(uiFile).href;

function validateSender(event) {
  if (event.sender !== mainWindow?.webContents || event.senderFrame?.url !== trustedUrl) throw new Error('無效的應用程式請求');
}

ipcMain.handle('market:load', async (event, options) => {
  validateSender(event);
  if (!loading) {
    const cacheDir = path.join(app.getPath('userData'), 'fred-cache');
    loading = loadMarketData(cacheDir, {
      force: options?.force === true,
      fetcher: (url, options) => net.fetch(url, options),
      progress: value => { if (!mainWindow?.isDestroyed()) mainWindow.webContents.send('market:progress', value); }
    }).finally(() => { loading = null; });
  }
  return loading;
});

ipcMain.handle('file:export', async (event, options) => {
  validateSender(event);
  if (typeof options?.content !== 'string' || options.content.length > 12000000) throw new Error('匯出資料無效');
  const filename = typeof options.filename === 'string' ? path.basename(options.filename) : 'research.csv';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '匯出研究資料', defaultPath: path.join(app.getPath('downloads'), filename),
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, options.content, 'utf8');
  return { canceled: false, filename: path.basename(result.filePath) };
});

ipcMain.handle('source:open', async (event, id) => {
  validateSender(event);
  if (!SERIES.some(s => s.id === id)) throw new Error('無效的資料來源');
  await shell.openExternal(`https://fred.stlouisfed.org/series/${id}`);
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480, height: 980, minWidth: 1060, minHeight: 760,
    title: '美債股市研究室', backgroundColor: '#0d111b',
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 19 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, webSecurity: true
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => { if (url !== trustedUrl) event.preventDefault(); });
  mainWindow.loadFile(uiFile);
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '美債股市研究室', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: '編輯', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '顯示', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { label: '視窗', submenu: [{ role: 'minimize' }, { role: 'close' }] }
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
