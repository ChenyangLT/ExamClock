import type { DesktopApi } from '@shared/types';

export const desktopApi: DesktopApi | null =
  typeof window !== 'undefined' && window.examclock ? window.examclock : null;

export function isDesktop(): boolean {
  return desktopApi !== null;
}

export function fileUrl(path: string): string {
  if (!path) return '';
  return 'ecfile://local/?p=' + encodeURIComponent(path);
}

export function fileName(path: string): string {
  if (!path) return '';
  const normalized = path.replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || path;
}
