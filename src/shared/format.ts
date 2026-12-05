export function pad2(value: number): string {
  return value < 10 ? '0' + value : String(value);
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function formatClock(ms: number, withSeconds: boolean): string {
  const d = new Date(ms);
  const base = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  return withSeconds ? base + ':' + pad2(d.getSeconds()) : base;
}

export function formatClockDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
}

export function formatDateCN(ms: number): string {
  const d = new Date(ms);
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEKDAYS[d.getDay()];
}

export function formatMonthDay(ms: number): string {
  const d = new Date(ms);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

export function formatMonthDayWeek(ms: number): string {
  const d = new Date(ms);
  return formatMonthDay(ms) + ' ' + WEEKDAYS[d.getDay()];
}

export function formatTimeOfDay(ms: number): string {
  const d = new Date(ms);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

export function formatDurationShort(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return total + ' 秒';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return h + ' 小时' + (m > 0 ? ' ' + m + ' 分' : '');
  if (m > 0) return m + ' 分' + (s > 0 ? ' ' + s + ' 秒' : '');
  return total + ' 秒';
}

export function formatOffset(ms: number): string {
  if (Math.abs(ms) < 1) return '0 ms';
  const rounded = Math.round(ms);
  return (rounded > 0 ? '+' : '') + rounded + ' ms';
}

export function formatSyncTime(ms: number): string {
  if (!ms) return '尚未校时';
  const d = new Date(ms);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}
