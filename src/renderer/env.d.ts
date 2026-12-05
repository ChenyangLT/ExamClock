/// <reference types="vite/client" />

import type { DesktopApi } from '@shared/types';

declare global {
  interface Window {
    examclock?: DesktopApi;
  }
  const __APP_VERSION__: string;
}

export {};
