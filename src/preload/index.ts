import { contextBridge, ipcRenderer } from 'electron';
import type { AppConfig, AppInfo, DesktopApi, FilePickResult, PptExportResult, PptProgress, TimeState } from '@shared/types';

const api: DesktopApi = {
  isDesktop: true,
  platform: process.platform,
  getConfig: () => ipcRenderer.invoke('config:get') as Promise<AppConfig>,
  saveConfig: (config: AppConfig) => ipcRenderer.invoke('config:save', config) as Promise<AppConfig>,
  exportConfig: () => ipcRenderer.invoke('config:export') as Promise<string | null>,
  importConfig: () => ipcRenderer.invoke('config:import') as Promise<AppConfig | null>,
  getTimeState: () => ipcRenderer.invoke('time:get') as Promise<TimeState>,
  syncTime: () => ipcRenderer.invoke('time:sync') as Promise<TimeState>,
  onTimeState: (callback: (state: TimeState) => void) => {
    const handler = (_event: unknown, state: TimeState) => callback(state);
    ipcRenderer.on('time:state', handler);
    return () => ipcRenderer.removeListener('time:state', handler);
  },
  onConfigChange: (callback: (config: AppConfig) => void) => {
    const handler = (_event: unknown, config: AppConfig) => callback(config);
    ipcRenderer.on('config:external', handler);
    return () => ipcRenderer.removeListener('config:external', handler);
  },
  getInfo: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  pickFile: (kind: 'image' | 'ppt' | 'sound') =>
    ipcRenderer.invoke('dialog:pick', kind) as Promise<FilePickResult | null>,
  exportPpt: (path: string) => ipcRenderer.invoke('ppt:export', path) as Promise<PptExportResult>,
  onPptProgress: (callback: (progress: PptProgress) => void) => {
    const handler = (_event: unknown, progress: PptProgress) => callback(progress);
    ipcRenderer.on('ppt:progress', handler);
    return () => ipcRenderer.removeListener('ppt:progress', handler);
  },
  minimize: () => ipcRenderer.send('app:minimize'),
  showMenu: () => ipcRenderer.send('app:menu'),
  openExternal: (url: string) => {
    void ipcRenderer.invoke('app:open-external', url);
  },
  openConfigFolder: () => {
    void ipcRenderer.invoke('app:open-config-folder');
  },
  onCommand: (callback: (command: string) => void) => {
    const handler = (_event: unknown, command: string) => callback(command);
    ipcRenderer.on('ui:command', handler);
    return () => ipcRenderer.removeListener('ui:command', handler);
  },
};

contextBridge.exposeInMainWorld('examclock', api);
