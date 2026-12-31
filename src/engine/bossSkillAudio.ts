/**
 * Pure Web Audio API 33-SFX Synthesizer for Đấu Trường Tu Tiên 2D
 * 11 Bosses × 3 Signature Skills (0.35s – 1.1s each)
 *
 * Guarantees:
 * - NEVER creates a new AudioContext; always receives (ctx, destination) from duelAudio.ts.
 * - Reuses a single cached white noise buffer & single cached pink noise buffer per sampleRate.
 * - Every individual gain node is strictly capped <= 0.32 and ramps exponentially to 0.001 before stop().
 * - Safe bossId normalization & fallback so no boss skill is ever silent.
 */

const MIN_GAIN = 0.001;
const MAX_NODE_GAIN = 0.32;

let cachedWhite: AudioBuffer | null = null;
let cachedPink: AudioBuffer | null = null;

function clampGain(v: number): number {
  if (!Number.isFinite(v) || v <= MIN_GAIN) return MIN_GAIN;
  return Math.min(MAX_NODE_GAIN, v);
}

function clampFreq(v: number): number {
  if (!Number.isFinite(v) || v < 20) return 20;
  return Math.min(20000, v);
}

function getWhiteNoise(ctx: AudioContext): AudioBuffer {
  if (cachedWhite && cachedWhite.sampleRate === ctx.sampleRate) {
    return cachedWhite;
  }
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.4));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedWhite = buf;
  return buf;
}

function getPinkNoise(ctx: AudioContext): AudioBuffer {
  if (cachedPink && cachedPink.sampleRate === ctx.sampleRate) {
    return cachedPink;
  }
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.4));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  cachedPink = buf;
  return buf;
}

interface NoiseOpts {
  startTime: number;
  duration: number;
  pink?: boolean;
  filterType: BiquadFilterType;
  startFreq: number;
  endFreq: number;
  q?: number;
  peakGain: number;
  attack?: number;
  lfoFreq?: number;
  lfoDepth?: number;
}

function playNoise(
  ctx: AudioContext,
  dest: AudioNode,
  opts: NoiseOpts,
): void {
  const start = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(0.03, opts.duration);
  const end = start + dur;
  const attack = Math.min(Math.max(0.004, opts.attack ?? 0.01), dur * 0.4);

  const src = ctx.createBufferSource();
  src.buffer = opts.pink ? getPinkNoise(ctx) : getWhiteNoise(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(clampFreq(opts.startFreq), start);
  filter.frequency.exponentialRampToValueAtTime(clampFreq(opts.endFreq), end);
  if (opts.q !== undefined && opts.q > 0) {
    filter.Q.setValueAtTime(opts.q, start);
  }

  let lfo: OscillatorNode | null = null;
  if (opts.lfoFreq && opts.lfoDepth) {
    lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(opts.lfoFreq, start);
    const lfoG = ctx.createGain();
    lfoG.gain.setValueAtTime(opts.lfoDepth, start);
    lfo.connect(lfoG);
    lfoG.connect(filter.frequency);
    lfo.start(start);
    lfo.stop(end + 0.02);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(MIN_GAIN, start);
  gain.gain.linearRampToValueAtTime(clampGain(opts.peakGain), start + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  src.start(start);
  src.stop(end + 0.02);
}

interface ToneOpts {
  startTime: number;
  duration: number;
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  midFreq?: number;
  peakGain: number;
  attack?: number;
  detune?: number;
  filterFreq?: number;
  filterEndFreq?: number;
  lfoFreq?: number;
  lfoDepth?: number;
}

function playTone(ctx: AudioContext, dest: AudioNode, opts: ToneOpts): void {
  const start = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(0.03, opts.duration);
  const end = start + dur;
  const attack = Math.min(Math.max(0.004, opts.attack ?? 0.008), dur * 0.4);

  const osc = ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(clampFreq(opts.startFreq), start);
  if (opts.midFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      clampFreq(opts.midFreq),
      start + dur * 0.45,
    );
    osc.frequency.exponentialRampToValueAtTime(
      clampFreq(opts.endFreq ?? opts.startFreq),
      end,
    );
  } else if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(clampFreq(opts.endFreq), end);
  }
  if (opts.detune !== undefined) {
    osc.detune.setValueAtTime(opts.detune, start);
  }

  let lfo: OscillatorNode | null = null;
  if (opts.lfoFreq && opts.lfoDepth) {
    lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(opts.lfoFreq, start);
    const lfoG = ctx.createGain();
    lfoG.gain.setValueAtTime(opts.lfoDepth, start);
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    lfo.start(start);
    lfo.stop(end + 0.02);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(MIN_GAIN, start);
  gain.gain.linearRampToValueAtTime(clampGain(opts.peakGain), start + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);

  if (opts.filterFreq !== undefined) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(clampFreq(opts.filterFreq), start);
    if (opts.filterEndFreq !== undefined) {
      lp.frequency.exponentialRampToValueAtTime(
        clampFreq(opts.filterEndFreq),
        end,
      );
    }
    osc.connect(lp);
    lp.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(dest);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** FM Metallic Bell / Gong / Iron Staff Clang */
function playFmClang(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  duration: number,
  carrierFreq: number,
  modFreq: number,
  modIndex: number,
  peakGain: number,
): void {
  const start = Math.max(ctx.currentTime, startTime);
  const end = start + Math.max(0.05, duration);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(clampFreq(carrierFreq), start);

  const mod = ctx.createOscillator();
  mod.type = 'triangle';
  mod.frequency.setValueAtTime(clampFreq(modFreq), start);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(modIndex, start);
  modGain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);

  const outGain = ctx.createGain();
  outGain.gain.setValueAtTime(MIN_GAIN, start);
  outGain.gain.linearRampToValueAtTime(clampGain(peakGain), start + 0.005);
  outGain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(outGain);
  outGain.connect(dest);

  mod.start(start);
  carrier.start(start);
  mod.stop(end + 0.02);
  carrier.stop(end + 0.02);
}

function normalizeBossId(rawId: string): string {
  const id = (rawId || '').trim().toLowerCase();
  if (id === 'godzilla' || id === 'kaiju') return 'atomic_kaiju';
  if (id === 'wukong' || id === 'monkey_king') return 'sun_wukong';
  if (id === 'fox' || id === 'kitsune') return 'nine_tailed_fox';
  if (id === 'dragon') return 'azure_dragon';
  if (id === 'ape') return 'giant_ape';
  if (id === 'tribulation' || id === 'lightning') return 'heavenly_tribulation';
  return id;
}

/**
 * Plays one of 33 tailored Web Audio SFX (11 bosses × 3 skills) directly through
 * the caller's existing singleton AudioContext and DynamicsCompressorNode.
 */
export function playBossSkillSfx(
  ctx: AudioContext,
  destination: AudioNode,
  rawBossId: string,
  skillIndex: 0 | 1 | 2,
): void {
  const now = ctx.currentTime;
  const bossId = normalizeBossId(rawBossId);

  switch (bossId) {
    /* ==================================================================
     * NHÓM 1 — TU SĨ SƠ & TRUNG CẤP
     * ================================================================== */
    case 'outer_disciple': {
      if (skillIndex === 0) {
        // Thanh Phong Kiếm Khí: wind sweep 1800 -> 600 + light steel slash 900 -> 300
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.36,
          filterType: 'bandpass',
          startFreq: 1800,
          endFreq: 600,
          q: 2.2,
          peakGain: 0.28,
        });
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.32,
          type: 'triangle',
          startFreq: 900,
          endFreq: 300,
          peakGain: 0.24,
        });
      } else if (skillIndex === 1) {
        // Lạc Diệp Liên Trảm: 3 rapid slashes (90ms apart) + rustling leaves highpass
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.09;
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.16,
            type: 'triangle',
            startFreq: 780 + i * 160,
            endFreq: 320 + i * 60,
            peakGain: 0.22,
          });
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.14,
            filterType: 'highpass',
            startFreq: 2400 + i * 350,
            endFreq: 1600,
            peakGain: 0.18,
          });
        }
      } else {
        // Tụ Khí Phá Địch: 150ms charge (250 -> 700Hz) then crisp sword beam
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.16,
          type: 'sine',
          startFreq: 250,
          endFreq: 700,
          peakGain: 0.22,
          attack: 0.02,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.15,
          duration: 0.32,
          filterType: 'bandpass',
          startFreq: 2600,
          endFreq: 620,
          q: 2.4,
          peakGain: 0.28,
        });
        playTone(ctx, destination, {
          startTime: now + 0.15,
          duration: 0.28,
          type: 'sawtooth',
          startFreq: 1200,
          endFreq: 340,
          filterFreq: 2800,
          filterEndFreq: 800,
          peakGain: 0.2,
        });
      }
      return;
    }

    case 'steward': {
      if (skillIndex === 0) {
        // Hỏa Phù Phi Đạn: 4 flying talisman whooshes + small fire crackles
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.085;
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.18,
            pink: true,
            filterType: 'bandpass',
            startFreq: 400,
            endFreq: 1200,
            q: 2.0,
            peakGain: 0.26,
          });
          playNoise(ctx, destination, {
            startTime: t + 0.05,
            duration: 0.08,
            filterType: 'highpass',
            startFreq: 2800,
            endFreq: 1500,
            peakGain: 0.14,
          });
        }
      } else if (skillIndex === 1) {
        // Bát Quái Trấn Áp: Taoist bronze bell chord 220 + 330 + 660Hz (0.7s decay)
        [220, 330, 660].forEach((f, idx) => {
          playTone(ctx, destination, {
            startTime: now + idx * 0.015,
            duration: 0.72,
            type: idx === 1 ? 'triangle' : 'sine',
            startFreq: f,
            peakGain: idx === 0 ? 0.26 : 0.18,
            attack: 0.01,
          });
        });
        playFmClang(ctx, destination, now, 0.55, 440, 660, 120, 0.14);
      } else {
        // Ngũ Lôi Phù Chú: crisp paper snap + yellow thunder burst + sub 90 -> 35Hz
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.06,
          filterType: 'highpass',
          startFreq: 2600,
          endFreq: 1800,
          peakGain: 0.24,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.05,
          duration: 0.52,
          filterType: 'lowpass',
          startFreq: 2200,
          endFreq: 160,
          peakGain: 0.3,
        });
        playTone(ctx, destination, {
          startTime: now + 0.05,
          duration: 0.45,
          type: 'sine',
          startFreq: 90,
          endFreq: 35,
          peakGain: 0.3,
        });
      }
      return;
    }

    case 'core_disciple': {
      if (skillIndex === 0) {
        // Ngự Kiếm Phi Hành: 5 metallic flying swords whistling 2200 -> 900Hz
        for (let i = 0; i < 5; i++) {
          const t = now + i * 0.065;
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.24,
            type: 'sine',
            startFreq: 2200 - i * 110,
            endFreq: 900 - i * 40,
            peakGain: 0.18,
          });
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.14,
            filterType: 'bandpass',
            startFreq: 2600,
            endFreq: 950,
            q: 3.0,
            peakGain: 0.14,
          });
        }
      } else if (skillIndex === 1) {
        // Kim Đan Linh Thuẫn: bright crystal shield chord 523 + 659 + 1046Hz w/ LFO shimmer
        [523.25, 659.25, 1046.5].forEach((f, idx) => {
          playTone(ctx, destination, {
            startTime: now + idx * 0.025,
            duration: 0.62,
            type: 'sine',
            startFreq: f,
            peakGain: 0.18,
            lfoFreq: 5.5 + idx * 0.8,
            lfoDepth: 8,
            attack: 0.02,
          });
        });
      } else {
        // Vạn Kiếm Quy Tông: rapid barrage of 9 swords slamming + heavy thud
        for (let i = 0; i < 9; i++) {
          const t = now + i * 0.048;
          playFmClang(ctx, destination, t, 0.16, 1300 + (i % 3) * 280, 1950, 90, 0.12);
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.07,
            filterType: 'highpass',
            startFreq: 2200,
            endFreq: 900,
            peakGain: 0.12,
          });
        }
        playTone(ctx, destination, {
          startTime: now + 0.42,
          duration: 0.34,
          type: 'sine',
          startFreq: 115,
          endFreq: 34,
          peakGain: 0.3,
        });
      }
      return;
    }

    /* ==================================================================
     * NHÓM 2 — TU SĨ CAO CẤP & THIÊN KIẾP
     * ================================================================== */
    case 'elder': {
      if (skillIndex === 0) {
        // Thiên Cương Chưởng Ấn: descending wind rush + massive sub palm slam 110 -> 32Hz
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.22,
          filterType: 'bandpass',
          startFreq: 1600,
          endFreq: 260,
          q: 1.5,
          peakGain: 0.26,
        });
        playTone(ctx, destination, {
          startTime: now + 0.18,
          duration: 0.48,
          type: 'sine',
          startFreq: 110,
          endFreq: 32,
          peakGain: 0.32,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.18,
          duration: 0.38,
          pink: true,
          filterType: 'lowpass',
          startFreq: 900,
          endFreq: 110,
          peakGain: 0.28,
        });
      } else if (skillIndex === 1) {
        // Thái Cực Âm Dương Trận: LFO-modulated swirling lowpass vortex (6Hz) + mystic drone
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.78,
          pink: true,
          filterType: 'lowpass',
          startFreq: 480,
          endFreq: 320,
          q: 3.5,
          peakGain: 0.28,
          attack: 0.05,
          lfoFreq: 6,
          lfoDepth: 220,
        });
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.76,
          type: 'triangle',
          startFreq: 246.94,
          endFreq: 329.63,
          peakGain: 0.16,
          lfoFreq: 4,
          lfoDepth: 6,
        });
      } else {
        // Nguyên Anh Pháp Tướng: majestic detuned sawtooth beam opening through lowpass (0.8s)
        [-9, 9].forEach((det) => {
          playTone(ctx, destination, {
            startTime: now,
            duration: 0.8,
            type: 'sawtooth',
            startFreq: 196,
            endFreq: 261.63,
            detune: det,
            filterFreq: 320,
            filterEndFreq: 2400,
            peakGain: 0.18,
            attack: 0.06,
          });
        });
        playTone(ctx, destination, {
          startTime: now + 0.05,
          duration: 0.72,
          type: 'sine',
          startFreq: 98,
          endFreq: 48,
          peakGain: 0.26,
        });
      }
      return;
    }

    case 'demon_lord': {
      if (skillIndex === 0) {
        // Huyết Ma Trảo: 3 sharp tearing claw slashes (sawtooth + highpass 2500 -> 700Hz)
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.095;
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.18,
            type: 'sawtooth',
            startFreq: 680 - i * 60,
            endFreq: 140,
            filterFreq: 2600,
            filterEndFreq: 600,
            peakGain: 0.22,
          });
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.18,
            filterType: 'highpass',
            startFreq: 2500,
            endFreq: 700,
            peakGain: 0.24,
          });
        }
      } else if (skillIndex === 1) {
        // Vạn Hồn Phiên: eerie undulating ghost wails (400 <-> 750Hz irregular LFO)
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.78,
          type: 'sine',
          startFreq: 520,
          midFreq: 740,
          endFreq: 410,
          lfoFreq: 7.2,
          lfoDepth: 85,
          peakGain: 0.2,
          attack: 0.04,
        });
        playTone(ctx, destination, {
          startTime: now + 0.08,
          duration: 0.74,
          type: 'triangle',
          startFreq: 410,
          midFreq: 620,
          endFreq: 390,
          lfoFreq: 5.1,
          lfoDepth: 65,
          peakGain: 0.16,
          attack: 0.06,
        });
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.75,
          pink: true,
          filterType: 'bandpass',
          startFreq: 900,
          endFreq: 420,
          q: 3.0,
          peakGain: 0.18,
        });
      } else {
        // Tâm Ma Diệt Thế: dark demonic roar + colossal heavy crescent slash (0.9s)
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.88,
          type: 'sawtooth',
          startFreq: 118,
          endFreq: 44,
          filterFreq: 620,
          filterEndFreq: 140,
          lfoFreq: 24,
          lfoDepth: 16,
          peakGain: 0.26,
          attack: 0.03,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.04,
          duration: 0.82,
          pink: true,
          filterType: 'bandpass',
          startFreq: 1600,
          endFreq: 190,
          q: 1.6,
          peakGain: 0.3,
        });
      }
      return;
    }

    case 'heavenly_tribulation': {
      if (skillIndex === 0) {
        // Lôi Cầu Giáng Thế: 5 crackling lightning orb snaps (800 -> 120Hz)
        for (let i = 0; i < 5; i++) {
          const t = now + i * 0.09;
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.12,
            filterType: 'highpass',
            startFreq: 2800,
            endFreq: 1200,
            peakGain: 0.24,
            attack: 0.004,
          });
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.14,
            type: 'sawtooth',
            startFreq: 800,
            endFreq: 120,
            peakGain: 0.18,
          });
        }
      } else if (skillIndex === 1) {
        // Tử Tiêu Thần Lôi: razor-sharp 5ms sky-rending thunder crack + 0.85s rumble
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.18,
          filterType: 'highpass',
          startFreq: 1600,
          endFreq: 400,
          peakGain: 0.32,
          attack: 0.005,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.02,
          duration: 0.85,
          pink: true,
          filterType: 'lowpass',
          startFreq: 1100,
          endFreq: 75,
          peakGain: 0.3,
          attack: 0.01,
        });
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.56,
          type: 'sine',
          startFreq: 125,
          endFreq: 30,
          peakGain: 0.3,
        });
      } else {
        // Cửu Trọng Diệt Thế Kiếp: 8 relentless heavenly bolts over 0.9s + roaring thunder bed
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.98,
          pink: true,
          filterType: 'lowpass',
          startFreq: 950,
          endFreq: 85,
          peakGain: 0.28,
          attack: 0.015,
        });
        for (let i = 0; i < 8; i++) {
          const t = now + i * 0.105;
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.11,
            filterType: 'highpass',
            startFreq: 2400 + (i % 3) * 400,
            endFreq: 1000,
            peakGain: 0.24,
            attack: 0.004,
          });
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.15,
            type: 'sine',
            startFreq: 115 - (i % 3) * 10,
            endFreq: 34,
            peakGain: 0.22,
          });
        }
      }
      return;
    }

    /* ==================================================================
     * NHÓM 3 — THẦN THÚ THƯỢNG CỔ
     * ================================================================== */
    case 'giant_ape': {
      if (skillIndex === 0) {
        // Chấn Địa Nộ Chùy: colossal sub earth slam 85 -> 28Hz + cracking stone debris
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.52,
          type: 'sine',
          startFreq: 85,
          endFreq: 28,
          peakGain: 0.32,
        });
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.44,
          pink: true,
          filterType: 'lowpass',
          startFreq: 780,
          endFreq: 95,
          peakGain: 0.3,
        });
        for (let r = 0; r < 3; r++) {
          playNoise(ctx, destination, {
            startTime: now + 0.06 + r * 0.09,
            duration: 0.1,
            filterType: 'bandpass',
            startFreq: 1400 - r * 200,
            endFreq: 450,
            peakGain: 0.16,
          });
        }
      } else if (skillIndex === 1) {
        // Cự Thạch Oanh Kích: heavy boulder wind sweep 600 -> 180Hz + crash boom
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.36,
          pink: true,
          filterType: 'lowpass',
          startFreq: 600,
          endFreq: 180,
          peakGain: 0.28,
        });
        playTone(ctx, destination, {
          startTime: now + 0.3,
          duration: 0.38,
          type: 'sine',
          startFreq: 95,
          endFreq: 30,
          peakGain: 0.32,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.3,
          duration: 0.34,
          filterType: 'lowpass',
          startFreq: 1200,
          endFreq: 140,
          peakGain: 0.28,
        });
      } else {
        // Yêu Vương Cuồng Hống: raspy ape roar (130 -> 75Hz sawtooth + 350Hz bandpass noise)
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.72,
          type: 'sawtooth',
          startFreq: 130,
          endFreq: 75,
          lfoFreq: 26,
          lfoDepth: 18,
          filterFreq: 520,
          filterEndFreq: 260,
          peakGain: 0.28,
          attack: 0.03,
        });
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.68,
          pink: true,
          filterType: 'bandpass',
          startFreq: 350,
          endFreq: 260,
          q: 2.2,
          peakGain: 0.28,
          attack: 0.03,
        });
      }
      return;
    }

    case 'nine_tailed_fox': {
      if (skillIndex === 0) {
        // Hồ Hỏa Liên Hoàn: 5 haunting curved sine sweeps (700 -> 1200 -> 500Hz) + flame puffs
        for (let i = 0; i < 5; i++) {
          const t = now + i * 0.085;
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.28,
            type: 'sine',
            startFreq: 700 + (i % 2) * 120,
            midFreq: 1200 + (i % 3) * 90,
            endFreq: 500,
            peakGain: 0.16,
          });
          playNoise(ctx, destination, {
            startTime: t + 0.04,
            duration: 0.12,
            filterType: 'bandpass',
            startFreq: 1600,
            endFreq: 680,
            q: 2.6,
            peakGain: 0.14,
          });
        }
      } else if (skillIndex === 1) {
        // Cửu Vĩ Huyễn Ảnh: 4 silky wind whips + high wind-chime shimmer
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.09;
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.2,
            filterType: 'bandpass',
            startFreq: 2200,
            endFreq: 780,
            q: 3.0,
            peakGain: 0.2,
          });
          playTone(ctx, destination, {
            startTime: t + 0.02,
            duration: 0.26,
            type: 'sine',
            startFreq: 1760 + i * 220,
            peakGain: 0.12,
          });
        }
      } else {
        // Thiên Hồ Mị Hoặc Trận: rising ethereal swell -> blinding harmonic beam
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.26,
          type: 'sine',
          startFreq: 440,
          endFreq: 1320,
          peakGain: 0.2,
          attack: 0.04,
        });
        [1046.5, 1318.5, 1975.5].forEach((f, idx) => {
          playTone(ctx, destination, {
            startTime: now + 0.2,
            duration: 0.65,
            type: idx === 0 ? 'triangle' : 'sine',
            startFreq: f,
            endFreq: f * 1.02,
            lfoFreq: 6,
            lfoDepth: 9,
            peakGain: 0.18,
          });
        });
        playNoise(ctx, destination, {
          startTime: now + 0.2,
          duration: 0.56,
          filterType: 'bandpass',
          startFreq: 2600,
          endFreq: 1400,
          q: 2.2,
          peakGain: 0.22,
        });
      }
      return;
    }

    case 'azure_dragon': {
      if (skillIndex === 0) {
        // Long Trảo Xé Mây: 3 resonant jade wind blades 1400 -> 450Hz
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.1;
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.26,
            filterType: 'bandpass',
            startFreq: 1400 + i * 160,
            endFreq: 450,
            q: 3.4,
            peakGain: 0.28,
          });
        }
      } else if (skillIndex === 1) {
        // Cuồng Phong Bạo Vũ: swirling pink-noise storm w/ slow LFO + 2 thunder snaps
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.85,
          pink: true,
          filterType: 'bandpass',
          startFreq: 520,
          endFreq: 380,
          q: 2.2,
          peakGain: 0.28,
          lfoFreq: 3.4,
          lfoDepth: 240,
        });
        [0.14, 0.46].forEach((off) => {
          playNoise(ctx, destination, {
            startTime: now + off,
            duration: 0.12,
            filterType: 'highpass',
            startFreq: 2600,
            endFreq: 1100,
            peakGain: 0.22,
            attack: 0.004,
          });
        });
      } else {
        // Thanh Long Lôi Tức: dragon formant roar (300 -> 600Hz) into 0.9s electrified breath
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.36,
          type: 'sawtooth',
          startFreq: 145,
          endFreq: 98,
          filterFreq: 300,
          filterEndFreq: 600,
          peakGain: 0.26,
          attack: 0.02,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.12,
          duration: 0.82,
          filterType: 'bandpass',
          startFreq: 1900,
          endFreq: 480,
          q: 1.8,
          peakGain: 0.28,
          attack: 0.025,
        });
        playTone(ctx, destination, {
          startTime: now + 0.14,
          duration: 0.72,
          type: 'sine',
          startFreq: 110,
          endFreq: 46,
          peakGain: 0.26,
        });
      }
      return;
    }

    /* ==================================================================
     * NHÓM 4 — HUYỀN THOẠI & CỰ THÚ
     * ================================================================== */
    case 'sun_wukong': {
      if (skillIndex === 0) {
        // Kim Cô Bổng Phóng Đại: iron swell 180 -> 90Hz + metallic FM "CLANG-BOOM!"
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.24,
          type: 'sawtooth',
          startFreq: 180,
          endFreq: 90,
          filterFreq: 700,
          filterEndFreq: 260,
          peakGain: 0.24,
        });
        playFmClang(ctx, destination, now + 0.2, 0.56, 520, 790, 210, 0.24);
        playTone(ctx, destination, {
          startTime: now + 0.2,
          duration: 0.44,
          type: 'sine',
          startFreq: 120,
          endFreq: 30,
          peakGain: 0.32,
        });
      } else if (skillIndex === 1) {
        // Thất Thập Nhị Biến: gentle blow + 4 playful "poof-whoosh" clone pops
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.14,
          filterType: 'bandpass',
          startFreq: 1800,
          endFreq: 900,
          q: 2.5,
          peakGain: 0.18,
        });
        for (let i = 0; i < 4; i++) {
          const t = now + 0.1 + i * 0.095;
          playTone(ctx, destination, {
            startTime: t,
            duration: 0.14,
            type: 'triangle',
            startFreq: 360 + i * 75,
            midFreq: 760 + i * 90,
            endFreq: 280,
            peakGain: 0.22,
          });
          playNoise(ctx, destination, {
            startTime: t,
            duration: 0.08,
            filterType: 'bandpass',
            startFreq: 1200,
            endFreq: 2400,
            peakGain: 0.14,
          });
        }
      } else {
        // Hỏa Nhãn Kim Tinh & Vòng Lửa: eye flash ping + roaring fire ring + golden bolt
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.22,
          type: 'sine',
          startFreq: 1560,
          endFreq: 2349,
          peakGain: 0.18,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.06,
          duration: 0.54,
          pink: true,
          filterType: 'bandpass',
          startFreq: 550,
          endFreq: 1500,
          q: 1.8,
          peakGain: 0.28,
        });
        playTone(ctx, destination, {
          startTime: now + 0.42,
          duration: 0.4,
          type: 'sine',
          startFreq: 130,
          endFreq: 32,
          peakGain: 0.3,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.42,
          duration: 0.22,
          filterType: 'highpass',
          startFreq: 2200,
          endFreq: 900,
          peakGain: 0.24,
        });
      }
      return;
    }

    case 'atomic_kaiju': {
      if (skillIndex === 0) {
        // Cự Vĩ Hoành Tảo: heavy tail whip lowpass 300 -> 70Hz + ground quake
        playNoise(ctx, destination, {
          startTime: now,
          duration: 0.42,
          pink: true,
          filterType: 'lowpass',
          startFreq: 300,
          endFreq: 70,
          peakGain: 0.32,
        });
        playTone(ctx, destination, {
          startTime: now + 0.14,
          duration: 0.46,
          type: 'sine',
          startFreq: 92,
          endFreq: 28,
          peakGain: 0.32,
        });
      } else if (skillIndex === 1) {
        // Xung Chấn Hạt Nhân: 0.25s electric hum charge -> spherical sub-bass nuclear blast
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.26,
          type: 'sawtooth',
          startFreq: 110,
          endFreq: 680,
          filterFreq: 420,
          filterEndFreq: 2400,
          peakGain: 0.22,
          attack: 0.02,
        });
        playTone(ctx, destination, {
          startTime: now + 0.24,
          duration: 0.64,
          type: 'sine',
          startFreq: 140,
          endFreq: 26,
          peakGain: 0.32,
          attack: 0.006,
        });
        playNoise(ctx, destination, {
          startTime: now + 0.24,
          duration: 0.58,
          pink: true,
          filterType: 'lowpass',
          startFreq: 1800,
          endFreq: 95,
          peakGain: 0.3,
        });
      } else {
        // Hơi Thở Nguyên Tử (Atomic Breath): EXACT 2-PHASE SYNC!
        // Phase 1 (0.00 -> 0.35s): dorsal spines charging hum (90Hz -> 880Hz resonant sweep)
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.35,
          type: 'sawtooth',
          startFreq: 90,
          endFreq: 880,
          filterFreq: 280,
          filterEndFreq: 3200,
          peakGain: 0.24,
          attack: 0.03,
        });
        playTone(ctx, destination, {
          startTime: now,
          duration: 0.35,
          type: 'sine',
          startFreq: 180,
          endFreq: 1320,
          peakGain: 0.14,
          attack: 0.04,
        });

        // Phase 2 (0.35 -> 1.05s): colossal plasma beam roar (sawtooth + sub 60Hz + 900Hz bandpass noise)
        const fireAt = now + 0.35;
        playTone(ctx, destination, {
          startTime: fireAt,
          duration: 0.7,
          type: 'sine',
          startFreq: 68,
          endFreq: 42,
          peakGain: 0.32,
          attack: 0.012,
        });
        playTone(ctx, destination, {
          startTime: fireAt,
          duration: 0.68,
          type: 'sawtooth',
          startFreq: 120,
          endFreq: 74,
          filterFreq: 1400,
          filterEndFreq: 380,
          peakGain: 0.22,
          attack: 0.012,
        });
        playNoise(ctx, destination, {
          startTime: fireAt,
          duration: 0.7,
          filterType: 'bandpass',
          startFreq: 900,
          endFreq: 520,
          q: 1.4,
          peakGain: 0.3,
          attack: 0.015,
        });
      }
      return;
    }

    default: {
      // Safe fallback slash so unknown boss IDs are never silent
      playNoise(ctx, destination, {
        startTime: now,
        duration: 0.28,
        filterType: 'bandpass',
        startFreq: 1600,
        endFreq: 360,
        q: 1.8,
        peakGain: 0.26,
      });
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.24,
        type: 'triangle',
        startFreq: 480,
        endFreq: 160,
        peakGain: 0.22,
      });
    }
  }
}
