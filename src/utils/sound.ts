import type { VoiceAccent } from '../types';

/**
 * Pure Web Audio API SFX synthesizer + Web Speech API TTS manager (zero external MP3s).
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;

function getAudioContext(): AudioContext | null {
  if (!sfxEnabled || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return sfxEnabled;
}

// Pentatonic rising scale (Hz) for Combo Flow chime
const COMBO_FREQUENCIES = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0, // A6
];

/**
 * Bright chime rising in pitch along the consecutive correct combo streak.
 */
export function playCorrectChime(combo: number = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const idx = Math.max(0, Math.min(COMBO_FREQUENCIES.length - 1, combo - 1));
  const rootFreq = COMBO_FREQUENCIES[idx];

  const playNote = (freq: number, startOffset: number, dur: number, gainPeak: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.02);
  };

  playNote(rootFreq, 0, 0.24, 0.14);
  playNote(rootFreq * 1.5, 0.055, 0.22, 0.08);
  if (combo === 3 || combo === 5 || combo >= 10) {
    playNote(rootFreq * 2, 0.11, 0.28, 0.07);
  }
}

/**
 * Crisp soft pop when matching a pair in G3 Chunk Match.
 */
export function playMatchPop(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(360, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

/**
 * Gentle, non-punitive warm low tone when an answer is wrong.
 */
export function playWrongSoft(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(185, now + 0.22);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.28);
}

/**
 * Uplifting warm chord fanfare when finishing a learning or review session.
 */
export function playSessionFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66]; // C5 E5 G5 C6 D6

  notes.forEach((freq, i) => {
    const start = now + i * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i >= 3 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

/**
 * Subtle tactile keystroke click for G4 Wordle tile input.
 */
export function playKeyTick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(620, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.035, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.035);
}

// ---------------- Web Speech API (UK / US + fallback `en`) ----------------

let activeFallbackTimer: number | null = null;

function pickBestEnglishVoice(
  voices: SpeechSynthesisVoice[],
  preferredAccent: VoiceAccent,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const prefLower = preferredAccent.toLowerCase();
  const prefCompact = prefLower.replace('-', '_');

  // 1. Exact locale match (prefer Google / Natural / Premium voices when available)
  const exactMatches = voices.filter((v) => {
    const lang = v.lang.toLowerCase();
    return lang === prefLower || lang === prefCompact || lang.startsWith(prefLower);
  });
  if (exactMatches.length > 0) {
    const highQuality = exactMatches.find((v) =>
      /google|natural|enhanced|premium|samantha|daniel|serena|alex/i.test(v.name),
    );
    return highQuality ?? exactMatches[0];
  }

  // 2. Fallback to ANY available English (`en`) voice on Android / desktop browsers
  const anyEnglish = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('en'),
  );
  if (anyEnglish.length > 0) {
    return anyEnglish[0];
  }

  // 3. Final fallback to device default voice
  return voices.find((v) => v.default) ?? voices[0] ?? null;
}

export function stopSpeaking(): void {
  if (activeFallbackTimer !== null) {
    window.clearTimeout(activeFallbackTimer);
    activeFallbackTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore speech cancellation errors on restricted WebViews
    }
  }
}

export interface SpeakOptions {
  accent?: VoiceAccent;
  rate?: 1.0 | 0.75;
  onStart?: () => void;
  onEnd?: () => void;
}

/**
 * Speaks English text via Web Speech API at 1.0x or 0.75x with UK/US preference
 * and automatic fallback to any available `en` voice.
 */
export function speakEnglish(text: string, options: SpeakOptions = {}): void {
  const cleanText = text.trim();
  if (!cleanText || typeof window === 'undefined') {
    options.onEnd?.();
    return;
  }

  const accent: VoiceAccent = options.accent ?? 'en-GB';
  const rate: number = options.rate ?? 1.0;

  stopSpeaking();

  const estimatedDurationMs = Math.max(
    900,
    Math.min(7000, Math.round((cleanText.length * 72) / rate)),
  );

  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    options.onStart?.();
    activeFallbackTimer = window.setTimeout(() => {
      activeFallbackTimer = null;
      options.onEnd?.();
    }, estimatedDurationMs);
    return;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (activeFallbackTimer !== null) {
      window.clearTimeout(activeFallbackTimer);
      activeFallbackTimer = null;
    }
    options.onEnd?.();
  };

  try {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = accent;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const chosenVoice = pickBestEnglishVoice(voices, accent);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || accent;
    }

    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = finishOnce;
    utterance.onerror = finishOnce;

    // Trigger onStart immediately so equalizer responds with zero latency,
    // plus a safety timeout in case Android/headless browsers never fire onend.
    options.onStart?.();
    window.speechSynthesis.speak(utterance);

    activeFallbackTimer = window.setTimeout(
      finishOnce,
      estimatedDurationMs + 1400,
    );
  } catch {
    options.onStart?.();
    activeFallbackTimer = window.setTimeout(finishOnce, estimatedDurationMs);
  }
}
