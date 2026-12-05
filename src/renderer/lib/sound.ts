import { fileUrl } from './api';

let context: AudioContext | null = null;

function synth(volume: number): void {
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  if (!context) context = new Ctor();
  const ctx = context;
  if (ctx.state === 'suspended') void ctx.resume();

  const start = ctx.currentTime;
  const master = ctx.createGain();
  master.connect(ctx.destination);
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(Math.max(0.02, Math.min(1, volume)) * 0.55, start + 0.012);
  master.gain.exponentialRampToValueAtTime(0.0001, start + 1.8);

  const partials = [
    { freq: 880, gain: 0.5 },
    { freq: 1320, gain: 0.3 },
    { freq: 1760, gain: 0.16 },
    { freq: 2640, gain: 0.06 },
  ];
  for (const partial of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = partial.freq;
    const gain = ctx.createGain();
    gain.gain.value = partial.gain;
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + 1.9);
  }
}

export function unlockAudio(): void {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!context) context = new Ctor();
    if (context.state === 'suspended') void context.resume();
  } catch {
    // audio is best effort
  }
}

export function playDing(volume: number, customPath: string): void {
  if (customPath) {
    try {
      const audio = new Audio(fileUrl(customPath));
      audio.volume = Math.max(0, Math.min(1, volume));
      void audio.play().catch(() => synth(volume));
      return;
    } catch {
      // fall through to synth
    }
  }
  try {
    synth(volume);
  } catch {
    // audio is best effort
  }
}
