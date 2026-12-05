import { createDefaultConfig } from '@shared/defaults';
import type { AppConfig, ExamEntry } from '@shared/types';
import { dayKeyOf } from '@shared/exam';

function dayOffset(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dayKeyOf(d.getTime());
}

function at(offset: number, hours: number, minutes: number): { date: string; time: string } {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hours, minutes, 0, 0);
  return {
    date: dayKeyOf(d.getTime()),
    time: (d.getHours() < 10 ? '0' + d.getHours() : String(d.getHours())) + ':' + (d.getMinutes() < 10 ? '0' + d.getMinutes() : String(d.getMinutes())),
  };
}

export function createDemoConfig(): AppConfig {
  const config = createDefaultConfig();
  const now = new Date();
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const exams: ExamEntry[] = [];

  const startMinutes = Math.max(0, minutesNow - 42);
  const endMinutes = Math.min(23 * 60 + 59, minutesNow + 96);
  if (endMinutes - startMinutes >= 45 && endMinutes > minutesNow + 5) {
    const start = at(0, Math.floor(startMinutes / 60), startMinutes % 60);
    const end = at(0, Math.floor(endMinutes / 60), endMinutes % 60);
    exams.push({ id: 'demo-now', name: '高等数学（上）', date: start.date, start: start.time, end: end.time, slide: 2 });
  }

  if (minutesNow < 18 * 60) {
    const start = at(0, Math.min(20, now.getHours() + 2), 30);
    const end = at(0, Math.min(21, now.getHours() + 2), 30);
    if (start.time < end.time) {
      exams.push({ id: 'demo-later', name: '大学物理 · 期末', date: start.date, start: start.time, end: end.time, slide: 4 });
    }
  }

  exams.push({
    id: 'demo-next',
    name: '大学英语四级',
    date: dayOffset(1),
    start: '09:00',
    end: '11:20',
    slide: 5,
  });
  exams.push({
    id: 'demo-next-2',
    name: '线性代数',
    date: dayOffset(1),
    start: '14:30',
    end: '16:30',
    slide: 6,
  });
  exams.push({
    id: 'demo-after',
    name: '程序设计基础',
    date: dayOffset(2),
    start: '09:00',
    end: '10:40',
    slide: 7,
  });

  config.exams = exams;
  return config;
}
