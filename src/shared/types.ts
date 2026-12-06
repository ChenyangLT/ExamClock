export type BackgroundMode = 'color' | 'image' | 'ppt';

export type FontFamily = 'inter' | 'yahei' | 'dengxian' | 'simhei' | 'simsun' | 'kaiti';

export type ClockWeight = 200 | 400 | 700;

export interface ExamEntry {
  id: string;
  name: string;
  date: string;
  start: string;
  end: string;
  slide?: number;
}

export interface BackgroundSettings {
  mode: BackgroundMode;
  color: string;
  imagePath: string;
  imageDim: number;
  imageBlur: number;
  imageZoom: boolean;
  pptPath: string;
  pptSlideDefault: number;
  pptDim: number;
  pptSlides: string[];
  pptExportedAt: string;
}

export interface DisplaySettings {
  scale: number;
  animations: boolean;
  showAuthor: boolean;
  fontFamily: FontFamily;
  clockWeight: ClockWeight;
  clockSize: number;
  examNameSize: number;
  examMetaSize: number;
  uiSize: number;
  dateSize: number;
  panelCollapsed: boolean;
  background: BackgroundSettings;
}

export interface ReminderSettings {
  enabled: boolean;
  volume: number;
  soundPath: string;
  thresholds: number[];
  cueMinutes: number[];
  flashEnabled: boolean;
  voiceEnabled: boolean;
  voiceName: string;
}

export interface TimeSettings {
  ntpServers: string[];
  httpFallback: boolean;
  syncIntervalMin: number;
}

export interface WindowSettings {
  confirmExit: boolean;
}

export interface AppConfig {
  version: number;
  exams: ExamEntry[];
  display: DisplaySettings;
  reminder: ReminderSettings;
  time: TimeSettings;
  window: WindowSettings;
}

export type SyncSource = 'ntp' | 'http' | 'local';

export interface TimeState {
  offsetMs: number;
  syncedAt: number;
  source: SyncSource;
  server: string;
  error: string;
  syncing: boolean;
}

export interface AppInfo {
  version: string;
  configPath: string;
  dataDir: string;
  platform: string;
}

export interface PptExportResult {
  count: number;
  slides: string[];
  dir: string;
}

export interface PptProgress {
  current: number;
  total: number;
  message: string;
}

export interface FilePickResult {
  path: string;
  slides?: string[];
  count?: number;
}

export interface DesktopApi {
  isDesktop: boolean;
  platform: string;
  getConfig: () => Promise<AppConfig>;
  exportConfig: () => Promise<string | null>;
  importConfig: () => Promise<AppConfig | null>;
  saveConfig: (config: AppConfig) => Promise<AppConfig>;
  getTimeState: () => Promise<TimeState>;
  syncTime: () => Promise<TimeState>;
  onTimeState: (callback: (state: TimeState) => void) => () => void;
  onConfigChange: (callback: (config: AppConfig) => void) => () => void;
  getInfo: () => Promise<AppInfo>;
  pickFile: (kind: 'image' | 'ppt' | 'sound') => Promise<FilePickResult | null>;
  exportPpt: (path: string) => Promise<PptExportResult>;
  onPptProgress: (callback: (progress: PptProgress) => void) => () => void;
  minimize: () => void;
  showMenu: () => void;
  openExternal: (url: string) => void;
  openConfigFolder: () => void;
  onCommand: (callback: (command: string) => void) => () => void;
}
