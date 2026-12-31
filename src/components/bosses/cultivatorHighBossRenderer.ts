/**
 * Pack 2 Bosses 2D Canvas Renderer (Pure HTML5 Canvas 2D)
 * Strictly follows Goi_2_Boss_TuSi_CaoCap_ThienKiep.pdf:
 * 1. Hộ Pháp Trưởng Lão (elder, Nguyên Anh)
 * 2. Ma Tôn Tâm Ma (demon_lord, Hóa Thần)
 * 3. Cửu Trọng Thiên Lôi (heavenly_tribulation, Độ Kiếp — Tối Thượng)
 *
 * Orientation convention: all bosses stand/hover on the RIGHT and face LEFT (-x).
 * Particle budget strictly capped at <= 60 active particles per boss VFX pool for 60fps mobile.
 */

export type CultivatorHighBossId =
  | 'elder'
  | 'demon_lord'
  | 'heavenly_tribulation';

export interface CultivatorHighSkillMeta {
  name: string;
  accent: string;
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  duration: number;
}

export const CULTIVATOR_HIGH_SKILLS: Record<
  CultivatorHighBossId,
  [CultivatorHighSkillMeta, CultivatorHighSkillMeta, CultivatorHighSkillMeta]
> = {
  elder: [
    {
      name: 'Thiên Cương Chưởng Ấn',
      accent: '#c084fc',
      isRanged: true,
      shakeTime: 0.36,
      shakeMag: 8.4,
      duration: 0.85,
    },
    {
      name: 'Thái Cực Âm Dương Trận',
      accent: '#a855f7',
      isRanged: true,
      shakeTime: 0.32,
      shakeMag: 6.8,
      duration: 0.92,
    },
    {
      name: 'Nguyên Anh Pháp Tướng',
      accent: '#facc15',
      isRanged: true,
      shakeTime: 0.44,
      shakeMag: 9.8,
      duration: 1.0,
    },
  ],
  demon_lord: [
    {
      name: 'Huyết Ma Trảo',
      accent: '#f43f5e',
      isRanged: false,
      shakeTime: 0.34,
      shakeMag: 8.0,
      duration: 0.72,
    },
    {
      name: 'Vạn Hồn Phiên',
      accent: '#c084fc',
      isRanged: true,
      shakeTime: 0.3,
      shakeMag: 6.5,
      duration: 1.05,
    },
    {
      name: 'Tâm Ma Diệt Thế',
      accent: '#e11d48',
      isRanged: false,
      shakeTime: 0.48,
      shakeMag: 10.6,
      duration: 0.92,
    },
  ],
  heavenly_tribulation: [
    {
      name: 'Lôi Cầu Giáng Thế',
      accent: '#fde047',
      isRanged: true,
      shakeTime: 0.36,
      shakeMag: 8.2,
      duration: 0.96,
    },
    {
      name: 'Tử Tiêu Thần Lôi',
      accent: '#d8b4fe',
      isRanged: true,
      shakeTime: 0.44,
      shakeMag: 10.4,
      duration: 0.88,
    },
    {
      name: 'Cửu Trọng Diệt Thế Kiếp',
      accent: '#facc15',
      isRanged: true,
      shakeTime: 0.58,
      shakeMag: 13.0,
      duration: 1.12,
    },
  ],
};

export function isCultivatorHighBoss(
  bossId: string,
): bossId is CultivatorHighBossId {
  return (
    bossId === 'elder' ||
    bossId === 'demon_lord' ||
    bossId === 'heavenly_tribulation'
  );
}

/**
 * Selects boss skill based on HP ratio & attack turn:
 * > 65% HP: cycles 0 -> 1 -> 2
 * 30–65% HP: alternates 1 <-> 2
 * < 30% HP: unleashes ultimate (2)
 */
export function resolveCultivatorHighSkillIndex(
  botHp: number,
  maxBotHp: number,
  attackTurn: number,
): 0 | 1 | 2 {
  const ratio = maxBotHp > 0 ? botHp / maxBotHp : 1;
  if (ratio < 0.3) return 2;
  if (ratio <= 0.65) return attackTurn % 2 === 0 ? 1 : 2;
  return (attackTurn % 3) as 0 | 1 | 2;
}

const MAX_PARTICLES = 60;

interface HighBossParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'rock' | 'ember' | 'wisp';
  rot: number;
  vRot: number;
}

interface BoltPath {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  points: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
  impactX: number;
  impactY: number;
  delay: number;
}

interface LightningOrb {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  arcLift: number;
  delay: number;
  elapsed: number;
  duration: number;
  exploded: boolean;
  radius: number;
}

interface SoulSpirit {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  delay: number;
  elapsed: number;
  duration: number;
  waveAmp: number;
  waveFreq: number;
  phase: number;
  scale: number;
  color: string;
}

interface ActiveHighBossEffect {
  bossId: CultivatorHighBossId;
  skillIndex: 0 | 1 | 2;
  elapsed: number;
  duration: number;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  bossY: number;
  charScale: number;
  canvasWidth: number;
  impactFired: boolean;
  bolts: BoltPath[];
  orbs: LightningOrb[];
  spirits: SoulSpirit[];
}

export interface CultivatorHighBossVfxState {
  activeSkillIndex: 0 | 1 | 2;
  castGlow: number;
  effects: ActiveHighBossEffect[];
  particles: HighBossParticle[];
  calloutText: string;
  calloutColor: string;
  calloutLife: number;
  calloutMaxLife: number;
  skyDim: number;
  skyDimColor: string;
}

export function createCultivatorHighBossVfxState(): CultivatorHighBossVfxState {
  return {
    activeSkillIndex: 0,
    castGlow: 0,
    effects: [],
    particles: [],
    calloutText: '',
    calloutColor: '#c084fc',
    calloutLife: 0,
    calloutMaxLife: 1.15,
    skyDim: 0,
    skyDimColor: '#12051f',
  };
}

export function resetCultivatorHighBossVfxState(
  state: CultivatorHighBossVfxState,
): void {
  state.activeSkillIndex = 0;
  state.castGlow = 0;
  state.effects = [];
  state.particles = [];
  state.calloutText = '';
  state.calloutLife = 0;
  state.skyDim = 0;
}

function pushParticle(
  state: CultivatorHighBossVfxState,
  p: HighBossParticle,
): void {
  if (state.particles.length >= MAX_PARTICLES) {
    state.particles.shift();
  }
  state.particles.push(p);
}

function buildJaggedBolt(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  segments = 9,
  jitter = 18,
): { points: Array<{ x: number; y: number }>; branches: Array<Array<{ x: number; y: number }>> } {
  const points: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
  const branches: Array<Array<{ x: number; y: number }>> = [];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const offset = (Math.random() - 0.5) * 2 * jitter * (0.45 + 0.55 * envelope);
    const px = x0 + dx * t + nx * offset;
    const py = y0 + dy * t + ny * offset;
    points.push({ x: px, y: py });

    if (i > 1 && i < segments - 1 && Math.random() < 0.42 && branches.length < 3) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const bLen = (0.14 + Math.random() * 0.14) * len;
      const bAng = Math.atan2(dy, dx) + side * (0.4 + Math.random() * 0.45);
      const midX = px + Math.cos(bAng) * bLen * 0.5 + (Math.random() - 0.5) * 8;
      const midY = py + Math.sin(bAng) * bLen * 0.5 + (Math.random() - 0.5) * 8;
      const endX = px + Math.cos(bAng) * bLen;
      const endY = py + Math.sin(bAng) * bLen;
      branches.push([
        { x: px, y: py },
        { x: midX, y: midY },
        { x: endX, y: endY },
      ]);
    }
  }
  points.push({ x: x1, y: y1 });
  return { points, branches };
}

export interface TriggerCultivatorHighBossParams {
  bossId: CultivatorHighBossId;
  skillIndex: 0 | 1 | 2;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  bossY?: number;
  charScale: number;
  canvasWidth: number;
}

export function triggerCultivatorHighBossAttack(
  state: CultivatorHighBossVfxState,
  params: TriggerCultivatorHighBossParams,
): {
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  sparkColors: string[];
  skillName: string;
} {
  const meta = CULTIVATOR_HIGH_SKILLS[params.bossId][params.skillIndex];
  state.activeSkillIndex = params.skillIndex;
  state.castGlow = 1.0;
  state.calloutText = meta.name;
  state.calloutColor = meta.accent;
  state.calloutMaxLife = 1.15;
  state.calloutLife = 1.15;

  const bossCenterY =
    params.bossY !== undefined ? params.bossY : params.floorY - 56 * params.charScale;

  const effect: ActiveHighBossEffect = {
    bossId: params.bossId,
    skillIndex: params.skillIndex,
    elapsed: 0,
    duration: meta.duration,
    botBaseX: params.botBaseX,
    playerBaseX: params.playerBaseX,
    floorY: params.floorY,
    midY: params.midY,
    bossY: bossCenterY,
    charScale: params.charScale,
    canvasWidth: params.canvasWidth,
    impactFired: false,
    bolts: [],
    orbs: [],
    spirits: [],
  };

  let sparkColors: string[] = ['#c084fc', '#fde047'];

  if (params.bossId === 'elder') {
    if (params.skillIndex === 0) {
      // Thiên Cương Chưởng Ấn — giant descending purple-gold palm
      sparkColors = ['#c084fc', '#fde047', '#f5d0fe'];
      state.skyDim = Math.max(state.skyDim, 0.2);
      state.skyDimColor = '#1e1036';
    } else if (params.skillIndex === 1) {
      // Thái Cực Âm Dương Trận — swirling Taijitu vortex with purple lightning
      sparkColors = ['#a855f7', '#ffffff', '#d8b4fe'];
      const cx = (params.botBaseX + params.playerBaseX) * 0.5;
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const b = buildJaggedBolt(
          cx + Math.cos(ang) * 44 * params.charScale,
          params.midY + Math.sin(ang) * 20 * params.charScale,
          params.playerBaseX + (Math.random() - 0.5) * 18 * params.charScale,
          params.midY + (Math.random() - 0.5) * 28 * params.charScale,
          6,
          12,
        );
        effect.bolts.push({
          x0: cx,
          y0: params.midY,
          x1: params.playerBaseX,
          y1: params.midY,
          points: b.points,
          branches: b.branches,
          impactX: params.playerBaseX,
          impactY: params.midY,
          delay: i * 0.08,
        });
      }
    } else {
      // Nguyên Anh Pháp Tướng — colossal purple-gold beam
      sparkColors = ['#facc15', '#c084fc', '#fef9c3'];
      state.skyDim = Math.max(state.skyDim, 0.3);
      state.skyDimColor = '#1a0b33';
    }
  } else if (params.bossId === 'demon_lord') {
    if (params.skillIndex === 0) {
      // Huyết Ma Trảo — triple crimson-black claw slashes
      sparkColors = ['#f43f5e', '#9f1239', '#fecdd3'];
    } else if (params.skillIndex === 1) {
      // Vạn Hồn Phiên — swarm of 8 undulating purple-red spirits
      sparkColors = ['#c084fc', '#fb7185', '#f43f5e'];
      state.skyDim = Math.max(state.skyDim, 0.24);
      state.skyDimColor = '#1a0618';
      const count = 8;
      for (let i = 0; i < count; i++) {
        effect.spirits.push({
          startX: params.botBaseX - 18 * params.charScale - (i % 3) * 12 * params.charScale,
          startY: params.floorY - (26 + (i % 4) * 15) * params.charScale,
          targetX: params.playerBaseX - 8 * params.charScale,
          targetY: params.midY + (i - 3.5) * 9 * params.charScale,
          delay: i * 0.06,
          elapsed: 0,
          duration: 0.48 + (i % 2) * 0.08,
          waveAmp: (10 + (i % 3) * 6) * params.charScale,
          waveFreq: 7 + (i % 3) * 1.4,
          phase: i * 0.9,
          scale: (0.78 + (i % 3) * 0.14) * params.charScale,
          color: i % 2 === 0 ? '#e11d48' : '#a855f7',
        });
      }
    } else {
      // Tâm Ma Diệt Thế — colossal black-red crescent slash + crimson sky lightning
      sparkColors = ['#e11d48', '#fecdd3', '#7f1d1d'];
      state.skyDim = Math.max(state.skyDim, 0.36);
      state.skyDimColor = '#1c0309';
      const xs = [
        params.playerBaseX - 14 * params.charScale,
        params.playerBaseX + 34 * params.charScale,
        (params.botBaseX + params.playerBaseX) * 0.56,
      ];
      xs.forEach((tx, idx) => {
        const b = buildJaggedBolt(
          tx + (Math.random() - 0.5) * 32 * params.charScale,
          -12,
          tx,
          params.floorY - 4 * params.charScale,
          8,
          18 * params.charScale,
        );
        effect.bolts.push({
          x0: tx,
          y0: -12,
          x1: tx,
          y1: params.floorY,
          points: b.points,
          branches: b.branches,
          impactX: tx,
          impactY: params.floorY - 4 * params.charScale,
          delay: idx * 0.055,
        });
      });
    }
  } else {
    // heavenly_tribulation
    if (params.skillIndex === 0) {
      // Lôi Cầu Giáng Thế — 6 lightning orbs streaking across arena
      sparkColors = ['#fde047', '#c084fc', '#fef08a'];
      state.skyDim = Math.max(state.skyDim, 0.22);
      state.skyDimColor = '#130728';
      const orbCount = 6;
      for (let i = 0; i < orbCount; i++) {
        const spreadX =
          params.playerBaseX - 28 * params.charScale + i * 28 * params.charScale;
        const clampedX = Math.max(
          26,
          Math.min(params.botBaseX - 36 * params.charScale, spreadX),
        );
        effect.orbs.push({
          startX: params.botBaseX - 26 * params.charScale,
          startY: bossCenterY + 6 * params.charScale,
          targetX: clampedX,
          targetY:
            i === 2
              ? params.midY
              : params.floorY - (8 + (i % 3) * 18) * params.charScale,
          arcLift: (26 + (i % 3) * 20) * params.charScale,
          delay: i * 0.068,
          elapsed: 0,
          duration: 0.36,
          exploded: false,
          radius: (8.5 + (i % 2) * 3.5) * params.charScale,
        });
      }
    } else if (params.skillIndex === 1) {
      // Tử Tiêu Thần Lôi — massive vertical purple-white divine pillar
      sparkColors = ['#d8b4fe', '#ffffff', '#facc15'];
      state.skyDim = Math.max(state.skyDim, 0.34);
      state.skyDimColor = '#160730';
      const targetX = params.playerBaseX + 4 * params.charScale;
      const b = buildJaggedBolt(
        targetX + (Math.random() - 0.5) * 14,
        -16,
        targetX,
        params.floorY - 2,
        10,
        16 * params.charScale,
      );
      effect.bolts.push({
        x0: targetX,
        y0: -16,
        x1: targetX,
        y1: params.floorY - 2,
        points: b.points,
        branches: b.branches,
        impactX: targetX,
        impactY: params.floorY - 4 * params.charScale,
        delay: 0.08,
      });
    } else {
      // Cửu Trọng Diệt Thế Kiếp — 9 simultaneous heavenly lightning bolts across arena floor!
      sparkColors = ['#facc15', '#c084fc', '#fef9c3'];
      state.skyDim = Math.max(state.skyDim, 0.44);
      state.skyDimColor = '#120426';
      const margin = Math.max(24, params.canvasWidth * 0.06);
      const span = Math.max(120, params.canvasWidth - margin * 2);
      for (let i = 0; i < 9; i++) {
        const bx = margin + (span * i) / 8 + (Math.random() - 0.5) * 10;
        const b = buildJaggedBolt(
          bx + (Math.random() - 0.5) * 26 * params.charScale,
          -14,
          bx,
          params.floorY - 2,
          9,
          17 * params.charScale,
        );
        effect.bolts.push({
          x0: bx,
          y0: -14,
          x1: bx,
          y1: params.floorY - 2,
          points: b.points,
          branches: b.branches,
          impactX: bx,
          impactY: params.floorY - 4 * params.charScale,
          delay: (i % 3) * 0.045,
        });
      }
    }
  }

  state.effects.push(effect);
  if (state.effects.length > 3) {
    state.effects.shift();
  }

  return {
    isRanged: meta.isRanged,
    shakeTime: meta.shakeTime,
    shakeMag: meta.shakeMag,
    sparkColors,
    skillName: meta.name,
  };
}

export interface DrawCultivatorHighBossOpts {
  bossId: CultivatorHighBossId;
  x: number;
  floorY: number;
  y?: number; // Elevated vertical center for heavenly_tribulation
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  auraIntensity: number;
  attackProgress: number;
  defeatedProg: number;
  skillIndex: 0 | 1 | 2;
}

export function drawCultivatorHighBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawCultivatorHighBossOpts,
): void {
  if (opts.bossId === 'elder') {
    drawElderBoss(ctx, opts);
  } else if (opts.bossId === 'demon_lord') {
    drawDemonLordBoss(ctx, opts);
  } else {
    drawHeavenlyTribulationBoss(ctx, opts);
  }
}

/* ==========================================================================
 * 1. HỘ PHÁP TRƯỞNG LÃO (Nguyên Anh)
 * ========================================================================== */
function drawElderBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawCultivatorHighBossOpts,
): void {
  const { x, floorY, scale, time, lean, swing, flashAlpha, auraIntensity, attackProgress, defeatedProg, skillIndex } = opts;
  const breath = Math.sin(time * 2.6) * 1.8;
  const floatBob = Math.sin(time * 1.9) * 2.2;
  const isResonating = skillIndex === 2 && (swing > 0.1 || auraIntensity > 0.25);

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  // Rotate slightly on defeat
  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.42);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Contact shadow
  ctx.save();
  ctx.fillStyle = 'rgba(18, 9, 32, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- Rotating Purple-Gold Formation Halo behind back ---
  ctx.save();
  ctx.translate(4, -50 + breath * 0.5);
  const haloAlpha = 0.55 + Math.min(0.4, attackProgress * 0.35 + auraIntensity * 0.3);
  ctx.globalAlpha = haloAlpha * (1 - defeatedProg * 0.7);
  ctx.rotate(time * (0.35 + attackProgress * 0.9));

  // Soft purple radial halo
  const haloGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, 44);
  haloGrad.addColorStop(0, 'rgba(192, 132, 252, 0.22)');
  haloGrad.addColorStop(0.65, 'rgba(147, 51, 234, 0.14)');
  haloGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();

  // 8 rune compass ticks / trigram bars
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(3, -32);
    ctx.lineTo(-3, -32);
    ctx.closePath();
    ctx.fill();

    // Small trigram dashes
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4, -29);
    ctx.lineTo(4, -29);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // --- Nascent Soul (Nguyên Anh) meditating above head (expands on Skill 2!) ---
  ctx.save();
  const soulScale = isResonating ? 1.55 + Math.sin(time * 14) * 0.08 : 0.95;
  const soulX = isResonating ? 14 : 2;
  const soulY = isResonating ? -76 + floatBob : -98 + floatBob;
  ctx.translate(soulX, soulY);
  ctx.scale(soulScale, soulScale);
  ctx.globalAlpha = (isResonating ? 0.78 : 0.68) * (1 - defeatedProg * 0.85);

  const soulGlow = ctx.createRadialGradient(0, -6, 2, 0, -6, 26);
  soulGlow.addColorStop(0, 'rgba(245, 208, 254, 0.9)');
  soulGlow.addColorStop(0.55, 'rgba(168, 85, 247, 0.45)');
  soulGlow.addColorStop(1, 'rgba(126, 34, 206, 0)');
  ctx.fillStyle = soulGlow;
  ctx.beginPath();
  ctx.arc(0, -6, 26, 0, Math.PI * 2);
  ctx.fill();

  // Mini lotus throne ring
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, 6, 13, 3.6, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Translucent meditating silhouette
  ctx.fillStyle = 'rgba(216, 180, 254, 0.82)';
  ctx.strokeStyle = '#fae8ff';
  ctx.lineWidth = 0.9;
  // Crossed lotus legs
  ctx.beginPath();
  ctx.ellipse(0, 3.5, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Torso
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.quadraticCurveTo(-8, -8, -4, -12);
  ctx.lineTo(4, -12);
  ctx.quadraticCurveTo(8, -8, 6, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Head + topknot
  ctx.beginPath();
  ctx.arc(0, -17, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -24, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Small halo behind Nascent Soul head
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -17, 8.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Apply facing-left posture lean
  ctx.save();
  ctx.rotate(lean * 0.65);

  // Flowing back hair (silver-white)
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, -74 + breath);
  ctx.quadraticCurveTo(22, -62 + Math.sin(time * 3.1) * 4, 28, -34 + breath);
  ctx.quadraticCurveTo(18, -38, 12, -26);
  ctx.quadraticCurveTo(8, -48, 0, -64 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wide flowing robe hem (white-purple layered Taoist robe)
  const robeGrad = ctx.createLinearGradient(-16, -54, 18, 0);
  robeGrad.addColorStop(0, '#f8fafc');
  robeGrad.addColorStop(0.45, '#e2d9f3');
  robeGrad.addColorStop(1, '#6b21a8');
  ctx.fillStyle = robeGrad;
  ctx.strokeStyle = '#2e1065';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, -54 + breath);
  ctx.lineTo(10, -54 + breath);
  ctx.quadraticCurveTo(19, -24, 22, -4);
  ctx.quadraticCurveTo(6, -1, -20, -4);
  ctx.quadraticCurveTo(-18, -26, -10, -54 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Purple outer vest / shoulder mantle
  ctx.fillStyle = '#581c87';
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-13, -53 + breath);
  ctx.lineTo(12, -53 + breath);
  ctx.lineTo(15, -20 + breath * 0.4);
  ctx.lineTo(4, -24 + breath * 0.4);
  ctx.lineTo(-2, -42 + breath);
  ctx.lineTo(-10, -24 + breath * 0.4);
  ctx.lineTo(-15, -36 + breath * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner white crossed lapel with gold trim
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -55 + breath);
  ctx.lineTo(2, -38 + breath);
  ctx.lineTo(8, -55 + breath);
  ctx.stroke();

  // Gold belt & jade pendant
  ctx.fillStyle = '#4c1d95';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-11, -39 + breath * 0.6, 22, 6);
  ctx.strokeRect(-11, -39 + breath * 0.6, 22, 6);
  // Central gold buckle
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, -36 + breath * 0.6, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Jade waist pendant
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7, -33 + breath * 0.6);
  ctx.lineTo(-9, -23 + breath * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(-9, -22 + breath * 0.4, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Dark boots peeking beneath hem
  ctx.fillStyle = '#2e1065';
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(-9, -1.5, 6, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6, -1.5, 6, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front arm reaching LEFT casting Taoist palm mudra
  const castPush = swing * 12;
  ctx.save();
  ctx.translate(-8, -48 + breath);
  ctx.rotate(-0.18 - swing * 0.25);
  // Wide white-purple sleeve
  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = '#4c1d95';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(-16 - castPush * 0.5, -2);
  ctx.quadraticCurveTo(-18 - castPush * 0.5, 16, -6, 15);
  ctx.lineTo(2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Gold sleeve cuff trim
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-16 - castPush * 0.5, -2);
  ctx.lineTo(-14 - castPush * 0.5, 11);
  ctx.stroke();
  // Hand & glowing palm seal
  ctx.fillStyle = '#fde2c4';
  ctx.beginPath();
  ctx.arc(-19 - castPush * 0.5, 2, 3.6, 0, Math.PI * 2);
  ctx.fill();

  const orbR = 4.5 + swing * 4 + attackProgress * 3.5;
  const orbGrad = ctx.createRadialGradient(-21 - castPush * 0.5, 1, 0.5, -21 - castPush * 0.5, 1, orbR * 2.1);
  orbGrad.addColorStop(0, '#ffffff');
  orbGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.9)');
  orbGrad.addColorStop(0.75, 'rgba(192, 132, 252, 0.65)');
  orbGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(-21 - castPush * 0.5, 1, orbR * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Head
  ctx.fillStyle = '#f5d0b0';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(-2, -66 + breath, 9.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Silver topknot + gold crown hairpin
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(0, -77 + breath, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, -77 + breath);
  ctx.lineTo(7, -77 + breath);
  ctx.stroke();
  // Silver fringe sweeping side
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(-9, -70 + breath);
  ctx.quadraticCurveTo(-2, -78 + breath, 8, -70 + breath);
  ctx.quadraticCurveTo(3, -69 + breath, -2, -68 + breath);
  ctx.closePath();
  ctx.fill();

  // Stern silver eyebrows & wise glowing violet eyes (looking left)
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-9, -68 + breath);
  ctx.lineTo(-4, -67 + breath);
  ctx.stroke();
  ctx.fillStyle = '#7e22ce';
  ctx.beginPath();
  ctx.ellipse(-6.5, -65.5 + breath, 1.8, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Long flowing silver-white beard
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8, -60 + breath);
  ctx.quadraticCurveTo(-11, -46 + breath, -4, -36 + breath + Math.sin(time * 3) * 1.5);
  ctx.quadraticCurveTo(1, -42 + breath, 2, -56 + breath);
  ctx.quadraticCurveTo(-2, -59 + breath, -8, -60 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hit flash overlay
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.85, flashAlpha);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-1, -42 + breath, 22, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 2. MA TÔN TÂM MA (Hóa Thần)
 * ========================================================================== */
function drawDemonLordBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawCultivatorHighBossOpts,
): void {
  const { x, floorY, scale, time, lean, swing, flashAlpha, auraIntensity, attackProgress, defeatedProg, skillIndex } = opts;
  const breath = Math.sin(time * 3.1) * 1.6;
  const wave = Math.sin(time * 5.2);

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 16 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.48);
    ctx.globalAlpha = Math.max(0.18, 1 - defeatedProg * 0.78);
  }

  // Contact shadow with crimson ember rim
  ctx.save();
  const shadowG = ctx.createRadialGradient(0, 1, 2, 0, 1, 28);
  shadowG.addColorStop(0, 'rgba(20, 4, 8, 0.7)');
  shadowG.addColorStop(0.7, 'rgba(190, 18, 60, 0.25)');
  shadowG.addColorStop(1, 'rgba(190, 18, 60, 0)');
  ctx.fillStyle = shadowG;
  ctx.beginPath();
  ctx.ellipse(0, 1, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Ambient swirling dark-crimson hellfire flames behind body
  ctx.save();
  const fireBoost = 1 + attackProgress * 0.4 + auraIntensity * 0.5;
  for (let i = 0; i < 6; i++) {
    const fx = -20 + i * 8 + Math.sin(time * 6 + i * 1.4) * 3;
    const fh = (22 + (i % 3) * 12 + Math.sin(time * 8 + i * 2) * 5) * fireBoost;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(225, 29, 72, 0.36)' : 'rgba(28, 3, 12, 0.46)';
    ctx.beginPath();
    ctx.moveTo(fx - 7, -4);
    ctx.quadraticCurveTo(fx - 10, -fh * 0.6, fx + Math.sin(time * 9 + i) * 5, -fh);
    ctx.quadraticCurveTo(fx + 9, -fh * 0.5, fx + 7, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(lean * 0.8);

  // Tattered blood-red cape billowing right/back
  const capeGrad = ctx.createLinearGradient(0, -56, 36, -6);
  capeGrad.addColorStop(0, '#991b1b');
  capeGrad.addColorStop(0.55, '#dc2626');
  capeGrad.addColorStop(1, '#26040a');
  ctx.fillStyle = capeGrad;
  ctx.strokeStyle = '#1f0308';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(2, -56 + breath);
  ctx.quadraticCurveTo(22, -46 + wave * 3, 36, -24 + wave * 5);
  ctx.lineTo(28, -14 + wave * 3);
  ctx.lineTo(35, -4);
  ctx.lineTo(20, -10 + wave * 2);
  ctx.lineTo(14, -2);
  ctx.lineTo(4, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Back wild raven hair
  ctx.fillStyle = '#0f0c14';
  ctx.beginPath();
  ctx.moveTo(0, -72 + breath);
  ctx.quadraticCurveTo(18, -62 + wave * 2.5, 22, -42 + breath);
  ctx.lineTo(12, -44);
  ctx.lineTo(14, -32);
  ctx.lineTo(4, -46);
  ctx.closePath();
  ctx.fill();

  // Armored dark obsidian legs
  ctx.fillStyle = '#1f1d28';
  ctx.strokeStyle = '#e11d48';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-9, -28 + breath * 0.3);
  ctx.lineTo(-14, -2);
  ctx.lineTo(-5, -2);
  ctx.lineTo(-2, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(3, -28 + breath * 0.3);
  ctx.lineTo(6, -2);
  ctx.lineTo(14, -2);
  ctx.lineTo(10, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Blood-red waist tabard
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(-8, -32 + breath * 0.4);
  ctx.lineTo(8, -32 + breath * 0.4);
  ctx.lineTo(10, -10);
  ctx.lineTo(2, -16);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-10, -14);
  ctx.closePath();
  ctx.fill();

  // Bulky dark obsidian chestplate with glowing crimson core seams
  ctx.fillStyle = '#18181f';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-13, -55 + breath);
  ctx.lineTo(13, -55 + breath);
  ctx.lineTo(10, -30 + breath * 0.4);
  ctx.lineTo(-10, -30 + breath * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing red armor veins
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6, -48 + breath);
  ctx.lineTo(0, -40 + breath);
  ctx.lineTo(6, -48 + breath);
  ctx.moveTo(0, -40 + breath);
  ctx.lineTo(0, -33 + breath);
  ctx.stroke();

  // Spiked pauldrons (left & right shoulders)
  ctx.fillStyle = '#23202c';
  ctx.strokeStyle = '#e11d48';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-19, -56 + breath);
  ctx.lineTo(-11, -63 + breath);
  ctx.lineTo(-6, -50 + breath);
  ctx.lineTo(-17, -46 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(19, -56 + breath);
  ctx.lineTo(13, -65 + breath);
  ctx.lineTo(6, -50 + breath);
  ctx.lineTo(17, -46 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // If Skill 1 (Vạn Hồn Phiên) is active, render dark war banner briefly beside hand
  if (skillIndex === 1 && (swing > 0.1 || auraIntensity > 0.2)) {
    ctx.save();
    ctx.translate(-22, -48 + breath);
    ctx.rotate(-0.18 + Math.sin(time * 12) * 0.08);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.lineTo(0, -34);
    ctx.stroke();
    ctx.fillStyle = '#4c0519';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(-22, -26);
    ctx.lineTo(-18, -4);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Front arm wielding jagged red-black demon greatsword (ma kiếm)
  ctx.save();
  ctx.translate(-9, -46 + breath);
  const swordAngle = 0.65 - swing * 1.45;
  ctx.rotate(swordAngle);
  // Gauntlet arm
  ctx.fillStyle = '#1f1d28';
  ctx.fillRect(-14, -4, 15, 8);
  // Demon greatsword pointing LEFT/DOWN at rest, slashing up/forward on swing
  ctx.save();
  ctx.translate(-14, 0);
  // Crossguard
  ctx.fillStyle = '#450a0a';
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, -10);
  ctx.lineTo(4, -4);
  ctx.lineTo(4, 4);
  ctx.lineTo(-4, 10);
  ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Jagged obsidian-crimson blade
  const bladeGrad = ctx.createLinearGradient(-56, 0, -4, 0);
  bladeGrad.addColorStop(0, '#fda4af');
  bladeGrad.addColorStop(0.35, '#e11d48');
  bladeGrad.addColorStop(1, '#18050b');
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = '#fecdd3';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.lineTo(-24, -7.5);
  ctx.lineTo(-32, -4.5);
  ctx.lineTo(-56, 0);
  ctx.lineTo(-36, 5.5);
  ctx.lineTo(-22, 8);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Head
  ctx.fillStyle = '#e8c4b8';
  ctx.strokeStyle = '#1f0c14';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(-2, -65 + breath, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wild black bangs
  ctx.fillStyle = '#0f0c14';
  ctx.beginPath();
  ctx.moveTo(-10, -68 + breath);
  ctx.quadraticCurveTo(-2, -77 + breath, 8, -68 + breath);
  ctx.lineTo(6, -63 + breath);
  ctx.lineTo(-3, -67 + breath);
  ctx.closePath();
  ctx.fill();

  // Curved black demon horns sweeping upward
  ctx.fillStyle = '#111018';
  ctx.strokeStyle = '#9f1239';
  ctx.lineWidth = 1;
  // Front/left horn
  ctx.beginPath();
  ctx.moveTo(-6, -71 + breath);
  ctx.quadraticCurveTo(-18, -82 + breath, -12, -93 + breath);
  ctx.quadraticCurveTo(-10, -82 + breath, -1, -72 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Back/right horn
  ctx.beginPath();
  ctx.moveTo(2, -71 + breath);
  ctx.quadraticCurveTo(10, -84 + breath, 18, -90 + breath);
  ctx.quadraticCurveTo(12, -78 + breath, 6, -69 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing crimson eye (facing left)
  ctx.fillStyle = '#ff1f4c';
  ctx.shadowColor = '#f43f5e';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.ellipse(-6.2, -64.5 + breath, 2.2, 1.3, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.85, flashAlpha);
    ctx.fillStyle = '#ffe4e6';
    ctx.beginPath();
    ctx.ellipse(-1, -44 + breath, 22, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 3. CỬU TRỌNG THIÊN LÔI (Độ Kiếp — Tối Thượng, FLOATING AIRBORNE)
 * ========================================================================== */
function drawHeavenlyTribulationBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawCultivatorHighBossOpts,
): void {
  const { x, floorY, y, scale, time, swing, flashAlpha, auraIntensity, attackProgress, defeatedProg } = opts;
  const hover = Math.sin(time * 2.2) * 5.2;
  const baseY = (y !== undefined ? y : floorY - 110 * scale) + hover + defeatedProg * 28 * scale;

  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.globalAlpha = Math.max(0.16, 1 - defeatedProg * 0.8);
    ctx.scale(1 + defeatedProg * 0.16, 1 - defeatedProg * 0.18);
  }

  // Deep atmospheric violet glow aura
  const bgGlow = ctx.createRadialGradient(0, -4, 14, 0, -4, 72);
  bgGlow.addColorStop(0, `rgba(192, 132, 252, ${0.28 + auraIntensity * 0.25 + attackProgress * 0.16})`);
  bgGlow.addColorStop(0.6, 'rgba(88, 28, 135, 0.18)');
  bgGlow.addColorStop(1, 'rgba(46, 16, 101, 0)');
  ctx.fillStyle = bgGlow;
  ctx.beginPath();
  ctx.arc(0, -4, 72, 0, Math.PI * 2);
  ctx.fill();

  // --- Ring of 5 Golden Raijin Thunder Drums (vòng trống lôi thần) behind back ---
  ctx.save();
  ctx.translate(2, -16);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.6;
  ctx.shadowColor = '#fde047';
  ctx.shadowBlur = 10 + attackProgress * 8;
  ctx.beginPath();
  ctx.arc(0, 0, 44, Math.PI * 0.88, Math.PI * 2.12);
  ctx.stroke();
  ctx.shadowBlur = 0;

  const drumAngles = [-Math.PI * 0.96, -Math.PI * 0.72, -Math.PI * 0.5, -Math.PI * 0.28, -Math.PI * 0.04];
  drumAngles.forEach((ang, idx) => {
    const dx = Math.cos(ang) * 44;
    const dy = Math.sin(ang) * 44;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(ang + Math.PI * 0.5 + time * 0.4 + idx);
    ctx.fillStyle = '#451a03';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    // Classic triple tomoe swirl dots
    ctx.fillStyle = '#451a03';
    for (let t = 0; t < 3; t++) {
      const ta = (t * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(ta) * 2.4, Math.sin(ta) * 2.4, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
  ctx.restore();

  // --- Swirling Dark-Purple Storm Vortex Tail (floating, tapers down) ---
  ctx.save();
  const tailGrad = ctx.createLinearGradient(0, 6, 0, 56);
  tailGrad.addColorStop(0, '#2e1065');
  tailGrad.addColorStop(0.55, '#1e1b4b');
  tailGrad.addColorStop(1, 'rgba(30, 27, 75, 0)');
  ctx.fillStyle = tailGrad;
  const sway = Math.sin(time * 3.8) * 6;
  ctx.beginPath();
  ctx.moveTo(-18, 12);
  ctx.quadraticCurveTo(-22, 32, -8 + sway, 54);
  ctx.quadraticCurveTo(4 + sway * 1.2, 62, 16 + sway * 0.6, 48);
  ctx.quadraticCurveTo(22, 26, 18, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // --- Massive Swirling Storm Cloud Torso & Shoulders ---
  const cloudPuffs: Array<[number, number, number]> = [
    [0, -14, 24],
    [-22, -16, 17],
    [22, -16, 17],
    [-16, -32, 14],
    [16, -32, 14],
    [0, -35, 16],
    [-12, 2, 14],
    [12, 2, 14],
  ];
  for (let i = 0; i < cloudPuffs.length; i++) {
    const [px, py, r] = cloudPuffs[i];
    const wobble = Math.sin(time * 3.2 + i * 1.1) * 1.5;
    const cGrad = ctx.createRadialGradient(px - 4, py - 4, 2, px, py, r + wobble);
    cGrad.addColorStop(0, '#4c1d95');
    cGrad.addColorStop(0.65, '#1e1b4b');
    cGrad.addColorStop(1, '#0f0a24');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(px, py, r + wobble, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornate golden waist armor belt
  ctx.fillStyle = '#3b2410';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-20, 8);
  ctx.lineTo(20, 8);
  ctx.lineTo(13, 21);
  ctx.lineTo(0, 25);
  ctx.lineTo(-13, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Glowing purple core gem on belt
  ctx.fillStyle = '#c084fc';
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.lineTo(4.5, 16);
  ctx.lineTo(0, 21);
  ctx.lineTo(-4.5, 16);
  ctx.closePath();
  ctx.fill();

  // Crackling storm-cloud arms with clawed purple-yellow lightning hands
  const armReach = swing * 12;
  // Front/left arm pointing toward player
  ctx.save();
  ctx.translate(-26, -12);
  ctx.rotate(0.18 + swing * 0.25);
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.ellipse(-10 - armReach * 0.3, 6, 13, 8.5, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Electric claw strokes
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  for (let c = -1; c <= 1; c++) {
    ctx.beginPath();
    ctx.moveTo(-20 - armReach * 0.4, 8 + c * 4);
    ctx.lineTo(-29 - armReach * 0.5, 11 + c * 6);
    ctx.stroke();
  }
  ctx.restore();

  // Back/right storm arm
  ctx.save();
  ctx.translate(26, -12);
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.ellipse(9, 8, 12, 8, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 1.8;
  for (let c = -1; c <= 1; c++) {
    ctx.beginPath();
    ctx.moveTo(18, 10 + c * 4);
    ctx.lineTo(25, 16 + c * 5);
    ctx.stroke();
  }
  ctx.restore();

  // Vortex spiral arcs around the eye
  ctx.save();
  ctx.translate(-2, -16);
  ctx.rotate(-time * 1.4);
  ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
  ctx.lineWidth = 1.8;
  for (let a = 0; a < 4; a++) {
    ctx.rotate(Math.PI * 0.5);
    ctx.beginPath();
    ctx.arc(4, 0, 15, 0.2, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.restore();

  // --- Glowing Golden Vertical-Slit Lightning Eye at Vortex Core ---
  ctx.save();
  ctx.translate(-2, -16);
  const eyePulse = 1 + Math.sin(time * 8) * 0.08 + attackProgress * 0.2;
  const eyeGlow = ctx.createRadialGradient(0, 0, 1, 0, 0, 18 * eyePulse);
  eyeGlow.addColorStop(0, '#ffffff');
  eyeGlow.addColorStop(0.35, '#fde047');
  eyeGlow.addColorStop(0.75, 'rgba(245, 158, 11, 0.5)');
  eyeGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = eyeGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 18 * eyePulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Vertical slit pupil
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.9, 8.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Live crackling purple-yellow lightning veins around torso
  ctx.save();
  ctx.strokeStyle = Math.sin(time * 24) > 0 ? '#fde047' : '#d8b4fe';
  ctx.lineWidth = 1.5;
  for (let l = 0; l < 4; l++) {
    const la = time * 1.9 + l * 1.57;
    const rx = Math.cos(la) * 28;
    const ry = Math.sin(la) * 20 - 12;
    ctx.beginPath();
    ctx.moveTo(rx * 0.5, ry * 0.5 - 6);
    ctx.lineTo(rx * 0.8 + Math.sin(time * 30 + l) * 4, ry * 0.85);
    ctx.lineTo(rx * 1.15, ry * 1.1);
    ctx.stroke();
  }
  ctx.restore();

  // Orbiting tiny floating stone chips
  ctx.fillStyle = '#64748b';
  for (let r = 0; r < 3; r++) {
    const ra = time * 1.3 + r * 2.1;
    ctx.beginPath();
    ctx.rect(Math.cos(ra) * 42 - 2.5, Math.sin(ra) * 14 + 4, 5, 4);
    ctx.fill();
  }

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.8, flashAlpha);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, -12, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* ==========================================================================
 * 9-SKILL VFX UPDATE & DRAW PASS
 * ========================================================================== */
export interface UpdateCultivatorHighVfxParams {
  dt: number;
  rawDt: number;
  elapsedSim: number;
  width: number;
  height: number;
}

function drawBolt(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  branches: Array<Array<{ x: number; y: number }>>,
  outerColor: string,
  coreColor: string,
  width: number,
  alpha: number,
): void {
  if (pts.length < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer glow stroke
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width;
  ctx.shadowColor = outerColor;
  ctx.shadowBlur = width * 2.2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Sub-branches
  ctx.lineWidth = Math.max(1.2, width * 0.42);
  for (const br of branches) {
    ctx.beginPath();
    ctx.moveTo(br[0].x, br[0].y);
    for (let i = 1; i < br.length; i++) ctx.lineTo(br[i].x, br[i].y);
    ctx.stroke();
  }

  // Hot bright core
  ctx.shadowBlur = 0;
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(1.1, width * 0.36);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.restore();
}

export function updateAndDrawCultivatorHighBossVfx(
  ctx: CanvasRenderingContext2D,
  state: CultivatorHighBossVfxState,
  params: UpdateCultivatorHighVfxParams,
): void {
  const { dt, rawDt, elapsedSim, width } = params;

  // Decay castGlow & skyDim
  state.castGlow = Math.max(0, state.castGlow - rawDt * 2.2);
  if (state.skyDim > 0.005) {
    ctx.save();
    ctx.fillStyle = state.skyDimColor;
    ctx.globalAlpha = state.skyDim;
    ctx.fillRect(0, 0, width, params.height);
    ctx.restore();
    state.skyDim = Math.max(0, state.skyDim - rawDt * 0.72);
  }

  // Update & draw each active effect
  for (let i = state.effects.length - 1; i >= 0; i--) {
    const ef = state.effects[i];
    ef.elapsed += dt;
    const t = Math.min(1, ef.elapsed / ef.duration);

    if (ef.bossId === 'elder') {
      drawElderSkillVfx(ctx, state, ef, t, elapsedSim);
    } else if (ef.bossId === 'demon_lord') {
      drawDemonLordSkillVfx(ctx, state, ef, t, elapsedSim);
    } else {
      drawTribulationSkillVfx(ctx, state, ef, t, dt, elapsedSim);
    }

    if (ef.elapsed >= ef.duration) {
      state.effects.splice(i, 1);
    }
  }

  // Update & draw particles (strict cap <= 60)
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.rot += p.vRot * dt;
    const a = Math.max(0, (p.life / p.maxLife) * p.alpha);
    ctx.save();
    ctx.globalAlpha = a;
    if (p.kind === 'rock') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-p.size, -p.size * 0.4);
      ctx.lineTo(0, -p.size);
      ctx.lineTo(p.size, -p.size * 0.2);
      ctx.lineTo(p.size * 0.6, p.size * 0.8);
      ctx.lineTo(-p.size * 0.7, p.size * 0.7);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.2, p.size * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Skill name callout badge (~1.15s)
  if (state.calloutLife > 0 && state.calloutText) {
    state.calloutLife = Math.max(0, state.calloutLife - rawDt);
    const p = 1 - state.calloutLife / state.calloutMaxLife;
    const alpha = p < 0.14 ? p / 0.14 : p > 0.75 ? (1 - p) / 0.25 : 1;
    const lift = p < 0.16 ? (1 - p / 0.16) * 8 : 0;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    const fontSize = Math.max(12, Math.min(16, Math.round(width * 0.027)));
    ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
    const textW = ctx.measureText(state.calloutText).width;
    const boxW = textW + 26;
    const boxH = fontSize + 14;
    const bx = width * 0.5 - boxW * 0.5;
    const by = Math.max(66, params.height * 0.19) - lift;

    ctx.fillStyle = 'rgba(20, 12, 28, 0.86)';
    ctx.strokeStyle = state.calloutColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    // Inner archival double border
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(bx + 3, by + 3, boxW - 6, boxH - 6, 4);
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.calloutText, width * 0.5, by + boxH * 0.5 + 0.5);
    ctx.restore();
  }
}

/* --- Elder Skill VFX --- */
function drawElderSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: CultivatorHighBossVfxState,
  ef: ActiveHighBossEffect,
  t: number,
  elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Thiên Cương Chưởng Ấn — giant descending purple-gold palm
    const slamT = Math.min(1, t / 0.28);
    const fade = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
    const startX = px + 68 * s;
    const startY = -56 * s;
    const palmX = startX + (px - startX) * (1 - Math.pow(1 - slamT, 3));
    const palmY = startY + (ef.floorY - 22 * s - startY) * (1 - Math.pow(1 - slamT, 3));

    if (slamT >= 1 && !ef.impactFired) {
      ef.impactFired = true;
      for (let r = 0; r < 10; r++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 38 * s,
          y: ef.floorY - 4 * s,
          vx: (Math.random() - 0.5) * 210,
          vy: -(110 + Math.random() * 140),
          size: (3.5 + Math.random() * 3.8) * Math.min(1.2, s),
          color: r % 3 === 0 ? '#fde047' : '#64748b',
          alpha: 0.95,
          life: 0.52 + Math.random() * 0.2,
          maxLife: 0.72,
          gravity: 520,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
        });
      }
      for (let k = 0; k < 10; k++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 28 * s,
          y: ef.floorY - 10 * s,
          vx: (Math.random() - 0.5) * 240,
          vy: -(60 + Math.random() * 140),
          size: 2.5,
          color: k % 2 === 0 ? '#c084fc' : '#fde047',
          alpha: 1,
          life: 0.34,
          maxLife: 0.34,
          gravity: 200,
          kind: 'spark',
          rot: 0,
          vRot: 0,
        });
      }
    }

    // Slanted descent light pillar
    ctx.save();
    ctx.globalAlpha = fade * 0.65;
    const beamG = ctx.createLinearGradient(px + 90 * s, -40, px, ef.floorY);
    beamG.addColorStop(0, 'rgba(192, 132, 252, 0)');
    beamG.addColorStop(0.5, 'rgba(192, 132, 252, 0.55)');
    beamG.addColorStop(1, 'rgba(253, 224, 71, 0.8)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(px + 65 * s, -40);
    ctx.lineTo(px + 115 * s, -40);
    ctx.lineTo(px + 34 * s, ef.floorY);
    ctx.lineTo(px - 28 * s, ef.floorY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Giant glowing purple-gold spirit palm
    ctx.save();
    ctx.translate(palmX, palmY);
    ctx.rotate(-0.26);
    ctx.globalAlpha = fade * 0.94;
    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = 18;
    const pGrad = ctx.createLinearGradient(0, -34 * s, 0, 22 * s);
    pGrad.addColorStop(0, '#f5d0fe');
    pGrad.addColorStop(0.5, '#a855f7');
    pGrad.addColorStop(1, '#facc15');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.2;
    // Palm body
    ctx.beginPath();
    ctx.roundRect(-24 * s, -12 * s, 48 * s, 36 * s, 12 * s);
    ctx.fill();
    ctx.stroke();
    // 5 fingers extending upward
    const fingers: Array<[number, number, number]> = [
      [-28 * s, 2 * s, -0.55],
      [-15 * s, -28 * s, -0.14],
      [-3 * s, -34 * s, 0],
      [9 * s, -30 * s, 0.12],
      [20 * s, -22 * s, 0.28],
    ];
    fingers.forEach(([fx, fy, fr]) => {
      ctx.save();
      ctx.translate(fx, fy + 16 * s);
      ctx.rotate(fr);
      ctx.beginPath();
      ctx.roundRect(-4.5 * s, -18 * s, 9 * s, 22 * s, 4.5 * s);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    // Floor impact shockwave ring
    ctx.restore();
    if (slamT >= 0.85) {
      const swT = (t - 0.22) / 0.78;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - swT) * 0.85);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(px, ef.floorY - 3 * s, (22 + swT * 68) * s, (7 + swT * 18) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (ef.skillIndex === 1) {
    // Skill 1: Thái Cực Âm Dương Trận — rotating purple-white Taijitu vortex
    const cx = (ef.botBaseX + ef.playerBaseX) * 0.5;
    const cy = ef.midY - 2 * s;
    const appear = Math.min(1, t / 0.18);
    const fade = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
    const rad = (44 + Math.sin(t * Math.PI) * 14) * s * appear;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.18, 0.62); // dramatic perspective disc
    ctx.rotate(elapsedSim * 6.5);
    ctx.globalAlpha = fade * 0.88;

    // Outer swirling purple aura
    const vGrad = ctx.createRadialGradient(0, 0, rad * 0.4, 0, 0, rad * 1.45);
    vGrad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    vGrad.addColorStop(0.55, 'rgba(168, 85, 247, 0.58)');
    vGrad.addColorStop(1, 'rgba(88, 28, 135, 0)');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Taijitu Yin-Yang disc
    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, rad, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.arc(0, rad * 0.5, rad * 0.5, Math.PI * 0.5, -Math.PI * 0.5, true);
    ctx.arc(0, -rad * 0.5, rad * 0.5, Math.PI * 0.5, -Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();

    // Opposite eyes
    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.arc(0, -rad * 0.5, rad * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, rad * 0.5, rad * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Lightning arcs bursting out of the vortex
    ef.bolts.forEach((b) => {
      if (ef.elapsed < b.delay) return;
      const ba = Math.max(0, 1 - (ef.elapsed - b.delay) / 0.34);
      drawBolt(ctx, b.points, b.branches, '#c084fc', '#ffffff', 3.4, ba);
    });
  } else {
    // Skill 2: Nguyên Anh Pháp Tướng — colossal purple-gold beam through concentric gold rings
    const x0 = ef.botBaseX - 24 * s;
    const x1 = Math.max(0, ef.playerBaseX - 36 * s);
    const y = ef.midY - 6 * s;
    const fade = t < 0.72 ? Math.min(1, t / 0.12) : Math.max(0, (1 - t) / 0.28);
    const beamH = (26 + Math.sin(elapsedSim * 44) * 3.5) * s * fade;

    ctx.save();
    ctx.globalAlpha = fade;
    // Outer purple beam
    ctx.strokeStyle = '#9333ea';
    ctx.lineWidth = beamH * 1.45;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    // Mid gold beam
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = beamH * 0.85;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    // Hot white core
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = beamH * 0.38;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();

    // 3 concentric golden rune rings along beam
    for (let r = 0; r < 3; r++) {
      const frac = 0.2 + r * 0.28;
      const rx = x0 + (x1 - x0) * frac;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(rx, y, 7 * s, (24 + r * 5) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Impact flare at player
    const ig = ctx.createRadialGradient(px, y, 2, px, y, 42 * s);
    ig.addColorStop(0, '#ffffff');
    ig.addColorStop(0.4, 'rgba(253, 224, 71, 0.8)');
    ig.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(px, y, 42 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* --- Demon Lord Skill VFX --- */
function drawDemonLordSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: CultivatorHighBossVfxState,
  ef: ActiveHighBossEffect,
  t: number,
  _elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Huyết Ma Trảo — 3 sharp glowing red-black energy claw slashes
    const drawP = Math.min(1, t / 0.22);
    const fade = t < 0.55 ? 1 : Math.max(0, (1 - t) / 0.45);
    if (!ef.impactFired && t > 0.14) {
      ef.impactFired = true;
      for (let i = 0; i < 12; i++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 26 * s,
          y: ef.midY + (Math.random() - 0.5) * 26 * s,
          vx: -60 + (Math.random() - 0.6) * 220,
          vy: (Math.random() - 0.5) * 220,
          size: 2.8,
          color: i % 2 === 0 ? '#f43f5e' : '#fecdd3',
          alpha: 1,
          life: 0.34,
          maxLife: 0.34,
          gravity: 160,
          kind: 'spark',
          rot: 0,
          vRot: 0,
        });
      }
    }

    ctx.save();
    ctx.translate(px + 6 * s, ef.midY);
    ctx.rotate(-0.34);
    ctx.globalAlpha = fade;
    for (let c = -1; c <= 1; c++) {
      const cy = c * 15 * s;
      const halfL = 42 * s * drawP;
      // Dark tear base
      ctx.fillStyle = '#190207';
      ctx.beginPath();
      ctx.moveTo(-halfL, cy);
      ctx.quadraticCurveTo(0, cy - 8 * s, halfL, cy);
      ctx.quadraticCurveTo(0, cy + 8 * s, -halfL, cy);
      ctx.closePath();
      ctx.fill();
      // Glowing crimson slash edge
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 4.2 * s * (0.4 + 0.6 * fade);
      ctx.shadowColor = '#e11d48';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(-halfL, cy);
      ctx.quadraticCurveTo(0, cy - 6.5 * s, halfL, cy);
      ctx.stroke();
      // White hot core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffe4e6';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();
    }
    ctx.restore();
  } else if (ef.skillIndex === 1) {
    // Skill 1: Vạn Hồn Phiên — swarm of undulating purple-red ghostly spirits
    ef.spirits.forEach((sp) => {
      if (ef.elapsed < sp.delay) return;
      sp.elapsed = ef.elapsed - sp.delay;
      const p = Math.min(1, sp.elapsed / sp.duration);
      const sx = sp.startX + (sp.targetX - sp.startX) * p;
      const sy =
        sp.startY +
        (sp.targetY - sp.startY) * p +
        Math.sin(p * sp.waveFreq + sp.phase) * sp.waveAmp * (1 - p * 0.35);
      const alpha = p < 0.1 ? p / 0.1 : p > 0.8 ? (1 - p) / 0.2 : 0.92;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      // Wispy trailing spirit tail
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 6 * sp.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + 18 * sp.scale,
        sy + Math.cos(p * sp.waveFreq + sp.phase) * 9 * sp.scale,
        sx + 34 * sp.scale,
        sy - Math.sin(p * sp.waveFreq + sp.phase) * 6 * sp.scale,
      );
      ctx.stroke();

      // Ghostly skull-like spirit head
      ctx.translate(sx, sy);
      ctx.fillStyle = '#240519';
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 7.2 * sp.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing eyes facing left
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-2.6 * sp.scale, -1 * sp.scale, 1.5 * sp.scale, 0, Math.PI * 2);
      ctx.arc(1.2 * sp.scale, -1 * sp.scale, 1.2 * sp.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else {
    // Skill 2: Tâm Ma Diệt Thế — colossal black-red crescent sword slash + crimson lightning
    const fade = t < 0.65 ? Math.min(1, t / 0.12) : Math.max(0, (1 - t) / 0.35);
    const travel = Math.min(1, t / 0.42);
    const cx = ef.botBaseX - 24 * s + (ef.playerBaseX - ef.botBaseX + 18 * s) * travel;

    if (!ef.impactFired && t > 0.2) {
      ef.impactFired = true;
      for (let k = 0; k < 14; k++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 44 * s,
          y: ef.floorY - 6 * s,
          vx: (Math.random() - 0.5) * 210,
          vy: -(90 + Math.random() * 160),
          size: (3 + Math.random() * 3.5) * Math.min(1.2, s),
          color: k % 3 === 0 ? '#e11d48' : '#292524',
          alpha: 0.92,
          life: 0.52,
          maxLife: 0.52,
          gravity: 500,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
        });
      }
    }

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(cx, ef.midY - 2 * s);
    // Colossal crescent moon sword wave sweeping left
    ctx.beginPath();
    ctx.arc(16 * s, 0, 68 * s, Math.PI * 0.58, Math.PI * 1.42);
    ctx.arc(36 * s, 0, 62 * s, Math.PI * 1.4, Math.PI * 0.6, true);
    ctx.closePath();
    const g = ctx.createLinearGradient(-56 * s, 0, 12 * s, 0);
    g.addColorStop(0, '#fecdd3');
    g.addColorStop(0.28, '#e11d48');
    g.addColorStop(0.75, '#450a0a');
    g.addColorStop(1, '#0c0104');
    ctx.fillStyle = g;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();

    // Jagged crimson sky lightning bolts
    ef.bolts.forEach((b) => {
      if (ef.elapsed < b.delay) return;
      const ba = Math.max(0, 1 - (ef.elapsed - b.delay) / 0.42);
      drawBolt(ctx, b.points, b.branches, '#e11d48', '#fecdd3', 4.4, ba);
    });
  }
}

/* --- Heavenly Tribulation Skill VFX --- */
function drawTribulationSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: CultivatorHighBossVfxState,
  ef: ActiveHighBossEffect,
  t: number,
  _dt: number,
  _elapsedSim: number,
): void {
  const s = ef.charScale;

  if (ef.skillIndex === 0) {
    // Skill 0: Lôi Cầu Giáng Thế — barrage of 6 lightning orbs streaking & exploding
    ef.orbs.forEach((orb) => {
      if (ef.elapsed < orb.delay) return;
      orb.elapsed = ef.elapsed - orb.delay;
      const p = Math.min(1, orb.elapsed / orb.duration);
      const midX = (orb.startX + orb.targetX) * 0.5;
      const midY = Math.min(orb.startY, orb.targetY) - orb.arcLift;
      const ox = (1 - p) * (1 - p) * orb.startX + 2 * (1 - p) * p * midX + p * p * orb.targetX;
      const oy = (1 - p) * (1 - p) * orb.startY + 2 * (1 - p) * p * midY + p * p * orb.targetY;

      if (p < 1) {
        // Trailing electric tether from storm boss
        ctx.save();
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(orb.startX, orb.startY);
        ctx.lineTo((orb.startX + ox) * 0.5 + (Math.random() - 0.5) * 14, (orb.startY + oy) * 0.5 + (Math.random() - 0.5) * 14);
        ctx.lineTo(ox, oy);
        ctx.stroke();

        // Glowing purple-yellow orb
        const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, orb.radius * 2.1);
        og.addColorStop(0, '#fef9c3');
        og.addColorStop(0.4, '#c084fc');
        og.addColorStop(1, 'rgba(147, 51, 234, 0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        if (!orb.exploded) {
          orb.exploded = true;
          for (let k = 0; k < 5; k++) {
            pushParticle(state, {
              x: orb.targetX,
              y: orb.targetY,
              vx: (Math.random() - 0.5) * 190,
              vy: -(60 + Math.random() * 140),
              size: 2.3,
              color: k % 2 === 0 ? '#fde047' : '#d8b4fe',
              alpha: 1,
              life: 0.28,
              maxLife: 0.28,
              gravity: 220,
              kind: 'spark',
              rot: 0,
              vRot: 0,
            });
          }
        }
        const exT = Math.min(1, (orb.elapsed - orb.duration) / 0.28);
        if (exT < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - exT;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(orb.targetX, orb.targetY, (12 + exT * 28) * s, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    });
  } else if (ef.skillIndex === 1) {
    // Skill 1: Tử Tiêu Thần Lôi — colossal vertical purple-white divine lightning pillar
    const b = ef.bolts[0];
    if (!b) return;
    if (ef.elapsed < b.delay) {
      // Brief vertical telegraph shimmer at target
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#d8b4fe';
      ctx.fillRect(b.impactX - 2, 0, 4, ef.floorY);
      ctx.restore();
      return;
    }

    if (!ef.impactFired) {
      ef.impactFired = true;
      for (let r = 0; r < 12; r++) {
        pushParticle(state, {
          x: b.impactX + (Math.random() - 0.5) * 28 * s,
          y: ef.floorY - 4 * s,
          vx: (Math.random() - 0.5) * 240,
          vy: -(120 + Math.random() * 180),
          size: (3.6 + Math.random() * 3.8) * Math.min(1.2, s),
          color: r % 3 === 0 ? '#fde047' : '#475569',
          alpha: 0.95,
          life: 0.56,
          maxLife: 0.56,
          gravity: 540,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
        });
      }
    }

    const pt = Math.min(1, (ef.elapsed - b.delay) / (ef.duration - b.delay));
    const fade = pt < 0.45 ? 1 : Math.max(0, (1 - pt) / 0.55);

    // Wide purple pillar aura
    ctx.save();
    ctx.globalAlpha = fade * 0.72;
    const pg = ctx.createLinearGradient(b.impactX - 38 * s, 0, b.impactX + 38 * s, 0);
    pg.addColorStop(0, 'rgba(147, 51, 234, 0)');
    pg.addColorStop(0.5, '#d8b4fe');
    pg.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = pg;
    ctx.fillRect(b.impactX - 38 * s, 0, 76 * s, ef.floorY);
    ctx.restore();

    drawBolt(ctx, b.points, b.branches, '#a855f7', '#ffffff', 9.5 * s, fade);

    // Ground crater burst
    ctx.save();
    ctx.globalAlpha = fade;
    const cg = ctx.createRadialGradient(b.impactX, b.impactY, 2, b.impactX, b.impactY, 48 * s);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.4, 'rgba(216, 180, 254, 0.85)');
    cg.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(b.impactX, b.impactY, 48 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Skill 2: Cửu Trọng Diệt Thế Kiếp — 9 simultaneous heavenly lightning bolts!
    if (!ef.impactFired && t > 0.12) {
      ef.impactFired = true;
      for (let k = 0; k < 18; k++) {
        const bx = ef.bolts[k % ef.bolts.length]?.impactX ?? ef.playerBaseX;
        pushParticle(state, {
          x: bx + (Math.random() - 0.5) * 14,
          y: ef.floorY - 4 * s,
          vx: (Math.random() - 0.5) * 180,
          vy: -(90 + Math.random() * 150),
          size: 2.5,
          color: k % 2 === 0 ? '#fde047' : '#d8b4fe',
          alpha: 1,
          life: 0.44,
          maxLife: 0.44,
          gravity: 340,
          kind: 'spark',
          rot: 0,
          vRot: 0,
        });
      }
    }

    ef.bolts.forEach((b) => {
      if (ef.elapsed < b.delay) return;
      const bt = Math.min(1, (ef.elapsed - b.delay) / 0.72);
      const ba = bt < 0.35 ? 1 : Math.max(0, (1 - bt) / 0.65);
      drawBolt(ctx, b.points, b.branches, '#c084fc', '#fef9c3', 5.8 * s, ba);

      // Golden-white explosion crater at floor base
      ctx.save();
      ctx.globalAlpha = ba * 0.92;
      const cg = ctx.createRadialGradient(b.impactX, b.impactY, 1, b.impactX, b.impactY, 24 * s);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.45, '#fde047');
      cg.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(b.impactX, b.impactY, 24 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }
}
