/**
 * Hardened Singleton Web Audio API + HTML5 WAV Fallback Sound Engine
 * for Đấu Trường Tu Tiên 2D
 *
 * Guarantees:
 * - Single module-level AudioContext (never closed on unmount)
 * - Strict positive guards on every setValueAtTime / exponentialRampToValueAtTime (>= 0.0001)
 * - Awaits ctx.resume() before scheduling sound whenever ctx.state !== 'running'
 * - Tracks lastAudioError (never silently swallows errors) + exposes diagnostics
 * - Automatic lightweight data:audio/wav;base64 fallback via HTMLAudioElement if Web Audio is blocked
 * - Loud, clear mobile-ready master gain (0.85) with minimum effect durations 140ms - 650ms+
 */

import { playBossSkillSfx } from './bossSkillAudio';

interface AudioSessionLike {
  type: string;
}

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: AudioSessionLike;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export type DuelAudioPlaybackMode = 'webaudio' | 'html_audio_fallback' | 'none';

export interface DuelAudioDiagnostics {
  state: string;
  supported: boolean;
  lastError: string | null;
  playbackMode: DuelAudioPlaybackMode;
}

type FallbackToneKind = 'test' | 'click' | 'slash' | 'miss' | 'boss' | 'victory' | 'defeat';

const MASTER_VOLUME = 0.85;
const MIN_EXP_GAIN = 0.0001;
const MIN_FREQ_HZ = 20;

let sharedCtx: AudioContext | null = null;
let sharedCompressor: DynamicsCompressorNode | null = null;
let sharedMasterGain: GainNode | null = null;
let cachedWhiteNoiseBuffer: AudioBuffer | null = null;
let cachedBrownNoiseBuffer: AudioBuffer | null = null;
let audioSessionConfigured = false;
let htmlUnlockAttempted = false;

let lastAudioError: string | null = null;
let lastPlaybackMode: DuelAudioPlaybackMode = 'none';
let lastBossSkillSfxAt = 0;
let pendingLegacyBossAttackTimer: number | null = null;

const wavDataUriCache: Partial<Record<FallbackToneKind | 'silent', string>> = {};

function safeGain(value: number): number {
  if (!Number.isFinite(value) || value < MIN_EXP_GAIN) return MIN_EXP_GAIN;
  return Math.min(2.0, value);
}

function safeFreq(value: number): number {
  if (!Number.isFinite(value) || value < MIN_FREQ_HZ) return MIN_FREQ_HZ;
  return Math.min(20000, value);
}

function safeEndTime(startTime: number, duration: number): number {
  const safeDur = Number.isFinite(duration) ? Math.max(0.02, duration) : 0.15;
  return startTime + safeDur;
}

function recordAudioError(stage: string, err: unknown): void {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err);
  lastAudioError = `[${stage}] ${msg}`;
}

function configureAudioSession(): void {
  if (audioSessionConfigured || typeof navigator === 'undefined') return;
  try {
    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && 'type' in nav.audioSession) {
      nav.audioSession.type = 'playback';
      audioSessionConfigured = true;
    }
  } catch (err) {
    // Non-fatal: some browsers expose read-only audioSession
    recordAudioError('audioSession', err);
  }
}

// =========================================================================
// LIGHTWEIGHT PURE-JS PCM WAV DATA-URI GENERATOR (HTML5 <audio> FALLBACK)
// =========================================================================

function encodePcm16MonoWavToDataUri(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function getFallbackWavDataUri(kind: FallbackToneKind | 'silent'): string {
  const existing = wavDataUriCache[kind];
  if (existing) return existing;

  const sampleRate = 16000;
  let uri: string;

  if (kind === 'silent') {
    const samples = new Float32Array(Math.floor(sampleRate * 0.04));
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  } else if (kind === 'test' || kind === 'victory') {
    // Crystal-clear 2-note chime (523.25Hz -> 783.99Hz) over 0.36s
    const total = Math.floor(sampleRate * 0.36);
    const samples = new Float32Array(total);
    const split = Math.floor(sampleRate * 0.16);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const inFirst = i < split;
      const localT = inFirst ? t : (i - split) / sampleRate;
      const localDur = inFirst ? 0.16 : 0.2;
      const freq = inFirst ? 523.25 : 783.99;
      const env = Math.min(1, localT / 0.008) * Math.exp(-localT * (4.5 / localDur) * 0.5);
      const tone =
        Math.sin(2 * Math.PI * freq * t) * 0.65 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.22;
      samples[i] = tone * env * 0.8;
    }
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  } else if (kind === 'click') {
    const total = Math.floor(sampleRate * 0.14);
    const samples = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const freq = 1180 - 260 * (t / 0.14);
      const env = Math.min(1, t / 0.005) * Math.exp(-t * 22);
      samples[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.72;
    }
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  } else if (kind === 'miss' || kind === 'defeat') {
    const total = Math.floor(sampleRate * 0.28);
    const samples = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const freq = 240 - 110 * (t / 0.28);
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 8);
      samples[i] =
        (Math.sin(2 * Math.PI * freq * t) * 0.7 +
          Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.2) *
        env *
        0.78;
    }
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  } else if (kind === 'boss') {
    const total = Math.floor(sampleRate * 0.32);
    const samples = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const freq = 155 - 85 * (t / 0.32);
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 6.5);
      const growl = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2.02 * t);
      samples[i] = Math.tanh(growl * 1.4) * env * 0.75;
    }
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  } else {
    // 'slash': metallic glide + whoosh
    const total = Math.floor(sampleRate * 0.22);
    const samples = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      const p = t / 0.22;
      const freq = 960 * Math.pow(0.32, p);
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 11);
      const noise = (Math.random() * 2 - 1) * 0.3;
      samples[i] = (Math.sin(2 * Math.PI * freq * t) * 0.65 + noise) * env * 0.75;
    }
    uri = encodePcm16MonoWavToDataUri(samples, sampleRate);
  }

  wavDataUriCache[kind] = uri;
  return uri;
}

function playFallbackWav(kind: FallbackToneKind): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(getFallbackWavDataUri(kind));
    audio.volume = 0.85;
    const playPromise = audio.play();
    lastPlaybackMode = 'html_audio_fallback';
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        recordAudioError('htmlAudioFallback', err);
      });
    }
  } catch (err) {
    recordAudioError('htmlAudioFallback', err);
  }
}

// =========================================================================
// SINGLETON WEB AUDIO ENGINE
// =========================================================================

function ensureAudioEngine(): { ctx: AudioContext; out: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const AudioCtxCtor =
        window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!AudioCtxCtor) {
        recordAudioError('init', 'Trình duyệt không hỗ trợ Web Audio API');
        return null;
      }

      sharedCtx = new AudioCtxCtor();

      sharedCompressor = sharedCtx.createDynamicsCompressor();
      sharedCompressor.threshold.setValueAtTime(-10, sharedCtx.currentTime);
      sharedCompressor.knee.setValueAtTime(16, sharedCtx.currentTime);
      sharedCompressor.ratio.setValueAtTime(4, sharedCtx.currentTime);
      sharedCompressor.attack.setValueAtTime(0.003, sharedCtx.currentTime);
      sharedCompressor.release.setValueAtTime(0.14, sharedCtx.currentTime);

      sharedMasterGain = sharedCtx.createGain();
      sharedMasterGain.gain.setValueAtTime(safeGain(MASTER_VOLUME), sharedCtx.currentTime);

      sharedCompressor.connect(sharedMasterGain);
      sharedMasterGain.connect(sharedCtx.destination);
    }

    if (!sharedCompressor) return null;
    return { ctx: sharedCtx, out: sharedCompressor };
  } catch (err) {
    recordAudioError('init', err);
    return null;
  }
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedWhiteNoiseBuffer && cachedWhiteNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedWhiteNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedWhiteNoiseBuffer = buffer;
  return buffer;
}

function getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedBrownNoiseBuffer && cachedBrownNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedBrownNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = data[i];
    data[i] *= 3.2;
  }
  cachedBrownNoiseBuffer = buffer;
  return buffer;
}

function playNoiseBurst(
  ctx: AudioContext,
  out: AudioNode,
  opts: {
    startTime: number;
    duration: number;
    noiseType?: 'white' | 'brown';
    filterType: BiquadFilterType;
    startFreq: number;
    endFreq: number;
    q?: number;
    peakGain: number;
    attack?: number;
  },
): void {
  const start = Math.max(ctx.currentTime, opts.startTime);
  const end = safeEndTime(start, opts.duration);
  const attack = Math.min(Math.max(0.004, opts.attack ?? 0.01), (end - start) * 0.45);

  const src = ctx.createBufferSource();
  src.buffer = opts.noiseType === 'brown' ? getBrownNoiseBuffer(ctx) : getWhiteNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(safeFreq(opts.startFreq), start);
  filter.frequency.exponentialRampToValueAtTime(safeFreq(opts.endFreq), end);
  if (opts.q !== undefined && Number.isFinite(opts.q) && opts.q > 0) {
    filter.Q.setValueAtTime(opts.q, start);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(MIN_EXP_GAIN, start);
  gain.gain.linearRampToValueAtTime(safeGain(opts.peakGain), start + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, end);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  src.start(start);
  src.stop(end + 0.03);
}

function playTone(
  ctx: AudioContext,
  out: AudioNode,
  opts: {
    startTime: number;
    duration: number;
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    peakGain: number;
    attack?: number;
    detune?: number;
  },
): void {
  const start = Math.max(ctx.currentTime, opts.startTime);
  const end = safeEndTime(start, opts.duration);
  const attack = Math.min(Math.max(0.004, opts.attack ?? 0.008), (end - start) * 0.45);

  const osc = ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(safeFreq(opts.startFreq), start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(safeFreq(opts.endFreq), end);
  }
  if (opts.detune !== undefined && Number.isFinite(opts.detune)) {
    osc.detune.setValueAtTime(opts.detune, start);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(MIN_EXP_GAIN, start);
  gain.gain.linearRampToValueAtTime(safeGain(opts.peakGain), start + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, end);

  osc.connect(gain);
  gain.connect(out);

  osc.start(start);
  osc.stop(end + 0.03);
}

/**
 * Ensures AudioContext is 'running' before scheduling Web Audio nodes.
 * If suspended, awaits ctx.resume() first; if still blocked or errored, falls back to HTML5 WAV.
 */
function runWithAudio(
  stage: string,
  fallbackKind: FallbackToneKind,
  scheduleNodes: (ctx: AudioContext, out: AudioNode, now: number) => void,
): Promise<DuelAudioDiagnostics> {
  configureAudioSession();
  const engine = ensureAudioEngine();
  if (!engine) {
    playFallbackWav(fallbackKind);
    return Promise.resolve(getDuelAudioDiagnostics());
  }

  const { ctx, out } = engine;

  const invokeSafe = () => {
    try {
      scheduleNodes(ctx, out, ctx.currentTime);
      lastPlaybackMode = 'webaudio';
      lastAudioError = null;
    } catch (err) {
      recordAudioError(stage, err);
      playFallbackWav(fallbackKind);
    }
    return getDuelAudioDiagnostics();
  };

  if (ctx.state === 'running') {
    return Promise.resolve(invokeSafe());
  }

  return ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running') {
        return invokeSafe();
      }
      recordAudioError(stage, `AudioContext vẫn ở trạng thái "${ctx.state}" sau khi resume`);
      playFallbackWav(fallbackKind);
      return getDuelAudioDiagnostics();
    })
    .catch((err) => {
      recordAudioError(`${stage}:resume`, err);
      playFallbackWav(fallbackKind);
      return getDuelAudioDiagnostics();
    });
}

/**
 * Returns live diagnostic information about the audio engine.
 */
export function getDuelAudioDiagnostics(): DuelAudioDiagnostics {
  const supported =
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext);
  return {
    state: sharedCtx ? sharedCtx.state : 'uninitialized',
    supported,
    lastError: lastAudioError,
    playbackMode: lastPlaybackMode,
  };
}

/**
 * Call synchronously inside user click/pointerdown handlers to force-unlock
 * audio hardware on Android Chrome, iOS Safari, and desktop browsers.
 */
export function unlockDuelAudio(): void {
  configureAudioSession();
  const engine = ensureAudioEngine();
  if (!engine) return;
  const { ctx } = engine;

  try {
    if (ctx.state !== 'running') {
      void ctx.resume().catch((err) => {
        recordAudioError('unlock:resume', err);
      });
    }

    // 1-sample silent AudioBuffer unlock for iOS Safari / Android Chrome
    const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const silentSource = ctx.createBufferSource();
    silentSource.buffer = silentBuffer;
    silentSource.connect(ctx.destination);
    silentSource.start(0);

    // Secondary ultra-quiet 20ms oscillator wake-up (never passes 0 to exponentialRamp)
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0002, now);
    g.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, now + 0.02);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.025);

    // One-time silent HTML5 <audio> pulse helps switch iOS Safari into active media playback mode
    if (!htmlUnlockAttempted && typeof Audio !== 'undefined') {
      htmlUnlockAttempted = true;
      try {
        const silentHtml = new Audio(getFallbackWavDataUri('silent'));
        silentHtml.volume = 0.01;
        const p = silentHtml.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Non-fatal on browsers without HTML unlock need
          });
        }
      } catch {
        // Non-fatal
      }
    }
  } catch (err) {
    recordAudioError('unlock', err);
  }
}

/**
 * Self-test sound: loud, unmistakable 2-note chime (523Hz -> 784Hz over 0.35s) + sword whoosh.
 * Returns diagnostics after attempting playback (automatically uses WAV fallback if blocked).
 */
export function playAudioSelfTest(): Promise<DuelAudioDiagnostics> {
  unlockDuelAudio();
  return runWithAudio('selfTest', 'test', (ctx, out, now) => {
    // Note 1: C5 (523.25Hz)
    playTone(ctx, out, {
      startTime: now,
      duration: 0.22,
      type: 'triangle',
      startFreq: 523.25,
      peakGain: 0.42,
      attack: 0.006,
    });
    playTone(ctx, out, {
      startTime: now,
      duration: 0.2,
      type: 'sine',
      startFreq: 1046.5,
      peakGain: 0.2,
      attack: 0.005,
    });

    // Note 2: G5 (783.99Hz) -> total chime span 0.35s+
    playTone(ctx, out, {
      startTime: now + 0.14,
      duration: 0.34,
      type: 'triangle',
      startFreq: 783.99,
      peakGain: 0.46,
      attack: 0.006,
    });
    playTone(ctx, out, {
      startTime: now + 0.14,
      duration: 0.3,
      type: 'sine',
      startFreq: 1567.98,
      peakGain: 0.22,
      attack: 0.005,
    });

    // Crisp sword whoosh accompaniment
    playNoiseBurst(ctx, out, {
      startTime: now + 0.05,
      duration: 0.26,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 450,
      q: 2.0,
      peakGain: 0.5,
      attack: 0.01,
    });
  });
}

/**
 * 1) Tiếng chạm ngọc/nút gọn sắc khi chọn Boss hoặc bấm đáp án (>= 140ms).
 */
export function playUiClick(): void {
  void runWithAudio('uiClick', 'click', (ctx, out, now) => {
    playTone(ctx, out, {
      startTime: now,
      duration: 0.14,
      type: 'sine',
      startFreq: 1280,
      endFreq: 920,
      peakGain: 0.36,
      attack: 0.004,
    });
    playTone(ctx, out, {
      startTime: now,
      duration: 0.12,
      type: 'triangle',
      startFreq: 2560,
      endFreq: 1920,
      peakGain: 0.18,
      attack: 0.004,
    });
  });
}

/**
 * 2) Tiếng vút kiếm (bandpass noise 2400Hz -> 450Hz + âm kim loại nhẹ 900Hz -> 300Hz).
 */
export function playSwordSlash(): void {
  void runWithAudio('swordSlash', 'slash', (ctx, out, now) => {
    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.24,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 450,
      q: 2.0,
      peakGain: 0.62,
      attack: 0.008,
    });

    playTone(ctx, out, {
      startTime: now,
      duration: 0.22,
      type: 'triangle',
      startFreq: 900,
      endFreq: 300,
      peakGain: 0.38,
      attack: 0.006,
    });

    playTone(ctx, out, {
      startTime: now + 0.012,
      duration: 0.19,
      type: 'sine',
      startFreq: 1850,
      endFreq: 680,
      peakGain: 0.2,
      attack: 0.005,
    });
  });
}

/**
 * 3) Thuấn Sát (< 1.8s) — kiếm ngân sắc lạnh kéo dài (1760Hz & 2637Hz detuned + gió mạnh + chém giòn).
 */
export function playFastKill(): void {
  void runWithAudio('fastKill', 'slash', (ctx, out, now) => {
    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.28,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 3600,
      endFreq: 380,
      q: 1.8,
      peakGain: 0.68,
      attack: 0.006,
    });

    playTone(ctx, out, {
      startTime: now,
      duration: 0.18,
      type: 'sawtooth',
      startFreq: 1120,
      endFreq: 220,
      peakGain: 0.26,
      attack: 0.004,
    });

    playTone(ctx, out, {
      startTime: now + 0.015,
      duration: 0.56,
      type: 'sine',
      startFreq: 1760,
      endFreq: 1742,
      detune: -9,
      peakGain: 0.34,
      attack: 0.008,
    });
    playTone(ctx, out, {
      startTime: now + 0.015,
      duration: 0.5,
      type: 'triangle',
      startFreq: 2637,
      endFreq: 2615,
      detune: 11,
      peakGain: 0.24,
      attack: 0.008,
    });

    playTone(ctx, out, {
      startTime: now,
      duration: 0.19,
      type: 'sine',
      startFreq: 165,
      endFreq: 55,
      peakGain: 0.42,
      attack: 0.005,
    });
  });
}

function synthesizeThunderStrike(
  ctx: AudioContext,
  out: AudioNode,
  now: number,
  intensity = 1.0,
): void {
  playNoiseBurst(ctx, out, {
    startTime: now,
    duration: 0.65,
    noiseType: 'white',
    filterType: 'lowpass',
    startFreq: 1200,
    endFreq: 90,
    q: 1.1,
    peakGain: Math.min(0.9, 0.72 * intensity),
    attack: 0.008,
  });

  playTone(ctx, out, {
    startTime: now,
    duration: 0.45,
    type: 'sine',
    startFreq: 135,
    endFreq: 34,
    peakGain: Math.min(0.7, 0.55 * intensity),
    attack: 0.006,
  });

  const crackleTimes = [0, 0.04, 0.095, 0.16];
  crackleTimes.forEach((offset, idx) => {
    playNoiseBurst(ctx, out, {
      startTime: now + offset,
      duration: 0.12,
      noiseType: 'white',
      filterType: 'highpass',
      startFreq: 3200 + idx * 500,
      endFreq: 1800,
      q: 1.5,
      peakGain: Math.min(0.6, (0.46 - idx * 0.06) * intensity),
      attack: 0.004,
    });
    playTone(ctx, out, {
      startTime: now + offset,
      duration: 0.12,
      type: 'sawtooth',
      startFreq: 2400 - idx * 240,
      endFreq: 520,
      peakGain: Math.min(0.32, 0.24 * intensity),
      attack: 0.004,
    });
  });
}

/**
 * 4) Tuyệt kỹ theo mốc Combo:
 * - >= 10 (Căn Ba Đại Trận): Chuông ngân trầm hùng + hợp âm ngũ cung rực sáng
 * - >= 5  (Cửu Tiêu Thần Lôi): Tiếng sét đánh rền vang (LPF 1200Hz -> 90Hz, 0.65s) + nẹt điện cao tần
 * - >= 3  (Ngự Kiếm Thuật): 3 tiếng phi kiếm vút cách nhau 70ms + hợp âm ngũ cung tăng dần
 */
export function playComboSkill(combo: number): void {
  void runWithAudio('comboSkill', 'slash', (ctx, out, now) => {
    if (combo >= 10) {
      const bellPartials = [
        { freq: 196.0, gain: 0.48, dur: 1.2 },
        { freq: 392.0, gain: 0.3, dur: 1.0 },
        { freq: 587.33, gain: 0.24, dur: 0.88 },
        { freq: 932.33, gain: 0.14, dur: 0.62 },
      ];
      bellPartials.forEach((p) => {
        playTone(ctx, out, {
          startTime: now,
          duration: p.dur,
          type: 'sine',
          startFreq: p.freq,
          peakGain: p.gain,
          attack: 0.008,
        });
      });

      const chord = [523.25, 659.25, 783.99, 880.0, 1046.5];
      chord.forEach((freq, idx) => {
        const t = now + 0.04 + idx * 0.045;
        playTone(ctx, out, {
          startTime: t,
          duration: 0.72,
          type: 'triangle',
          startFreq: freq,
          peakGain: 0.26,
          attack: 0.008,
        });
        playTone(ctx, out, {
          startTime: t,
          duration: 0.56,
          type: 'sine',
          startFreq: freq * 2,
          peakGain: 0.12,
          attack: 0.006,
        });
      });

      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.45,
        noiseType: 'white',
        filterType: 'bandpass',
        startFreq: 900,
        endFreq: 2800,
        q: 1.6,
        peakGain: 0.4,
        attack: 0.03,
      });
      return;
    }

    if (combo >= 5) {
      synthesizeThunderStrike(ctx, out, now, 1.0);
      return;
    }

    if (combo >= 3) {
      const pentatonic = [523.25, 659.25, 783.99];
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.07;
        playNoiseBurst(ctx, out, {
          startTime: t,
          duration: 0.2,
          noiseType: 'white',
          filterType: 'bandpass',
          startFreq: 2200 + i * 350,
          endFreq: 480 + i * 80,
          q: 2.2,
          peakGain: 0.48,
          attack: 0.006,
        });
        playTone(ctx, out, {
          startTime: t,
          duration: 0.3,
          type: 'triangle',
          startFreq: pentatonic[i],
          peakGain: 0.3,
          attack: 0.006,
        });
        playTone(ctx, out, {
          startTime: t,
          duration: 0.24,
          type: 'sine',
          startFreq: pentatonic[i] * 2,
          peakGain: 0.14,
          attack: 0.005,
        });
      }
      return;
    }

    // Fallback for combo < 3
    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.22,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 450,
      q: 2.0,
      peakGain: 0.56,
      attack: 0.008,
    });
    playTone(ctx, out, {
      startTime: now,
      duration: 0.2,
      type: 'triangle',
      startFreq: 900,
      endFreq: 300,
      peakGain: 0.34,
      attack: 0.006,
    });
  });
}

/**
 * 5) Khi chọn sai — tiếng vỡ ngọc/khiên (nhiều sóng vuông/sine tần số cao rơi ngẫu nhiên + tiếng trầm hụt).
 */
export function playShieldBreak(): void {
  void runWithAudio('shieldBreak', 'miss', (ctx, out, now) => {
    playTone(ctx, out, {
      startTime: now,
      duration: 0.3,
      type: 'sine',
      startFreq: 185,
      endFreq: 52,
      peakGain: 0.48,
      attack: 0.005,
    });

    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.18,
      noiseType: 'white',
      filterType: 'highpass',
      startFreq: 2200,
      endFreq: 1100,
      q: 1.2,
      peakGain: 0.38,
      attack: 0.004,
    });

    const baseShards = [2650, 2120, 1780, 1460, 1180];
    baseShards.forEach((baseFreq, idx) => {
      const jitter = (Math.random() - 0.5) * 240;
      const startF = Math.max(400, baseFreq + jitter);
      const t = now + idx * 0.036 + Math.random() * 0.01;
      playTone(ctx, out, {
        startTime: t,
        duration: 0.15 + Math.random() * 0.06,
        type: idx % 2 === 0 ? 'square' : 'sine',
        startFreq: startF,
        endFreq: startF * 0.55,
        peakGain: idx % 2 === 0 ? 0.14 : 0.24,
        attack: 0.004,
      });
    });
  });
}

/**
 * 6) Tiếng chiêu phân biệt theo từng loại Boss (legacy fallback suppressed when 33-SFX plays).
 */
export function playBossAttack(bossId: string): void {
  if (typeof window !== 'undefined') {
    if (Date.now() - lastBossSkillSfxAt < 180) return;
    if (pendingLegacyBossAttackTimer !== null) {
      window.clearTimeout(pendingLegacyBossAttackTimer);
    }
    pendingLegacyBossAttackTimer = window.setTimeout(() => {
      pendingLegacyBossAttackTimer = null;
      if (Date.now() - lastBossSkillSfxAt < 180) return;
      playBossAttackLegacy(bossId);
    }, 45);
    return;
  }
  playBossAttackLegacy(bossId);
}

function playBossAttackLegacy(bossId: string): void {
  void runWithAudio('bossAttack', 'boss', (ctx, out, now) => {
    if (bossId === 'demon_lord' || bossId === 'giant_ape' || bossId === 'azure_dragon') {
      const dur = 0.58;
      const end = safeEndTime(now, dur);

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(130, now);
      carrier.frequency.exponentialRampToValueAtTime(52, end);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(28, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(22, now);
      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);

      const lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.setValueAtTime(480, now);
      lpFilter.frequency.exponentialRampToValueAtTime(180, end);

      const roarGain = ctx.createGain();
      roarGain.gain.setValueAtTime(MIN_EXP_GAIN, now);
      roarGain.gain.linearRampToValueAtTime(0.5, now + 0.045);
      roarGain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, end);

      carrier.connect(lpFilter);
      lpFilter.connect(roarGain);
      roarGain.connect(out);

      carrier.start(now);
      lfo.start(now);
      carrier.stop(end + 0.03);
      lfo.stop(end + 0.03);

      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.54,
        noiseType: 'brown',
        filterType: 'lowpass',
        startFreq: 400,
        endFreq: 130,
        q: 1.4,
        peakGain: 0.65,
        attack: 0.035,
      });
      return;
    }

    if (bossId === 'sun_wukong') {
      playTone(ctx, out, {
        startTime: now,
        duration: 0.42,
        type: 'sine',
        startFreq: 160,
        endFreq: 38,
        peakGain: 0.68,
        attack: 0.005,
      });
      playTone(ctx, out, {
        startTime: now,
        duration: 0.45,
        type: 'triangle',
        startFreq: 680,
        endFreq: 520,
        peakGain: 0.3,
        attack: 0.004,
      });
      playTone(ctx, out, {
        startTime: now,
        duration: 0.38,
        type: 'sine',
        startFreq: 1480,
        endFreq: 1210,
        peakGain: 0.2,
        attack: 0.004,
      });
      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.26,
        noiseType: 'brown',
        filterType: 'lowpass',
        startFreq: 650,
        endFreq: 120,
        peakGain: 0.52,
        attack: 0.005,
      });
      return;
    }

    if (bossId === 'nine_tailed_fox') {
      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.44,
        noiseType: 'white',
        filterType: 'bandpass',
        startFreq: 1400,
        endFreq: 3800,
        q: 3.2,
        peakGain: 0.5,
        attack: 0.025,
      });
      playTone(ctx, out, {
        startTime: now + 0.02,
        duration: 0.46,
        type: 'sine',
        startFreq: 1975.53,
        endFreq: 2349.32,
        peakGain: 0.28,
        attack: 0.015,
      });
      playTone(ctx, out, {
        startTime: now + 0.06,
        duration: 0.4,
        type: 'triangle',
        startFreq: 2960,
        endFreq: 2637,
        peakGain: 0.18,
        attack: 0.01,
      });
      return;
    }

    if (bossId === 'atomic_kaiju') {
      playTone(ctx, out, {
        startTime: now,
        duration: 0.26,
        type: 'sawtooth',
        startFreq: 190,
        endFreq: 1180,
        peakGain: 0.28,
        attack: 0.02,
      });
      playNoiseBurst(ctx, out, {
        startTime: now + 0.14,
        duration: 0.52,
        noiseType: 'white',
        filterType: 'bandpass',
        startFreq: 2200,
        endFreq: 420,
        q: 1.5,
        peakGain: 0.58,
        attack: 0.02,
      });
      playTone(ctx, out, {
        startTime: now + 0.1,
        duration: 0.58,
        type: 'sawtooth',
        startFreq: 75,
        endFreq: 52,
        peakGain: 0.4,
        attack: 0.03,
      });
      playTone(ctx, out, {
        startTime: now + 0.1,
        duration: 0.58,
        type: 'sine',
        startFreq: 75,
        endFreq: 42,
        peakGain: 0.52,
        attack: 0.025,
      });
      return;
    }

    if (bossId === 'heavenly_tribulation') {
      synthesizeThunderStrike(ctx, out, now, 1.25);
      return;
    }

    // Humanoid bosses (outer_disciple, steward, core_disciple, elder) & fallback
    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.28,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 1800,
      endFreq: 290,
      q: 1.8,
      peakGain: 0.62,
      attack: 0.008,
    });
    playTone(ctx, out, {
      startTime: now,
      duration: 0.25,
      type: 'sawtooth',
      startFreq: 540,
      endFreq: 165,
      peakGain: 0.3,
      attack: 0.006,
    });
    playTone(ctx, out, {
      startTime: now,
      duration: 0.22,
      type: 'sine',
      startFreq: 145,
      endFreq: 58,
      peakGain: 0.42,
      attack: 0.006,
    });
  });
}

/**
 * 7) Chuỗi nốt ngũ cung (C5–D5–E5–G5–A5–C6) kiểu đàn tranh/chuông ngọc chiến thắng.
 */
export function playVictory(): void {
  void runWithAudio('victory', 'victory', (ctx, out, now) => {
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.095;
      const isFinal = idx === notes.length - 1;
      const dur = isFinal ? 0.95 : 0.42;

      playTone(ctx, out, {
        startTime: t,
        duration: dur,
        type: 'triangle',
        startFreq: freq,
        peakGain: isFinal ? 0.4 : 0.3,
        attack: 0.006,
      });
      playTone(ctx, out, {
        startTime: t,
        duration: dur * 0.85,
        type: 'sine',
        startFreq: freq * 2,
        peakGain: isFinal ? 0.22 : 0.15,
        attack: 0.005,
      });
    });

    const chordTime = now + notes.length * 0.095 - 0.04;
    [523.25, 783.99, 1046.5].forEach((freq) => {
      playTone(ctx, out, {
        startTime: chordTime,
        duration: 0.9,
        type: 'sine',
        startFreq: freq,
        peakGain: 0.2,
        attack: 0.015,
      });
    });
  });
}

/**
 * 8) 3 nốt trầm đi xuống tạo cảm giác bại trận.
 */
export function playDefeat(): void {
  void runWithAudio('defeat', 'defeat', (ctx, out, now) => {
    const notes = [293.66, 246.94, 196.0];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.22;
      const isLast = idx === notes.length - 1;
      const dur = isLast ? 0.72 : 0.34;

      playTone(ctx, out, {
        startTime: t,
        duration: dur,
        type: 'triangle',
        startFreq: freq,
        endFreq: isLast ? freq * 0.92 : freq * 0.98,
        peakGain: 0.38,
        attack: 0.012,
      });
      playTone(ctx, out, {
        startTime: t,
        duration: dur,
        type: 'sine',
        startFreq: freq * 0.5,
        endFreq: isLast ? freq * 0.45 : freq * 0.49,
        peakGain: 0.3,
        attack: 0.015,
      });
    });
  });
}

/**
 * 9) Son Goku Transformation Burst (SSJ2 bio-electricity / SSG divine flame / MUI cosmic ultra shimmer).
 */
export function playGokuTransform(form: 'ssj2' | 'ssg' | 'mui'): void {
  void runWithAudio(`gokuTransform:${form}`, 'slash', (ctx, out, now) => {
    if (form === 'ssj2') {
      // Rising Ki power surge
      playTone(ctx, out, {
        startTime: now,
        duration: 0.58,
        type: 'sawtooth',
        startFreq: 110,
        endFreq: 540,
        peakGain: 0.34,
        attack: 0.03,
      });
      playTone(ctx, out, {
        startTime: now,
        duration: 0.52,
        type: 'sine',
        startFreq: 82,
        endFreq: 210,
        peakGain: 0.42,
        attack: 0.02,
      });
      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.62,
        noiseType: 'brown',
        filterType: 'bandpass',
        startFreq: 260,
        endFreq: 1700,
        q: 1.4,
        peakGain: 0.58,
        attack: 0.04,
      });

      // Sharp crackling SSJ2 bio-electricity zaps
      [0.06, 0.16, 0.27, 0.39].forEach((offset, idx) => {
        playNoiseBurst(ctx, out, {
          startTime: now + offset,
          duration: 0.13,
          noiseType: 'white',
          filterType: 'highpass',
          startFreq: 3400 + idx * 450,
          endFreq: 2000,
          q: 1.6,
          peakGain: 0.42,
          attack: 0.004,
        });
        playTone(ctx, out, {
          startTime: now + offset,
          duration: 0.12,
          type: 'sawtooth',
          startFreq: 2600 - idx * 240,
          endFreq: 680,
          peakGain: 0.22,
          attack: 0.004,
        });
      });
      return;
    }

    if (form === 'ssg') {
      // Blazing divine fire ignition whoosh
      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.68,
        noiseType: 'brown',
        filterType: 'bandpass',
        startFreq: 220,
        endFreq: 1900,
        q: 1.2,
        peakGain: 0.66,
        attack: 0.035,
      });
      playNoiseBurst(ctx, out, {
        startTime: now + 0.04,
        duration: 0.56,
        noiseType: 'white',
        filterType: 'bandpass',
        startFreq: 650,
        endFreq: 2600,
        q: 1.8,
        peakGain: 0.46,
        attack: 0.03,
      });
      playTone(ctx, out, {
        startTime: now,
        duration: 0.48,
        type: 'sine',
        startFreq: 120,
        endFreq: 280,
        peakGain: 0.44,
        attack: 0.025,
      });
      // Radiant golden star-sparkle divine chord
      [523.25, 783.99, 1046.5, 1567.98].forEach((freq, idx) => {
        playTone(ctx, out, {
          startTime: now + 0.06 + idx * 0.055,
          duration: 0.54,
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 1.015,
          peakGain: 0.24,
          attack: 0.01,
        });
      });
      return;
    }

    // Mastered Ultra Instinct (MUI): Cosmic gravity drop + ethereal ultrasonic harmonic resonance
    playTone(ctx, out, {
      startTime: now,
      duration: 0.72,
      type: 'sine',
      startFreq: 150,
      endFreq: 44,
      peakGain: 0.54,
      attack: 0.018,
    });
    playNoiseBurst(ctx, out, {
      startTime: now,
      duration: 0.74,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 1100,
      endFreq: 4200,
      q: 2.8,
      peakGain: 0.46,
      attack: 0.04,
    });
    const muiChoir = [
      { freq: 880, detune: -8, gain: 0.28 },
      { freq: 1318.51, detune: 7, gain: 0.24 },
      { freq: 1760, detune: -11, gain: 0.22 },
      { freq: 2637.02, detune: 12, gain: 0.18 },
    ];
    muiChoir.forEach((p, idx) => {
      playTone(ctx, out, {
        startTime: now + 0.03 + idx * 0.035,
        duration: 0.78,
        type: idx % 2 === 0 ? 'sine' : 'triangle',
        startFreq: p.freq,
        endFreq: p.freq * 1.03,
        detune: p.detune,
        peakGain: p.gain,
        attack: 0.025,
      });
    });
  });
}

/**
 * 10) Son Goku Skill SFX (Kamehameha / Super Kamehameha / God Kamehameha / Ultra Instinct Blast).
 */
export function playGokuSkill(
  form: 'base' | 'ssj2' | 'ssg' | 'mui',
  isFastKill: boolean,
  skillId?: string,
): void {
  void runWithAudio(`gokuSkill:${skillId ?? form}`, 'slash', (ctx, out, now) => {
    const level = form === 'mui' ? 3 : form === 'ssg' ? 2 : form === 'ssj2' ? 1 : 0;
    const boost = isFastKill ? 1.18 : 1.0;

    // Signature lightweight SFX per velocity-driven skill
    if (skillId === 'ssj2_dragon_fist') {
      // Roaring golden dragon sweep + deep punch thump
      playNoiseBurst(ctx, out, {
        startTime: now,
        duration: 0.44,
        noiseType: 'brown',
        filterType: 'bandpass',
        startFreq: 320,
        endFreq: 1450,
        q: 1.8,
        peakGain: 0.72,
        attack: 0.02,
      });
      playTone(ctx, out, {
        startTime: now + 0.04,
        duration: 0.38,
        type: 'sawtooth',
        startFreq: 196,
        endFreq: 587.33,
        peakGain: 0.36,
        attack: 0.015,
      });
      playTone(ctx, out, {
        startTime: now + 0.08,
        duration: 0.32,
        type: 'sine',
        startFreq: 165,
        endFreq: 40,
        peakGain: 0.62,
        attack: 0.008,
      });
      return;
    }

    if (skillId === 'ssj2_spirit_bomb') {
      // Rising cosmic gather -> resonant bass drop slam!
      playTone(ctx, out, {
        startTime: now,
        duration: 0.28,
        type: 'sine',
        startFreq: 220,
        endFreq: 880,
        peakGain: 0.3,
        attack: 0.03,
      });
      playTone(ctx, out, {
        startTime: now + 0.24,
        duration: 0.48,
        type: 'sine',
        startFreq: 185,
        endFreq: 34,
        peakGain: 0.72,
        attack: 0.01,
      });
      playNoiseBurst(ctx, out, {
        startTime: now + 0.25,
        duration: 0.42,
        noiseType: 'white',
        filterType: 'lowpass',
        startFreq: 2400,
        endFreq: 240,
        q: 1.1,
        peakGain: 0.68,
        attack: 0.012,
      });
      return;
    }

    if (skillId === 'ssg_god_bind') {
      // Crystalline harmonic ring lock chime
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        playTone(ctx, out, {
          startTime: now + idx * 0.045,
          duration: 0.42,
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 1.06,
          peakGain: 0.22,
          attack: 0.01,
        });
      });
      playTone(ctx, out, {
        startTime: now + 0.14,
        duration: 0.28,
        type: 'sine',
        startFreq: 150,
        endFreq: 48,
        peakGain: 0.44,
        attack: 0.01,
      });
      return;
    }

    if (
      skillId === 'base_melee' ||
      skillId === 'ssg_flaming_rush' ||
      skillId === 'mui_shockwave_barrage'
    ) {
      // Crisp rapid punch whoosh burst barrage
      const hits = skillId === 'base_melee' ? 3 : 4;
      for (let i = 0; i < hits; i++) {
        const at = now + i * 0.068;
        playNoiseBurst(ctx, out, {
          startTime: at,
          duration: 0.09,
          noiseType: skillId === 'ssg_flaming_rush' ? 'brown' : 'white',
          filterType: 'bandpass',
          startFreq: 1800 + level * 420,
          endFreq: 520,
          q: 1.6,
          peakGain: 0.42 + level * 0.05,
          attack: 0.005,
        });
        playTone(ctx, out, {
          startTime: at,
          duration: 0.08,
          type: 'sine',
          startFreq: 180 + i * 18,
          endFreq: 58,
          peakGain: 0.36,
          attack: 0.004,
        });
      }
      return;
    }

    if (skillId === 'ssj2_it_strike') {
      // Crisp teleport blink snap + flying kick impact
      playTone(ctx, out, {
        startTime: now,
        duration: 0.09,
        type: 'sine',
        startFreq: 1560,
        endFreq: 520,
        peakGain: 0.3,
        attack: 0.004,
      });
      playTone(ctx, out, {
        startTime: now + 0.06,
        duration: 0.24,
        type: 'sine',
        startFreq: 175,
        endFreq: 46,
        peakGain: 0.56,
        attack: 0.006,
      });
      return;
    }

    if (skillId === 'mui_autonomous_counter') {
      // Silky dodge shimmer + crisp palm blast
      playTone(ctx, out, {
        startTime: now,
        duration: 0.14,
        type: 'sine',
        startFreq: 1320,
        endFreq: 2093,
        peakGain: 0.22,
        attack: 0.008,
      });
      playNoiseBurst(ctx, out, {
        startTime: now + 0.08,
        duration: 0.26,
        noiseType: 'white',
        filterType: 'bandpass',
        startFreq: 2800,
        endFreq: 640,
        q: 1.5,
        peakGain: 0.56,
        attack: 0.008,
      });
      return;
    }

    // Default / Beam skills (Kamehameha, Super, Limitbreaker, Supreme)
    const isSupreme = skillId === 'mui_supreme_kame';
    const isLimitbreaker = skillId === 'ssg_limitbreaker_kame';

    // 1. Compact Ki Charge Swell (0..85ms)
    playTone(ctx, out, {
      startTime: now,
      duration: isSupreme ? 0.2 : 0.14,
      type: 'sine',
      startFreq: 260 + level * 95,
      endFreq: 760 + level * 260,
      peakGain: Math.min(0.48, (0.24 + level * 0.04) * boost),
      attack: 0.015,
    });

    // 2. Kamehameha Beam Release Surge
    const fireAt = now + 0.065;
    const beamDur =
      (0.28 + level * 0.075 + (isFastKill ? 0.06 : 0)) * (isSupreme ? 1.25 : 1);

    playNoiseBurst(ctx, out, {
      startTime: fireAt,
      duration: beamDur,
      noiseType: 'white',
      filterType: 'bandpass',
      startFreq: 2200 + level * 520,
      endFreq: 380 + level * 90,
      q: 1.5,
      peakGain: Math.min(0.84, (0.52 + level * 0.07) * boost),
      attack: 0.014,
    });

    playTone(ctx, out, {
      startTime: fireAt,
      duration: beamDur,
      type: 'sawtooth',
      startFreq: 420 + level * 115,
      endFreq: 115 + level * 18,
      peakGain: Math.min(0.5, (0.28 + level * 0.05) * boost),
      attack: 0.01,
    });

    // Punchy sub-bass impact foundation
    playTone(ctx, out, {
      startTime: fireAt,
      duration: Math.max(0.24, beamDur * 0.85),
      type: 'sine',
      startFreq: 155 + level * 15,
      endFreq: isSupreme ? 32 : 42,
      peakGain: Math.min(0.72, (0.42 + level * 0.06) * boost),
      attack: 0.008,
    });

    if (form === 'ssj2') {
      playNoiseBurst(ctx, out, {
        startTime: fireAt + 0.03,
        duration: 0.16,
        noiseType: 'white',
        filterType: 'highpass',
        startFreq: 3200,
        endFreq: 1900,
        q: 1.6,
        peakGain: 0.36,
        attack: 0.005,
      });
    } else if (form === 'ssg' || isLimitbreaker) {
      playNoiseBurst(ctx, out, {
        startTime: fireAt,
        duration: beamDur,
        noiseType: 'brown',
        filterType: 'lowpass',
        startFreq: 1050,
        endFreq: 240,
        q: 1.2,
        peakGain: isLimitbreaker ? 0.68 : 0.56,
        attack: 0.02,
      });
      playTone(ctx, out, {
        startTime: fireAt + 0.02,
        duration: 0.38,
        type: 'triangle',
        startFreq: 1046.5,
        endFreq: 1318.5,
        peakGain: 0.24,
        attack: 0.01,
      });
    } else if (form === 'mui' || isSupreme) {
      playTone(ctx, out, {
        startTime: fireAt,
        duration: isSupreme ? 0.64 : 0.48,
        type: 'sine',
        startFreq: 1760,
        endFreq: 2349.32,
        detune: -7,
        peakGain: isSupreme ? 0.32 : 0.28,
        attack: 0.012,
      });
      playTone(ctx, out, {
        startTime: fireAt + 0.02,
        duration: isSupreme ? 0.58 : 0.44,
        type: 'triangle',
        startFreq: 2637.02,
        endFreq: 2093,
        detune: 9,
        peakGain: 0.22,
        attack: 0.012,
      });
    }
  });
}

/**
 * 11) Complete 33-SFX Boss Skill Synthesizer (11 Bosses × 3 skills)
 * Reuses the exact singleton AudioContext and DynamicsCompressorNode.
 */
export function playDuelBossSkill(
  bossId: string,
  skillIndex: 0 | 1 | 2,
  soundEnabled = true,
): void {
  if (!soundEnabled) return;
  lastBossSkillSfxAt = Date.now();
  if (pendingLegacyBossAttackTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingLegacyBossAttackTimer);
    pendingLegacyBossAttackTimer = null;
  }
  void runWithAudio(`bossSkill:${bossId}:${skillIndex}`, 'boss', (ctx, out) => {
    playBossSkillSfx(ctx, out, bossId, skillIndex);
  });
}

