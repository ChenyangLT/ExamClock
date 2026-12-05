import type { ExamEntry } from './types';

export type ExamStatus = 'upcoming' | 'ongoing' | 'finished';

export interface ExamTiming {
  exam: ExamEntry;
  startMs: number;
  endMs: number;
  status: ExamStatus;
  dayKey: string;
}

export function parseDateTime(date: string, time: string): number | null {
  const dparts = date.split('-');
  const tparts = time.split(':');
  if (dparts.length !== 3 || tparts.length !== 2) return null;
  const y = Number(dparts[0]);
  const mo = Number(dparts[1]);
  const d = Number(dparts[2]);
  const h = Number(tparts[0]);
  const mi = Number(tparts[1]);
  if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(d)) return null;
  if (!Number.isInteger(h) || !Number.isInteger(mi)) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h < 0 || h > 23 || mi < 0 || mi > 59) return null;
  const dt = new Date(y, mo - 1, d, h, mi, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
}

export function timingOf(exam: ExamEntry, now: number): ExamTiming | null {
  const startMs = parseDateTime(exam.date, exam.start);
  const endMs = parseDateTime(exam.date, exam.end);
  if (startMs === null || endMs === null || endMs <= startMs) return null;
  const status: ExamStatus = now < startMs ? 'upcoming' : now >= endMs ? 'finished' : 'ongoing';
  return { exam, startMs, endMs, status, dayKey: exam.date };
}

export function allTimings(exams: ExamEntry[], now: number): ExamTiming[] {
  const list: ExamTiming[] = [];
  for (const exam of exams) {
    const timing = timingOf(exam, now);
    if (timing) list.push(timing);
  }
  list.sort((a, b) => a.startMs - b.startMs);
  return list;
}

export function dayKeyOf(ms: number): string {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function timingsOnDay(timings: ExamTiming[], dayKey: string): ExamTiming[] {
  return timings.filter((item) => item.dayKey === dayKey);
}

export function panelDayKey(timings: ExamTiming[], now: number): string {
  const today = dayKeyOf(now);
  if (timings.some((item) => item.dayKey === today)) return today;
  const future = timings
    .filter((item) => item.endMs > now && item.dayKey > today)
    .sort((a, b) => a.startMs - b.startMs)[0];
  return future ? future.dayKey : today;
}

export function focusTiming(timings: ExamTiming[], now: number): ExamTiming | null {
  const ongoing = timings.filter((item) => item.status === 'ongoing').sort((a, b) => a.endMs - b.endMs);
  if (ongoing.length > 0) return ongoing[0];
  const upcoming = timings.filter((item) => item.status === 'upcoming').sort((a, b) => a.startMs - b.startMs);
  return upcoming.length > 0 ? upcoming[0] : null;
}

export function remainingRatio(timing: ExamTiming, now: number): number {
  const total = timing.endMs - timing.startMs;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, (timing.endMs - now) / total));
}

export function elapsedRatio(timing: ExamTiming, now: number): number {
  return 1 - remainingRatio(timing, now);
}
