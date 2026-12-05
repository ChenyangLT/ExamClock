import type { AppConfig, ExamEntry } from './types';

export const APP_NAME = '考试时钟';
export const CONFIG_VERSION = 1;
export const GITHUB_USER = 'ChenyangLT';
export const GITHUB_REPO = 'ExamClock';

export function createExamId(): string {
  return 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function createDefaultConfig(): AppConfig {
  return {
    version: CONFIG_VERSION,
    exams: [],
    display: {
      scale: 1,
      animations: true,
      showAuthor: true,
      fontFamily: 'inter',
      clockWeight: 200,
      background: {
        mode: 'color',
        color: '#000000',
        imagePath: '',
        imageDim: 0.35,
        imageBlur: 0,
        imageZoom: true,
        pptPath: '',
        pptSlideDefault: 1,
        pptDim: 0.3,
        pptSlides: [],
        pptExportedAt: '',
      },
    },
    reminder: {
      enabled: false,
      volume: 0.7,
      soundPath: '',
      thresholds: [80, 60, 20],
    },
    time: {
      ntpServers: ['ntp.aliyun.com', 'cn.pool.ntp.org', 'time.windows.com'],
      httpFallback: true,
      syncIntervalMin: 30,
    },
    window: {
      confirmExit: true,
    },
  };
}

export function cloneConfig(config: AppConfig): AppConfig {
  return JSON.parse(JSON.stringify(config)) as AppConfig;
}

export function emptyExam(date: string, start: string, end: string): ExamEntry {
  return { id: createExamId(), name: '', date, start, end };
}
