interface SpeakOptions {
  text: string;
  voiceName?: string;
  volume?: number;
}

let cachedVoices: SpeechSynthesisVoice[] = [];

export function listVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

export function warmUpVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  listVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    listVoices();
  };
}

function pickVoice(name?: string): SpeechSynthesisVoice | null {
  const voices = listVoices();
  if (name) {
    const matched = voices.find((voice) => voice.name === name);
    if (matched) return matched;
  }
  return (
    voices.find((voice) => /xiaoxiao|yunxi|yunyang|huihui|yaoyao/i.test(voice.name)) ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith('zh')) ||
    null
  );
}

export function speak(options: SpeakOptions): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const text = options.text.trim();
  if (!text) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(options.voiceName);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'zh-CN';
    }
    utterance.rate = 0.98;
    utterance.pitch = 1;
    utterance.volume = Math.min(1, Math.max(0, options.volume ?? 0.9));
    synth.speak(utterance);
  } catch {
    // speech is a nice-to-have; never break the clock
  }
}
