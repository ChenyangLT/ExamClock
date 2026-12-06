import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const electron = require('electron');
const root = resolve(import.meta.dirname, '..');
const outDir = join(root, '.capture');
mkdirSync(outDir, { recursive: true });

const pad = (value) => String(value).padStart(2, '0');
const dateOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const timeOf = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
const at = (minutesFromNow) => new Date(Date.now() + minutesFromNow * 60000);

const now = new Date();
const dayStart = new Date(now);
dayStart.setHours(0, 0, 0, 0);
const dayEnd = new Date(now);
dayEnd.setHours(23, 59, 0, 0);
let ongoingStart = new Date(now.getTime() - 40 * 60000);
if (ongoingStart < dayStart) ongoingStart = dayStart;
let ongoingEnd = new Date(now.getTime() + 25 * 60000);
if (ongoingEnd > dayEnd) ongoingEnd = dayEnd;
const nextStart = at(100);
const nextEnd = at(220);
const tomorrow = at(24 * 60);
const dayAfter = at(48 * 60);

const mode = process.argv[3] || '';
const pptOut = join(outDir, 'ppt-out');
const pptSlides = existsSync(pptOut)
  ? readdirSync(pptOut).filter((n) => n.startsWith('slide-') && n.endsWith('.png')).sort().map((n) => join(pptOut, n))
  : [];
const backdrop = join(outDir, 'backdrop.jpg');

const config = {
  version: 1,
  exams: [
    {
      id: 'demo-done',
      name: '大学英语 · 视听说',
      date: dateOf(new Date()),
      start: '09:00',
      end: '11:00',
    },
    {
      id: 'demo-1',
      name: '高等数学（上）',
      date: dateOf(ongoingStart),
      start: timeOf(ongoingStart),
      end: timeOf(ongoingEnd),
      slide: 3,
    },
    {
      id: 'demo-2',
      name: '大学物理 · 力学',
      date: dateOf(nextStart),
      start: timeOf(nextStart),
      end: timeOf(nextEnd),
    },
    {
      id: 'demo-3',
      name: '大学英语四级',
      date: dateOf(tomorrow),
      start: '09:00',
      end: '11:20',
    },
    {
      id: 'demo-4',
      name: '线性代数',
      date: dateOf(tomorrow),
      start: '14:30',
      end: '16:30',
    },
    {
      id: 'demo-5',
      name: '程序设计基础',
      date: dateOf(dayAfter),
      start: '09:00',
      end: '11:00',
    },
  ],
  display: {
    scale: 1,
    animations: true,
    showAuthor: true,
    fontFamily: process.env.EXAMCLOCK_FONT || 'simhei',
    clockWeight: Number(process.env.EXAMCLOCK_WEIGHT || 700),
    background: {
      mode: mode === 'ppt' ? 'ppt' : mode === 'image' ? 'image' : 'color',
      color: '#000000',
      imagePath: mode === 'image' ? backdrop : '',
      imageDim: 0.45,
      imageBlur: 0,
      imageZoom: true,
      pptPath: '/demo/slides.pptx',
      pptSlideDefault: 2,
      pptDim: 0.42,
      pptSlides: mode === 'ppt' ? pptSlides : [],
      pptExportedAt: mode === 'ppt' ? new Date().toISOString() : '',
    },
    panelCollapsed: mode === 'collapsed',
  },
  reminder: { enabled: false, volume: 0.7, soundPath: '', thresholds: [80, 60, 20] },
  time: {
    ntpServers: ['ntp.aliyun.com', 'cn.pool.ntp.org', 'time.windows.com'],
    httpFallback: true,
    syncIntervalMin: 30,
  },
  window: { confirmExit: true },
};

const configPath = join(outDir, 'config.json');
writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');

const target = join(outDir, process.argv[2] || 'app.png');
const env = { ...process.env, EXAMCLOCK_CONFIG: configPath, EXAMCLOCK_CAPTURE: target };
delete env.ELECTRON_RUN_AS_NODE;
if (mode === 'settings') env.EXAMCLOCK_CAPTURE_TAB = 'settings';
if (mode === 'display') env.EXAMCLOCK_CAPTURE_TAB = 'display';
if (mode === 'about') env.EXAMCLOCK_CAPTURE_TAB = 'about';
if (mode === 'reminder') env.EXAMCLOCK_CAPTURE_TAB = 'reminder';
if (mode === 'flash') env.EXAMCLOCK_CAPTURE_TAB = 'flash';

const child = spawn(electron, ['.'], { cwd: root, env, stdio: 'inherit' });
child.on('exit', (code) => {
  if (code !== 0) {
    console.error('electron exited with', code);
    process.exit(code ?? 1);
  }
  const size = statSync(target).size;
  console.log('captured', target, Math.round(size / 1024) + 'KB');
});