import {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  powerSaveBlocker,
  protocol,
  shell,
} from 'electron';
import { existsSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { getConfig, getConfigPath, getDataDir, sanitizeConfig, saveConfig, stopWatching, watchConfigFile } from './config';
import { getTimeState, onTimeState, syncTime } from './ntp';
import { exportPpt } from './ppt';
import type { AppConfig, AppInfo, FilePickResult } from '@shared/types';

app.setName('ExamClock');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.chenyanglt.examclock');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'ecfile',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

const capturePath = process.env.EXAMCLOCK_CAPTURE ?? '';
const captureTab = process.env.EXAMCLOCK_CAPTURE_TAB ?? '';

let mainWindow: BrowserWindow | null = null;
let syncTimer: ReturnType<typeof setInterval> | null = null;
let restoreFullscreen = false;
let blockerId = 0;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function iconPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'icon.ico') : join(__dirname, '../../build/icon.ico');
}

function send(channel: string, payload: unknown): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send(channel, payload);
}

function broadcastTime(): void {
  send('time:state', getTimeState());
}

async function runSync(): Promise<void> {
  try {
    await syncTime(getConfig().time);
  } catch {
    // state already carries the error
  }
}

function scheduleSync(): void {
  if (syncTimer) clearInterval(syncTimer);
  const minutes = Math.max(5, getConfig().time.syncIntervalMin);
  syncTimer = setInterval(() => {
    void runSync();
  }, minutes * 60000);
}

function minimizeWindow(): void {
  const win = mainWindow;
  if (!win) return;
  if (win.isFullScreen()) {
    restoreFullscreen = true;
    win.setFullScreen(false);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
    }, 80);
    return;
  }
  win.minimize();
}

async function requestQuit(): Promise<void> {
  const win = mainWindow;
  const confirm = getConfig().window.confirmExit;
  if (confirm) {
    const options = {
      type: 'question' as const,
      title: '退出考试时钟',
      message: '确定要退出考试时钟吗？',
      detail: '退出后不再显示倒计时，考试的进行不受影响。',
      buttons: ['取消', '退出'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    };
    const result = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
    if (result.response !== 1) return;
  }
  app.quit();
}

function showAppMenu(): void {
  const win = mainWindow;
  if (!win) return;
  const menu = Menu.buildFromTemplate([
    { label: '设置', click: () => win.webContents.send('ui:command', 'settings') },
    { label: '重新校时', click: () => void runSync() },
    { type: 'separator' },
    { label: '最小化', click: () => minimizeWindow() },
    { label: '退出考试时钟', click: () => void requestQuit() },
  ]);
  menu.popup({ window: win });
}

function mimeFor(path: string): string {
  const ext = extname(path).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.bmp') return 'image/bmp';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.m4a') return 'audio/mp4';
  return 'application/octet-stream';
}

async function createWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    frame: false,
    fullscreen: capturePath ? false : true,
    backgroundColor: '#000000',
    title: '考试时钟',
    icon: iconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      devTools: !app.isPackaged,
      backgroundThrottling: false,
    },
  });

  mainWindow = win;
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F2') {
      event.preventDefault();
      win.webContents.send('ui:command', 'settings');
    }
  });
  win.once('ready-to-show', () => {
    if (capturePath) return;
    win.show();
    win.focus();
  });
  win.on('restore', () => {
    if (restoreFullscreen) {
      restoreFullscreen = false;
      win.setFullScreen(true);
    }
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    await win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await win.loadFile(join(__dirname, '../renderer/index.html'));
  }

  if (capturePath) {
    win.setContentSize(1600, 900);
    win.showInactive();
    await new Promise((resolve) => setTimeout(resolve, 1800));
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline && getTimeState().syncing) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    await new Promise((resolve) => setTimeout(resolve, 900));
    console.log('capture time state', JSON.stringify(getTimeState()));
    if (captureTab && captureTab !== 'flash') {
      await win.webContents.executeJavaScript(
        "document.querySelector('.author-gear')?.click(); true",
      );
      await new Promise((resolve) => setTimeout(resolve, 1400));
      const tabLabel =
        captureTab === 'display'
          ? '外观'
          : captureTab === 'about'
            ? '关于'
            : captureTab === 'reminder'
              ? '提醒'
              : '';
      if (tabLabel) {
        await win.webContents.executeJavaScript(
          `Array.from(document.querySelectorAll('.settings-tab')).find((el) => el.textContent.trim() === '${tabLabel}')?.click(); true`,
        );
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    if (captureTab === 'flash') {
      await win.webContents.executeJavaScript(
        "document.querySelector('.app')?.classList.add('is-flashing'); document.querySelector('.clock-shell')?.classList.add('is-flashing'); document.querySelector('.exam.is-ongoing')?.classList.add('is-flashing'); true",
      );
      await new Promise((resolve) => setTimeout(resolve, 550));
    }
    const image = await win.webContents.capturePage();
    writeFileSync(capturePath, image.toPNG());
    app.quit();
  }
}

function registerIpc(): void {
  ipcMain.handle('config:get', () => getConfig());
  ipcMain.handle('config:save', (_event, input: unknown) => {
    const saved = saveConfig(input);
    scheduleSync();
    return saved;
  });

  ipcMain.handle('config:export', async () => {
    const win = mainWindow;
    const options = {
      title: '导出配置',
      defaultPath: join(app.getPath('documents'), 'examclock-config.json'),
      filters: [{ name: 'JSON 配置', extensions: ['json'] }],
    };
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return null;
    writeFileSync(result.filePath, JSON.stringify(getConfig(), null, 2) + '\n', 'utf-8');
    return result.filePath;
  });

  ipcMain.handle('config:import', async (): Promise<AppConfig | null> => {
    const win = mainWindow;
    const options = {
      title: '导入配置',
      properties: ['openFile' as const],
      filters: [{ name: 'JSON 配置', extensions: ['json'] }],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    const text = await readFile(result.filePaths[0], 'utf-8');
    return sanitizeConfig(JSON.parse(text));
  });

  ipcMain.handle('time:get', () => getTimeState());
  ipcMain.handle('time:sync', async () => {
    const state = await syncTime(getConfig().time);
    broadcastTime();
    return state;
  });

  ipcMain.handle('app:info', (): AppInfo => ({
    version: app.getVersion(),
    configPath: getConfigPath(),
    dataDir: getDataDir(),
    platform: process.platform,
  }));

  ipcMain.handle('dialog:pick', async (_event, kind: 'image' | 'ppt' | 'sound'): Promise<FilePickResult | null> => {
    const filters =
      kind === 'image'
        ? [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }]
        : kind === 'ppt'
          ? [{ name: '演示文稿', extensions: ['pptx', 'ppt', 'ppsx', 'pptm'] }]
          : [{ name: '音频', extensions: ['wav', 'mp3', 'ogg', 'm4a'] }];
    const win = mainWindow;
    const options = {
      title: kind === 'image' ? '选择背景图片' : kind === 'ppt' ? '选择 PPT 文件' : '选择提示音',
      properties: ['openFile' as const],
      filters,
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return { path: result.filePaths[0] };
  });

  ipcMain.handle('ppt:export', async (_event, pptPath: string) => {
    return exportPpt(pptPath, (progress) => send('ppt:progress', progress));
  });

  ipcMain.on('app:minimize', () => minimizeWindow());
  ipcMain.on('app:menu', () => showAppMenu());

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('app:open-config-folder', async () => {
    const path = getConfigPath();
    if (existsSync(path)) {
      shell.showItemInFolder(path);
    } else {
      await shell.openPath(getDataDir());
    }
  });
}

app.whenReady().then(async () => {
  protocol.handle('ecfile', async (request) => {
    try {
      const url = new URL(request.url);
      const path = url.searchParams.get('p');
      if (!path) return new Response('not found', { status: 404 });
      const data = await readFile(path);
      return new Response(new Uint8Array(data), {
        headers: { 'content-type': mimeFor(path), 'cache-control': 'no-store' },
      });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });

  registerIpc();
  onTimeState(() => broadcastTime());
  watchConfigFile((config) => {
    send('config:external', config);
    scheduleSync();
  });

  blockerId = powerSaveBlocker.start('prevent-display-sleep');
  scheduleSync();
  setTimeout(() => void runSync(), 800);
  await createWindow();
});

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  stopWatching();
  if (syncTimer) clearInterval(syncTimer);
  if (blockerId) {
    try {
      powerSaveBlocker.stop(blockerId);
    } catch {
      // ignore
    }
  }
});
