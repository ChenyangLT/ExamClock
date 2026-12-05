import dgram from 'node:dgram';
import { net } from 'electron';
import type { TimeSettings, TimeState } from '@shared/types';

let state: TimeState = {
  offsetMs: 0,
  syncedAt: 0,
  source: 'local',
  server: '',
  error: '',
  syncing: false,
};

let listeners: Array<(value: TimeState) => void> = [];
let running: Promise<TimeState> | null = null;

const NTP_EPOCH_DELTA = 2208988800;

export function getTimeState(): TimeState {
  return { ...state };
}

export function onTimeState(callback: (value: TimeState) => void): () => void {
  listeners.push(callback);
  return () => {
    listeners = listeners.filter((item) => item !== callback);
  };
}

function emit(): void {
  const snapshot = { ...state };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

function readTimestamp(buffer: Buffer, offset: number): number {
  const seconds = buffer.readUInt32BE(offset);
  const fraction = buffer.readUInt32BE(offset + 4);
  return (seconds - NTP_EPOCH_DELTA) * 1000 + (fraction * 1000) / 4294967296;
}

function queryNtp(host: string, timeoutMs: number): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const packet = Buffer.alloc(48);
    packet[0] = 0x1b;
    const sentAt = Date.now();
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // ignore
      }
      action();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), timeoutMs);
    socket.once('message', (message) => {
      const receivedAt = Date.now();
      clearTimeout(timer);
      if (message.length < 48) {
        finish(() => reject(new Error('bad packet')));
        return;
      }
      const receiveTime = readTimestamp(message, 32);
      const transmitTime = readTimestamp(message, 40);
      if (!Number.isFinite(receiveTime) || !Number.isFinite(transmitTime) || transmitTime === 0) {
        finish(() => reject(new Error('bad timestamp')));
        return;
      }
      const offset = (receiveTime - sentAt + (transmitTime - receivedAt)) / 2;
      finish(() => resolve(offset));
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      finish(() => reject(error));
    });
    socket.send(packet, 0, packet.length, 123, host, (error) => {
      if (error) {
        clearTimeout(timer);
        finish(() => reject(error));
      }
    });
  });
}

async function queryHttp(timeoutMs: number): Promise<number> {
  const urls = ['https://www.baidu.com/', 'https://www.aliyun.com/', 'https://www.qq.com/'];
  let lastError: Error = new Error('http failed');
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const sentAt = Date.now();
    try {
      const response = await net.fetch(url, {
        method: 'HEAD',
        signal: controller.signal,
        cache: 'no-store',
        redirect: 'follow',
      });
      const receivedAt = Date.now();
      clearTimeout(timer);
      const header = response.headers.get('date');
      if (!header) {
        lastError = new Error('missing date header');
        continue;
      }
      const serverMs = Date.parse(header);
      if (!Number.isFinite(serverMs)) {
        lastError = new Error('invalid date header');
        continue;
      }
      return serverMs - (sentAt + receivedAt) / 2;
    } catch (error) {
      clearTimeout(timer);
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError;
}

async function runSync(settings: TimeSettings): Promise<TimeState> {
  state = { ...state, syncing: true, error: '' };
  emit();
  const servers = settings.ntpServers.filter((item) => item.trim().length > 0);
  for (const server of servers) {
    try {
      const offset = await queryNtp(server, 2500);
      state = {
        offsetMs: offset,
        syncedAt: Date.now(),
        source: 'ntp',
        server,
        error: '',
        syncing: false,
      };
      emit();
      return { ...state };
    } catch (error) {
      state = { ...state, error: error instanceof Error ? error.message : String(error) };
    }
  }
  if (settings.httpFallback) {
    try {
      const offset = await queryHttp(4000);
      state = {
        offsetMs: offset,
        syncedAt: Date.now(),
        source: 'http',
        server: 'HTTP Date',
        error: '',
        syncing: false,
      };
      emit();
      return { ...state };
    } catch (error) {
      state = { ...state, error: error instanceof Error ? error.message : String(error) };
    }
  }
  state = {
    ...state,
    syncing: false,
    source: state.syncedAt ? state.source : 'local',
    error: state.error || '网络校时失败，暂用本机时间',
  };
  emit();
  return { ...state };
}

export function syncTime(settings: TimeSettings): Promise<TimeState> {
  if (running) return running;
  running = runSync(settings).finally(() => {
    running = null;
  });
  return running;
}
