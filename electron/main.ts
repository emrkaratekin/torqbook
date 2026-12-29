import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { backupName } from '../src/core/backup';
import { today } from '../src/core/format';
import { emptyDatabase, isAction, RuleError } from '../src/core/rules';
import type { ActionInput, ActionName } from '../src/core/rules';
import { sampleDatabase } from '../src/core/sample';
import type { SampleInput } from '../src/storage';
import type { Reply } from '../src/storage/desktop';
import { dataFolder, Store } from './store';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PAGES = path.join(ROOT, 'dist');
const HOME = 'torqbook://app/';
let window: BrowserWindow | null = null;
let store: Store;

protocol.registerSchemesAsPrivileged([{ scheme: 'torqbook', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (window?.isMinimized()) window.restore();
  window?.focus();
});

async function saveFile(name: string, extension: string, content: string): Promise<boolean> {
  if (!window) return false;
  const defaultPath = path.join(app.getPath('documents'), name.replace(/[^\p{L}\p{N} ._-]/gu, ''));
  const r = await dialog.showSaveDialog(window, { defaultPath, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
  if (r.canceled) return false;
  fs.writeFileSync(r.filePath, content);
  return true;
}

const channels: Record<string, (...args: never[]) => unknown> = {
  load: () => ({ db: store.db, version: app.getVersion(), path: store.folder, warning: store.warning || undefined }),
  run: (name: string, input: unknown) => {
    if (!isAction(name)) throw new RuleError('notFound');
    return store.run(name, input as ActionInput<ActionName>);
  },
  loadSample: (input: SampleInput) => store.replace(sampleDatabase(input)),
  clear: () => store.replace(emptyDatabase()),
  savePhoto: (data: unknown) => store.savePhoto(data),
  exportBackup: () => saveFile(backupName(today()), 'json', store.exportBackup()),
  importBackup: async () => {
    if (!window) return null;
    const r = await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'Torqbook', extensions: ['json'] }] });
    return r.canceled ? null : store.importBackup(fs.readFileSync(r.filePaths[0], 'utf8'));
  },
  saveText: (name: string, text: string) => saveFile(name, 'csv', text),
  openFolder: async () => void (await shell.openPath(store.folder)),
};

ipcMain.handle('torqbook', async (event, channel: string, ...args: unknown[]): Promise<Reply> => {
  try {
    if (!event.senderFrame?.url.startsWith(HOME) || !Object.hasOwn(channels, channel)) throw new Error('Refused');
    return { ok: true, value: await channels[channel](...(args as never[])) };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, code: e.code, params: e.params };
    console.error(e);
    return { ok: false, code: 'storage' };
  }
});

function openWindow() {
  window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 920,
    minHeight: 620,
    show: false,
    title: 'Torqbook',
    backgroundColor: '#0c2a33',
    icon: path.join(ROOT, 'electron', 'icon.png'),
    webPreferences: { preload: path.join(ROOT, 'electron', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  window.once('ready-to-show', () => {
    window?.maximize();
    window?.show();
  });
  // Unsaved work: the page asks to stay, the owner decides.
  window.webContents.on('will-prevent-unload', (event) => {
    if (!window) return;
    const leave =
      dialog.showMessageBoxSync(window, {
        type: 'question',
        message: 'Close without saving?',
        buttons: ['Stay', 'Close'],
        defaultId: 0,
        cancelId: 0,
      }) === 1;
    if (leave) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://wa.me/')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(HOME)) event.preventDefault();
  });
  void window.loadURL(`${HOME}index.html`);
}

void app.whenReady().then(() => {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'fileMenu' },
      { role: 'editMenu' },
      { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { role: 'togglefullscreen' }] },
    ]),
  );
  try {
    const folder = process.env.TORQBOOK_DATA ?? dataFolder(app.getPath('documents'), path.join(app.getPath('userData'), 'location.json'));
    store = new Store(folder, app.getVersion());
  } catch (e) {
    dialog.showErrorBox(
      'Torqbook',
      e instanceof RuleError && e.code === 'newerVersion'
        ? 'These records come from a newer version of Torqbook. Install the latest version.'
        : `The data folder could not be opened.\n\n${String(e)}`,
    );
    app.quit();
    return;
  }
  protocol.handle('torqbook', (request) => {
    const { host, pathname } = new URL(request.url);
    let file: string | null = null;
    if (host === 'app') {
      const wanted = path.resolve(PAGES, `.${decodeURIComponent(pathname)}`);
      if (wanted.startsWith(PAGES + path.sep)) file = wanted;
    } else if (host === 'photo') file = store.photoFile(pathname.slice(1));
    if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  openWindow();
});
app.on('window-all-closed', () => app.quit());
