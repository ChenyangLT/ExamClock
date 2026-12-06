import { app } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CONFIG_VERSION, createDefaultConfig, createExamId } from '@shared/defaults';
import { parseDateTime } from '@shared/exam';
import type { AppConfig, ClockWeight, ExamEntry, FontFamily } from '@shared/types';

let cached: AppConfig | null = null;
let cachedPath = '';
let watcher: ReturnType<typeof watch> | null = null;
let watchTimer: ReturnType<typeof setTimeout> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(source: unknown, key: string): unknown {
  if (!isRecord(source)) return undefined;
  return source[key];
}

function asString(value: unknown, fallback: string, maxLength = 500): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function asNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

function asHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const text = value.trim();
  if (text.length === 7 && text.startsWith('#')) {
    const parsed = Number.parseInt(text.slice(1), 16);
    if (Number.isFinite(parsed)) return text.toLowerCase();
  }
  return fallback;
}

function asPath(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, 1000);
}

function asStringList(value: unknown, fallback: string[], maxItems = 8): string[] {
  if (!Array.isArray(value)) return fallback.slice();
  const list: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.trim();
    if (!text) continue;
    if (text.length > 120) continue;
    if (!list.includes(text)) list.push(text);
    if (list.length >= maxItems) break;
  }
  return list.length > 0 ? list : fallback.slice();
}

function sanitizeExam(value: unknown, usedIds: Set<string>): ExamEntry | null {
  if (!isRecord(value)) return null;
  const name = asString(value.name, '', 80);
  const date = asString(value.date, '', 10);
  const start = asString(value.start, '', 5);
  const end = asString(value.end, '', 5);
  if (!name || !date || !start || !end) return null;
  const startMs = parseDateTime(date, start);
  const endMs = parseDateTime(date, end);
  if (startMs === null || endMs === null || endMs <= startMs) return null;
  let id = asString(value.id, '', 80);
  if (!id || usedIds.has(id)) id = createExamId();
  usedIds.add(id);
  let slide: number | undefined;
  if (typeof value.slide === 'number' && Number.isFinite(value.slide)) {
    const num = Math.round(value.slide);
    if (num >= 1 && num <= 999) slide = num;
  }
  const exam: ExamEntry = { id, name, date, start, end };
  if (slide !== undefined) exam.slide = slide;
  return exam;
}

export function sanitizeConfig(input: unknown): AppConfig {
  const base = createDefaultConfig();
  const raw = isRecord(input) ? input : {};
  const display = pick(raw, 'display');
  const background = pick(display, 'background');
  const reminder = pick(raw, 'reminder');
  const time = pick(raw, 'time');
  const windowSettings = pick(raw, 'window');

  const usedIds = new Set<string>();
  const exams: ExamEntry[] = [];
  const rawExams = pick(raw, 'exams');
  if (Array.isArray(rawExams)) {
    for (const item of rawExams) {
      const exam = sanitizeExam(item, usedIds);
      if (exam) exams.push(exam);
    }
  }
  exams.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const thresholds: number[] = [];
  const rawThresholds = pick(reminder, 'thresholds');
  if (Array.isArray(rawThresholds)) {
    for (const item of rawThresholds) {
      if (typeof item !== 'number' || !Number.isFinite(item)) continue;
      const value = Math.round(item);
      if (value >= 1 && value <= 99 && !thresholds.includes(value)) thresholds.push(value);
    }
  }
  thresholds.sort((a, b) => b - a);

  const modeRaw = pick(background, 'mode');
  const mode = modeRaw === 'image' || modeRaw === 'ppt' || modeRaw === 'color' ? modeRaw : base.display.background.mode;

  const fontRaw = pick(display, 'fontFamily');
  const fontFamily: FontFamily =
    fontRaw === 'yahei' || fontRaw === 'dengxian' || fontRaw === 'simhei' || fontRaw === 'simsun' || fontRaw === 'kaiti'
      ? fontRaw
      : base.display.fontFamily;
  const weightRaw = pick(display, 'clockWeight');
  const clockWeight: ClockWeight = weightRaw === 400 || weightRaw === 700 ? weightRaw : base.display.clockWeight;

  const cueMinutes: number[] = [];
  const rawCueMinutes = pick(reminder, 'cueMinutes');
  if (Array.isArray(rawCueMinutes)) {
    for (const item of rawCueMinutes) {
      if (typeof item !== 'number' || !Number.isFinite(item)) continue;
      const value = Math.round(item);
      if (value >= 1 && value <= 180 && !cueMinutes.includes(value)) cueMinutes.push(value);
    }
  }
  cueMinutes.sort((a, b) => a - b);

  const config: AppConfig = {
    version: CONFIG_VERSION,
    exams,
    display: {
      scale: asNumber(pick(display, 'scale'), base.display.scale, 0.75, 1.35),
      animations: asBoolean(pick(display, 'animations'), base.display.animations),
      showAuthor: asBoolean(pick(display, 'showAuthor'), base.display.showAuthor),
      fontFamily,
      clockWeight,
      clockSize: asNumber(pick(display, 'clockSize'), base.display.clockSize, 0.7, 1.6),
      examNameSize: asNumber(pick(display, 'examNameSize'), base.display.examNameSize, 0.7, 1.6),
      examMetaSize: asNumber(pick(display, 'examMetaSize'), base.display.examMetaSize, 0.7, 1.6),
      uiSize: asNumber(pick(display, 'uiSize'), base.display.uiSize, 0.7, 1.6),
      dateSize: asNumber(pick(display, 'dateSize'), base.display.dateSize, 0.7, 1.6),
      panelCollapsed: asBoolean(pick(display, 'panelCollapsed'), base.display.panelCollapsed),
      background: {
        mode,
        color: asHexColor(pick(background, 'color'), base.display.background.color),
        imagePath: asPath(pick(background, 'imagePath')),
        imageDim: asNumber(pick(background, 'imageDim'), base.display.background.imageDim, 0, 0.9),
        imageBlur: asNumber(pick(background, 'imageBlur'), base.display.background.imageBlur, 0, 30),
        imageZoom: asBoolean(pick(background, 'imageZoom'), base.display.background.imageZoom),
        pptPath: asPath(pick(background, 'pptPath')),
        pptSlideDefault: Math.round(
          asNumber(pick(background, 'pptSlideDefault'), base.display.background.pptSlideDefault, 1, 999),
        ),
        pptDim: asNumber(pick(background, 'pptDim'), base.display.background.pptDim, 0, 0.9),
        pptSlides: Array.isArray(pick(background, 'pptSlides'))
          ? (pick(background, 'pptSlides') as unknown[])
              .filter((item): item is string => typeof item === 'string' && item.length > 0)
              .slice(0, 500)
          : [],
        pptExportedAt: asString(pick(background, 'pptExportedAt'), '', 40),
      },
    },
    reminder: {
      enabled: asBoolean(pick(reminder, 'enabled'), base.reminder.enabled),
      volume: asNumber(pick(reminder, 'volume'), base.reminder.volume, 0, 1),
      soundPath: asPath(pick(reminder, 'soundPath')),
      thresholds: thresholds.length > 0 ? thresholds : base.reminder.thresholds,
      cueMinutes: cueMinutes.length > 0 ? cueMinutes.slice(0, 5) : base.reminder.cueMinutes,
      flashEnabled: asBoolean(pick(reminder, 'flashEnabled'), base.reminder.flashEnabled),
      voiceEnabled: asBoolean(pick(reminder, 'voiceEnabled'), base.reminder.voiceEnabled),
      voiceName: asString(pick(reminder, 'voiceName'), '', 120),
    },
    time: {
      ntpServers: asStringList(pick(time, 'ntpServers'), base.time.ntpServers, 6),
      httpFallback: asBoolean(pick(time, 'httpFallback'), base.time.httpFallback),
      syncIntervalMin: Math.round(asNumber(pick(time, 'syncIntervalMin'), base.time.syncIntervalMin, 5, 1440)),
    },
    window: {
      confirmExit: asBoolean(pick(windowSettings, 'confirmExit'), base.window.confirmExit),
    },
  };
  return config;
}

export function getConfigPath(): string {
  if (cachedPath) return cachedPath;
  const override = process.env.EXAMCLOCK_CONFIG;
  if (override) {
    cachedPath = override;
    return override;
  }
  const portable = join(dirname(app.getPath('exe')), 'config.json');
  if (existsSync(portable)) {
    cachedPath = portable;
    return portable;
  }
  cachedPath = join(app.getPath('userData'), 'config.json');
  return cachedPath;
}

export function getDataDir(): string {
  return app.getPath('userData');
}

function readConfigFile(path: string): AppConfig {
  const text = readFileSync(path, 'utf-8');
  return sanitizeConfig(JSON.parse(text));
}

export function loadConfig(): AppConfig {
  if (cached) return cached;
  const path = getConfigPath();
  if (!existsSync(path)) {
    cached = createDefaultConfig();
    writeConfig(cached);
    return cached;
  }
  try {
    cached = readConfigFile(path);
  } catch (error) {
    try {
      const backup = path + '.bad-' + Date.now();
      copyFileSync(path, backup);
    } catch {
      // ignore backup failure
    }
    cached = createDefaultConfig();
    writeConfig(cached);
    console.warn('config parse failed, reset to defaults', error);
  }
  return cached;
}

export function writeConfig(config: AppConfig): AppConfig {
  const clean = sanitizeConfig(config);
  const path = getConfigPath();
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(clean, null, 2) + '\n', 'utf-8');
  try {
    renameSync(tmp, path);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // ignore
    }
    throw error;
  }
  cached = clean;
  return clean;
}

export function getConfig(): AppConfig {
  return loadConfig();
}

export function saveConfig(input: unknown): AppConfig {
  return writeConfig(sanitizeConfig(input));
}

export function watchConfigFile(onChange: (config: AppConfig) => void): void {
  if (watcher) return;
  const path = getConfigPath();
  try {
    watcher = watch(path, () => {
      if (watchTimer) clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        try {
          const next = readConfigFile(path);
          cached = next;
          onChange(next);
        } catch {
          // ignore while file is being written
        }
      }, 450);
    });
  } catch {
    watcher = null;
  }
}

export function stopWatching(): void {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
  if (watchTimer) {
    clearTimeout(watchTimer);
    watchTimer = null;
  }
}
