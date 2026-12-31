/**
 * Pack 3 Mythic Beast Bosses 2D Canvas Renderer (Pure HTML5 Canvas 2D)
 * 1. Thái Cổ Cự Viên (giant_ape, Yêu Vương)
 * 2. Cửu Vĩ Yêu Hồ (nine_tailed_fox, Thiên Hồ)
 * 3. Thanh Long Cổ Thần (azure_dragon, Thần Thú)
 *
 * Mobile 60fps discipline:
 * - Zero heavy shadowBlur on individual fox tails (9 Bezier tails) or dragon segments (17 segments).
 * - Uses 2-pass layered strokes (outer low-alpha glow stroke + crisp inner core stroke).
 * - Particle pool strictly capped at <= 60 active particles.
 * - Orientation convention: all bosses stand/coil on the RIGHT and face LEFT (-x).
 */

export type MythicBeastBossId =
  | 'giant_ape'
  | 'nine_tailed_fox'
  | 'azure_dragon';

export interface MythicBeastSkillMeta {
  name: string;
  accent: string;
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  duration: number;
}

export const MYTHIC_BEAST_SKILLS: Record<
  MythicBeastBossId,
  [MythicBeastSkillMeta, MythicBeastSkillMeta, MythicBeastSkillMeta]
> = {
  giant_ape: [
    {
      name: 'Chấn Địa Nộ Chùy',
      accent: '#f59e0b',
      isRanged: true,
      shakeTime: 0.44,
      shakeMag: 9.8,
      duration: 0.9,
    },
    {
      name: 'Cự Thạch Oanh Kích',
      accent: '#fb923c',
      isRanged: true,
      shakeTime: 0.36,
      shakeMag: 8.6,
      duration: 0.88,
    },
    {
      name: 'Yêu Vương Cuồng Hống',
      accent: '#ef4444',
      isRanged: true,
      shakeTime: 0.5,
      shakeMag: 11.2,
      duration: 0.96,
    },
  ],
  nine_tailed_fox: [
    {
      name: 'Hồ Hỏa Liên Hoàn',
      accent: '#ec4899',
      isRanged: true,
      shakeTime: 0.3,
      shakeMag: 6.4,
      duration: 1.02,
    },
    {
      name: 'Cửu Vĩ Huyễn Ảnh',
      accent: '#d946ef',
      isRanged: true,
      shakeTime: 0.34,
      shakeMag: 7.4,
      duration: 0.86,
    },
    {
      name: 'Thiên Hồ Mị Hoặc Trận',
      accent: '#f472b6',
      isRanged: true,
      shakeTime: 0.44,
      shakeMag: 9.6,
      duration: 0.98,
    },
  ],
  azure_dragon: [
    {
      name: 'Long Trảo Xé Mây',
      accent: '#14b8a6',
      isRanged: true,
      shakeTime: 0.34,
      shakeMag: 7.8,
      duration: 0.86,
    },
    {
      name: 'Cuồng Phong Bạo Vũ',
      accent: '#06b6d4',
      isRanged: true,
      shakeTime: 0.42,
      shakeMag: 9.2,
      duration: 0.98,
    },
    {
      name: 'Thanh Long Lôi Tức',
      accent: '#5eead4',
      isRanged: true,
      shakeTime: 0.48,
      shakeMag: 10.6,
      duration: 0.96,
    },
  ],
};

export function isMythicBeastBoss(
  bossId: string,
): bossId is MythicBeastBossId {
  return (
    bossId === 'giant_ape' ||
    bossId === 'nine_tailed_fox' ||
    bossId === 'azure_dragon'
  );
}

/**
 * Selects skill based on HP ratio & attack turn:
 * > 65% HP: cycles 0 -> 1 -> 2
 * 30–65% HP: alternates 1 <-> 2
 * < 30% HP: unleashes ultimate (2)
 */
export function resolveMythicBeastSkillIndex(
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

interface BeastParticle {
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
  kind: 'spark' | 'rock' | 'ember' | 'drop';
  rot: number;
  vRot: number;
}

interface HomingFoxFire {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  ctrlX: number;
  ctrlY: number;
  delay: number;
  duration: number;
  waveAmp: number;
  phase: number;
  exploded: boolean;
}

interface WindCrescent {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  delay: number;
  duration: number;
  radius: number;
  tilt: number;
}

interface ActiveMythicBeastEffect {
  bossId: MythicBeastBossId;
  skillIndex: 0 | 1 | 2;
  elapsed: number;
  duration: number;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  charScale: number;
  canvasWidth: number;
  impactFired: boolean;
  foxFires: HomingFoxFire[];
  windBlades: WindCrescent[];
  lightningSeed: number;
}

export interface MythicBeastBossVfxState {
  activeSkillIndex: 0 | 1 | 2;
  castGlow: number;
  effects: ActiveMythicBeastEffect[];
  particles: BeastParticle[];
  calloutText: string;
  calloutColor: string;
  calloutLife: number;
  calloutMaxLife: number;
  skyDim: number;
  skyDimColor: string;
}

export function createMythicBeastBossVfxState(): MythicBeastBossVfxState {
  return {
    activeSkillIndex: 0,
    castGlow: 0,
    effects: [],
    particles: [],
    calloutText: '',
    calloutColor: '#14b8a6',
    calloutLife: 0,
    calloutMaxLife: 1.15,
    skyDim: 0,
    skyDimColor: '#111827',
  };
}

export function resetMythicBeastBossVfxState(
  state: MythicBeastBossVfxState,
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
  state: MythicBeastBossVfxState,
  p: BeastParticle,
): void {
  if (state.particles.length >= MAX_PARTICLES) {
    state.particles.shift();
  }
  state.particles.push(p);
}

/** 2-pass layered glow stroke helper (mobile-friendly, no shadowBlur cost) */
function strokeGlowPath(
  ctx: CanvasRenderingContext2D,
  outerColor: string,
  outerWidth: number,
  outerAlpha: number,
  innerColor: string,
  innerWidth: number,
  innerAlpha = 1,
): void {
  const prevAlpha = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = outerWidth;
  ctx.globalAlpha = prevAlpha * outerAlpha;
  ctx.stroke();

  ctx.strokeStyle = innerColor;
  ctx.lineWidth = innerWidth;
  ctx.globalAlpha = prevAlpha * innerAlpha;
  ctx.stroke();
  ctx.globalAlpha = prevAlpha;
}

export interface TriggerMythicBeastParams {
  bossId: MythicBeastBossId;
  skillIndex: 0 | 1 | 2;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  charScale: number;
  canvasWidth: number;
}

export function triggerMythicBeastBossAttack(
  state: MythicBeastBossVfxState,
  params: TriggerMythicBeastParams,
): {
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  sparkColors: string[];
  skillName: string;
} {
  const meta = MYTHIC_BEAST_SKILLS[params.bossId][params.skillIndex];
  state.activeSkillIndex = params.skillIndex;
  state.castGlow = 1.0;
  state.calloutText = meta.name;
  state.calloutColor = meta.accent;
  state.calloutMaxLife = 1.15;
  state.calloutLife = 1.15;

  const ef: ActiveMythicBeastEffect = {
    bossId: params.bossId,
    skillIndex: params.skillIndex,
    elapsed: 0,
    duration: meta.duration,
    botBaseX: params.botBaseX,
    playerBaseX: params.playerBaseX,
    floorY: params.floorY,
    midY: params.midY,
    charScale: params.charScale,
    canvasWidth: params.canvasWidth,
    impactFired: false,
    foxFires: [],
    windBlades: [],
    lightningSeed: Math.random() * 100,
  };

  let sparkColors = ['#f59e0b', '#fb923c'];

  if (params.bossId === 'giant_ape') {
    if (params.skillIndex === 0) {
      sparkColors = ['#f59e0b', '#fde047', '#78716c'];
    } else if (params.skillIndex === 1) {
      sparkColors = ['#fb923c', '#ef4444', '#fef08a'];
    } else {
      sparkColors = ['#ef4444', '#f59e0b', '#fde047'];
      state.skyDim = Math.max(state.skyDim, 0.24);
      state.skyDimColor = '#280d06';
    }
  } else if (params.bossId === 'nine_tailed_fox') {
    if (params.skillIndex === 0) {
      sparkColors = ['#ec4899', '#22d3ee', '#f9a8d4'];
      const count = 7;
      for (let i = 0; i < count; i++) {
        const sX = params.botBaseX + (i % 3) * 10 * params.charScale;
        const sY = params.floorY - (34 + (i % 4) * 14) * params.charScale;
        const lift = (i - 3) * 18 * params.charScale;
        ef.foxFires.push({
          startX: sX,
          startY: sY,
          targetX: params.playerBaseX + 4 * params.charScale,
          targetY: params.midY + ((i % 3) - 1) * 10 * params.charScale,
          ctrlX: (sX + params.playerBaseX) * 0.52,
          ctrlY: params.midY + lift - 26 * params.charScale,
          delay: i * 0.055,
          duration: 0.42 + (i % 2) * 0.06,
          waveAmp: (10 + (i % 3) * 5) * params.charScale,
          phase: i * 1.15,
          exploded: false,
        });
      }
    } else if (params.skillIndex === 1) {
      sparkColors = ['#d946ef', '#f472b6', '#ffffff'];
      state.skyDim = Math.max(state.skyDim, 0.2);
      state.skyDimColor = '#240826';
    } else {
      sparkColors = ['#f472b6', '#ffffff', '#c084fc'];
      state.skyDim = Math.max(state.skyDim, 0.3);
      state.skyDimColor = '#2c0722';
    }
  } else {
    // azure_dragon
    if (params.skillIndex === 0) {
      sparkColors = ['#14b8a6', '#5eead4', '#e0f2fe'];
      for (let i = 0; i < 3; i++) {
        ef.windBlades.push({
          startX: params.botBaseX - 32 * params.charScale,
          startY: params.floorY - (42 + (i - 1) * 14) * params.charScale,
          targetX: params.playerBaseX - 24 * params.charScale,
          targetY: params.midY + (i - 1) * 16 * params.charScale,
          delay: i * 0.095,
          duration: 0.38,
          radius: (34 + i * 5) * params.charScale,
          tilt: (i - 1) * 0.22,
        });
      }
    } else if (params.skillIndex === 1) {
      sparkColors = ['#06b6d4', '#38bdf8', '#e0f2fe'];
      state.skyDim = Math.max(state.skyDim, 0.25);
      state.skyDimColor = '#06202e';
    } else {
      sparkColors = ['#5eead4', '#ffffff', '#0284c7'];
      state.skyDim = Math.max(state.skyDim, 0.32);
      state.skyDimColor = '#051c2a';
    }
  }

  state.effects.push(ef);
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

export interface DrawMythicBeastBossOpts {
  bossId: MythicBeastBossId;
  x: number;
  floorY: number;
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

export function drawMythicBeastBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawMythicBeastBossOpts,
): void {
  if (opts.bossId === 'giant_ape') {
    drawGiantApeModel(ctx, opts);
  } else if (opts.bossId === 'nine_tailed_fox') {
    drawNineTailedFoxModel(ctx, opts);
  } else {
    drawAzureDragonModel(ctx, opts);
  }
}

/* ==========================================================================
 * 1. THÁI CỔ CỰ VIÊN (giant_ape — Yêu Vương)
 * ========================================================================== */
function drawGiantApeModel(
  ctx: CanvasRenderingContext2D,
  opts: DrawMythicBeastBossOpts,
): void {
  const { x, floorY, scale, time, lean, swing, flashAlpha, auraIntensity, attackProgress, defeatedProg, skillIndex } = opts;
  const breath = Math.sin(time * 2.8) * 2.0;
  const isRoaring = skillIndex === 2 && (swing > 0.15 || auraIntensity > 0.25);

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 18 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.45);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Heavy ground shadow
  ctx.fillStyle = 'rgba(24, 14, 6, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ambient orange demonic flame qi around body (2-pass fill, no shadowBlur)
  const qiBoost = 1 + attackProgress * 0.35 + auraIntensity * 0.45;
  for (let i = 0; i < 6; i++) {
    const fx = -26 + i * 10 + Math.sin(time * 6 + i * 1.5) * 3;
    const fh = (20 + (i % 3) * 14 + Math.sin(time * 9 + i * 2) * 5) * qiBoost;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 115, 22, 0.28)' : 'rgba(245, 158, 11, 0.22)';
    ctx.beginPath();
    ctx.moveTo(fx - 9, -6);
    ctx.quadraticCurveTo(fx - 12, -fh * 0.6, fx + Math.sin(time * 8 + i) * 5, -fh);
    ctx.quadraticCurveTo(fx + 10, -fh * 0.55, fx + 9, -6);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.rotate(lean * 0.55);

  // Back muscular leg
  ctx.fillStyle = '#3b2416';
  ctx.strokeStyle = '#1c1009';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(2, -26, 17, 25, 6);
  ctx.fill();
  ctx.stroke();

  // Front muscular leg
  ctx.fillStyle = '#4a2e1b';
  ctx.beginPath();
  ctx.roundRect(-18, -28, 18, 27, 6);
  ctx.fill();
  ctx.stroke();

  // Colossal hunched gorilla torso
  const bodyGrad = ctx.createLinearGradient(-26, -78, 24, -18);
  bodyGrad.addColorStop(0, '#5c3a22');
  bodyGrad.addColorStop(0.55, '#3b2416');
  bodyGrad.addColorStop(1, '#24140b');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-26, -42 + breath);
  ctx.quadraticCurveTo(-30, -76 + breath, -2, -82 + breath);
  ctx.quadraticCurveTo(26, -80 + breath, 28, -46 + breath);
  ctx.quadraticCurveTo(24, -22, 8, -20);
  ctx.lineTo(-14, -22);
  ctx.quadraticCurveTo(-24, -28, -26, -42 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Muscular pectoral highlight fur
  ctx.fillStyle = '#6b4528';
  ctx.beginPath();
  ctx.ellipse(-10, -52 + breath, 12, 9, -0.15, 0, Math.PI * 2);
  ctx.ellipse(6, -50 + breath, 10, 8, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Ancient carved stone shoulder pauldrons (giáp đá cổ có hoa văn)
  const drawStoneArmorPlate = (px: number, py: number, w: number, h: number, tilt: number) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    ctx.fillStyle = '#64625e';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, h * 0.4);
    ctx.lineTo(-w * 0.38, -h * 0.5);
    ctx.lineTo(w * 0.42, -h * 0.45);
    ctx.lineTo(w * 0.52, h * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing carved rune line
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.25, 0);
    ctx.lineTo(0, -h * 0.22);
    ctx.lineTo(w * 0.25, 0);
    ctx.stroke();
    ctx.restore();
  };
  drawStoneArmorPlate(-14, -70 + breath, 22, 13, -0.22);
  drawStoneArmorPlate(16, -68 + breath, 20, 12, 0.28);

  // Back arm
  const armDrop = swing * 16;
  ctx.save();
  ctx.translate(16, -58 + breath);
  ctx.rotate(-0.12 + swing * 0.35);
  ctx.fillStyle = '#362114';
  ctx.strokeStyle = '#1c1009';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-8, 0, 16, 38, 7);
  ctx.fill();
  ctx.stroke();
  drawStoneArmorPlate(0, 28, 17, 10, 0);
  ctx.restore();

  // Head (leans back when roaring)
  ctx.save();
  ctx.translate(-12, -74 + breath);
  ctx.rotate(isRoaring ? 0.34 : -0.06);
  ctx.fillStyle = '#4a2e1b';
  ctx.strokeStyle = '#1c1009';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -4, 15, 14, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Heavy brow ridge
  ctx.fillStyle = '#2d1a0f';
  ctx.beginPath();
  ctx.ellipse(-6, -8, 9, 4.5, 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Glowing amber-yellow eyes (facing left)
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.ellipse(-8, -5, 2.8, 1.8, -0.1, 0, Math.PI * 2);
  ctx.ellipse(-2, -5.5, 2.2, 1.5, 0.1, 0, Math.PI * 2);
  ctx.fill();
  // Snarling jaw & fangs
  ctx.fillStyle = '#1f0f0a';
  ctx.beginPath();
  ctx.ellipse(-7, 4 + (isRoaring ? 2 : 0), 7.5, isRoaring ? 6.5 : 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-11, 1);
  ctx.lineTo(-9.5, 5);
  ctx.lineTo(-8, 1);
  ctx.moveTo(-5, 1);
  ctx.lineTo(-3.5, 4.5);
  ctx.lineTo(-2, 1);
  ctx.fill();
  ctx.restore();

  // Front colossal slamming arm with stone wrist bracer & fiery fist
  ctx.save();
  ctx.translate(-22, -56 + breath);
  ctx.rotate(0.28 + swing * 0.55);
  ctx.fillStyle = '#53331e';
  ctx.strokeStyle = '#1c1009';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-10, -2, 20, 44, 8);
  ctx.fill();
  ctx.stroke();
  drawStoneArmorPlate(0, 29, 22, 11, 0);
  // Massive fist glowing amber
  const fistGrad = ctx.createRadialGradient(-2, 46, 2, 0, 46, 15);
  fistGrad.addColorStop(0, '#fde047');
  fistGrad.addColorStop(0.5, '#f97316');
  fistGrad.addColorStop(1, '#3b2416');
  ctx.fillStyle = swing > 0.1 ? fistGrad : '#3b2416';
  ctx.beginPath();
  ctx.arc(0, 45 + armDrop * 0.15, 12.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.82, flashAlpha);
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.ellipse(-2, -46 + breath, 30, 38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 2. CỬU VĨ YÊU HỒ (nine_tailed_fox — Thiên Hồ, 9 Bezier Tails, NO heavy blur!)
 * ========================================================================== */
function drawNineTailedFoxModel(
  ctx: CanvasRenderingContext2D,
  opts: DrawMythicBeastBossOpts,
): void {
  const { x, floorY, scale, time, lean, swing, flashAlpha, auraIntensity, defeatedProg } = opts;
  const breath = Math.sin(time * 2.6) * 1.8;

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.35);
    ctx.globalAlpha = Math.max(0.22, 1 - defeatedProg * 0.72);
  }

  // Soft rose-shadow base
  ctx.fillStyle = 'rgba(88, 28, 88, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 30, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- 9 Smooth Undulating Bezier Tails (2-pass glow, ZERO shadowBlur!) ---
  const tailCount = 9;
  for (let i = 0; i < tailCount; i++) {
    const fan = (i - 4) / 4; // -1 .. +1
    const sway = Math.sin(time * 3.1 + i * 0.68) * (7 + swing * 6);
    const stretch = 1 + swing * 0.25 + auraIntensity * 0.14;
    const baseAngle = -0.35 + fan * 1.15;
    const len = (56 + (4 - Math.abs(i - 4)) * 7) * stretch;

    const ex = 8 + Math.cos(baseAngle) * len;
    const ey = -34 + Math.sin(baseAngle) * len * 0.85 + sway;
    const c1x = 18 + Math.cos(baseAngle) * len * 0.38;
    const c1y = -32 + Math.sin(baseAngle) * len * 0.25 - sway * 0.6;
    const c2x = 24 + Math.cos(baseAngle) * len * 0.78;
    const c2y = -38 + Math.sin(baseAngle) * len * 0.78 + sway * 1.2;

    ctx.beginPath();
    ctx.moveTo(6, -24 + breath * 0.4);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);

    // 2-pass luminous outer glow + fluffy white-rose core
    strokeGlowPath(
      ctx,
      i % 2 === 0 ? '#f472b6' : '#c084fc',
      14.5,
      0.26,
      '#fff1f5',
      9.2,
      0.95,
    );
    // Pink luminous tail tip accent
    ctx.fillStyle = i % 2 === 0 ? 'rgba(236, 72, 153, 0.82)' : 'rgba(192, 132, 252, 0.82)';
    ctx.beginPath();
    ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting fox-fire wisps around tails (2-pass circles, zero blur)
  for (let w = 0; w < 4; w++) {
    const wa = time * 1.8 + w * 1.57;
    const wx = Math.cos(wa) * 34 + 6;
    const wy = -46 + Math.sin(wa * 1.5) * 18;
    ctx.fillStyle = 'rgba(236, 72, 153, 0.38)';
    ctx.beginPath();
    ctx.arc(wx, wy, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.rotate(lean * 0.55);

  // Flowing pastel pink-violet silk ribbons behind shoulders
  ctx.beginPath();
  ctx.moveTo(-4, -50 + breath);
  ctx.bezierCurveTo(
    18,
    -56 + Math.sin(time * 4) * 5,
    30,
    -38 + Math.cos(time * 3.5) * 6,
    36,
    -20 + Math.sin(time * 4.2) * 5,
  );
  strokeGlowPath(ctx, '#f472b6', 6, 0.35, '#fbcfe8', 2.4, 0.9);

  // Slender celestial white-pink seated/poised fox body
  const bodyG = ctx.createLinearGradient(-16, -54, 16, -2);
  bodyG.addColorStop(0, '#ffffff');
  bodyG.addColorStop(0.65, '#fce7f3');
  bodyG.addColorStop(1, '#f9a8d4');
  ctx.fillStyle = bodyG;
  ctx.strokeStyle = '#9d174d';
  ctx.lineWidth = 1.2;
  // Hind haunch & legs
  ctx.beginPath();
  ctx.ellipse(6, -15, 13, 15, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Front forelegs gracefully planted left
  ctx.beginPath();
  ctx.roundRect(-14, -26, 6.5, 25, 3);
  ctx.roundRect(-5, -26, 6.5, 25, 3);
  ctx.fill();
  ctx.stroke();
  // Slim chest/neck
  ctx.beginPath();
  ctx.moveTo(-12, -26 + breath * 0.4);
  ctx.quadraticCurveTo(-14, -48 + breath, -6, -56 + breath);
  ctx.lineTo(6, -52 + breath);
  ctx.quadraticCurveTo(14, -36, 10, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jade necklace (vòng cổ ngọc) with gold pendant
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-3, -46 + breath, 9.5, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(-6, -37 + breath, 3, 0, Math.PI * 2);
  ctx.fill();

  // Graceful Fox Head facing LEFT
  ctx.save();
  ctx.translate(-8, -60 + breath);
  // Pointed ears with pink inner
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#9d174d';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(3, -18);
  ctx.lineTo(8, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(3, -14.5);
  ctx.lineTo(6, -7);
  ctx.closePath();
  ctx.fill();
  // Back ear
  ctx.fillStyle = '#fce7f3';
  ctx.beginPath();
  ctx.moveTo(-7, -5);
  ctx.lineTo(-4, -15);
  ctx.lineTo(0, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Sleek face & snout pointing left
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.quadraticCurveTo(-8, -8, 6, -7);
  ctx.quadraticCurveTo(10, 0, 5, 6);
  ctx.quadraticCurveTo(-5, 8, -15, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Glowing pink-gold eye & crimson forehead mark
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.ellipse(-6, -2, 2.5, 1.3, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#be185d';
  ctx.beginPath();
  ctx.ellipse(-10.5, -4.5, 2, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(-15, -0.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.82, flashAlpha);
    ctx.fillStyle = '#fdf2f8';
    ctx.beginPath();
    ctx.ellipse(-2, -38 + breath, 24, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 3. THANH LONG CỔ THẦN (azure_dragon — 17 Undulating Segments, NO heavy blur!)
 * ========================================================================== */
function drawAzureDragonModel(
  ctx: CanvasRenderingContext2D,
  opts: DrawMythicBeastBossOpts,
): void {
  const { x, floorY, scale, time, swing, flashAlpha, auraIntensity, defeatedProg } = opts;

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 18 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.74);
  }

  // Swirling celestial jade cloud cushion underneath dragon
  const cloudPuffs: Array<[number, number, number]> = [
    [-16, -8, 16],
    [4, -10, 18],
    [22, -7, 15],
    [-4, -2, 16],
  ];
  for (let c = 0; c < cloudPuffs.length; c++) {
    const [cx, cy, cr] = cloudPuffs[c];
    ctx.fillStyle = 'rgba(204, 251, 241, 0.24)';
    ctx.beginPath();
    ctx.arc(cx + Math.sin(time * 2 + c) * 3, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- 17 Articulated Undulating Eastern Dragon Segments (tail -> neck) ---
  const segCount = 17;
  const segPts: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < segCount; i++) {
    const frac = i / (segCount - 1); // 0 = head/neck front-left, 1 = tail tip back-right
    const sx = -24 + frac * 56 + Math.sin(time * 3.2 - i * 0.48) * (4.5 + swing * 2);
    const sy =
      -62 +
      Math.sin(frac * Math.PI * 1.9 - time * 2.9) * (16 + swing * 4) +
      frac * 18;
    const r = Math.max(3.6, 12.2 * (1 - frac * 0.68));
    segPts.push({ x: sx, y: sy, r });
  }

  // Draw segments back-to-front so neck/head overlap naturally
  for (let i = segCount - 1; i >= 0; i--) {
    const seg = segPts[i];
    // Gold dorsal mane fin spike on alternating segments
    if (i % 2 === 0 && i > 0 && i < segCount - 2) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(seg.x, seg.y - seg.r * 0.7);
      ctx.lineTo(seg.x + 5, seg.y - seg.r - 6);
      ctx.lineTo(seg.x + 9, seg.y - seg.r * 0.4);
      ctx.closePath();
      ctx.fill();
    }

    // Outer deep-jade scale rim (2-pass stroke feel, zero shadowBlur)
    ctx.fillStyle = i % 2 === 0 ? '#0d9488' : '#0f766e';
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(seg.x, seg.y, seg.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream-gold underbelly scale highlight
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(seg.x - 1, seg.y + seg.r * 0.45, seg.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clawed front talon holding the glowing Dragon Thunder-Water Pearl
  const pearlX = -38 - swing * 6;
  const pearlY = -44 + Math.sin(time * 4.2) * 3;
  // 2-pass glowing pearl (zero shadowBlur)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.beginPath();
  ctx.arc(pearlX, pearlY, 13.5 + auraIntensity * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(pearlX, pearlY, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dragon talon reaching left toward pearl
  ctx.strokeStyle = '#14b8a6';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(segPts[2].x, segPts[2].y + 4);
  ctx.lineTo(pearlX + 6, pearlY + 4);
  ctx.stroke();

  // --- Majestic Azure Dragon Head (facing LEFT) ---
  const head = segPts[0];
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(-0.08 + swing * 0.14);

  // Ancient branching golden stag antlers (sừng cổ đại)
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -7);
  ctx.lineTo(14, -22);
  ctx.lineTo(22, -26);
  ctx.moveTo(11, -18);
  ctx.lineTo(9, -27);
  ctx.stroke();

  // Flowing gold-white mane behind head
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(4, -6);
  ctx.quadraticCurveTo(18, -10, 22, 4);
  ctx.lineTo(14, 10);
  ctx.lineTo(4, 6);
  ctx.closePath();
  ctx.fill();

  // Jade snout & jaw
  ctx.fillStyle = '#0d9488';
  ctx.strokeStyle = '#5eead4';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.quadraticCurveTo(-8, -12, 9, -8);
  ctx.quadraticCurveTo(12, 2, 4, 8);
  ctx.lineTo(-18, 6 + swing * 5); // mouth opens slightly when attacking
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing golden-cyan dragon eye
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.ellipse(-6, -4, 3, 1.9, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Flowing golden whiskers (râu rồng)
  ctx.beginPath();
  ctx.moveTo(-18, 1);
  ctx.bezierCurveTo(-30, -2, -32, 10 + Math.sin(time * 5) * 4, -22, 14);
  strokeGlowPath(ctx, '#facc15', 3.2, 0.35, '#fef9c3', 1.4, 1);

  ctx.restore();

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.8, flashAlpha);
    ctx.fillStyle = '#ecfeff';
    ctx.beginPath();
    ctx.ellipse(-2, -52, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* ==========================================================================
 * 9-SKILL VFX UPDATE & DRAW PASS
 * ========================================================================== */
export interface UpdateMythicBeastVfxParams {
  dt: number;
  rawDt: number;
  elapsedSim: number;
  width: number;
  height: number;
}

export function updateAndDrawMythicBeastBossVfx(
  ctx: CanvasRenderingContext2D,
  state: MythicBeastBossVfxState,
  params: UpdateMythicBeastVfxParams,
): void {
  const { dt, rawDt, elapsedSim, width } = params;

  state.castGlow = Math.max(0, state.castGlow - rawDt * 2.2);
  if (state.skyDim > 0.005) {
    ctx.save();
    ctx.fillStyle = state.skyDimColor;
    ctx.globalAlpha = state.skyDim;
    ctx.fillRect(0, 0, width, params.height);
    ctx.restore();
    state.skyDim = Math.max(0, state.skyDim - rawDt * 0.72);
  }

  for (let i = state.effects.length - 1; i >= 0; i--) {
    const ef = state.effects[i];
    ef.elapsed += dt;
    const t = Math.min(1, ef.elapsed / ef.duration);

    if (ef.bossId === 'giant_ape') {
      drawGiantApeSkillVfx(ctx, state, ef, t, elapsedSim);
    } else if (ef.bossId === 'nine_tailed_fox') {
      drawFoxSkillVfx(ctx, state, ef, t, elapsedSim);
    } else {
      drawDragonSkillVfx(ctx, state, ef, t, elapsedSim);
    }

    if (ef.elapsed >= ef.duration) {
      state.effects.splice(i, 1);
    }
  }

  // Particles (strictly capped <= 60)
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
      ctx.moveTo(-p.size, -p.size * 0.3);
      ctx.lineTo(0, -p.size);
      ctx.lineTo(p.size, -p.size * 0.2);
      ctx.lineTo(p.size * 0.6, p.size * 0.8);
      ctx.lineTo(-p.size * 0.7, p.size * 0.6);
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

  // Skill callout badge (~1.15s)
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

    ctx.fillStyle = 'rgba(20, 16, 22, 0.86)';
    ctx.strokeStyle = state.calloutColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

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

/* --- Thái Cổ Cự Viên VFX --- */
function drawGiantApeSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: MythicBeastBossVfxState,
  ef: ActiveMythicBeastEffect,
  t: number,
  _elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Chấn Địa Nộ Chùy — seismic wave + rising jagged stone spikes
    const waveP = Math.min(1, t / 0.56);
    const fade = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
    const headX = ef.botBaseX - 24 * s + (px - 20 * s - (ef.botBaseX - 24 * s)) * waveP;

    // Ground seismic streak (2-pass stroke)
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(ef.botBaseX - 20 * s, ef.floorY - 3 * s);
    ctx.lineTo(headX, ef.floorY - 3 * s);
    strokeGlowPath(ctx, '#f97316', 14 * s, 0.35, '#fde047', 4.5 * s, 0.95);

    // 5 rising jagged stone spikes sequentially from boss -> player
    const spikeCount = 5;
    for (let i = 0; i < spikeCount; i++) {
      const frac = (i + 1) / spikeCount;
      const sx = ef.botBaseX - 26 * s + (px - (ef.botBaseX - 26 * s)) * frac;
      const localP = Math.max(0, Math.min(1, (t - frac * 0.26) / 0.22));
      if (localP <= 0) continue;
      const sh = (24 + (i % 2) * 14) * s * Math.sin(localP * Math.PI * 0.65);
      ctx.fillStyle = '#57534e';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx - 10 * s, ef.floorY);
      ctx.lineTo(sx - 2 * s, ef.floorY - sh);
      ctx.lineTo(sx + 10 * s, ef.floorY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (!ef.impactFired && t > 0.2) {
      ef.impactFired = true;
      for (let r = 0; r < 10; r++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 44 * s,
          y: ef.floorY - 4 * s,
          vx: (Math.random() - 0.5) * 180,
          vy: -(110 + Math.random() * 140),
          size: (3.2 + Math.random() * 3.8) * Math.min(1.2, s),
          color: r % 3 === 0 ? '#f59e0b' : '#57534e',
          alpha: 0.95,
          life: 0.5,
          maxLife: 0.5,
          gravity: 500,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
        });
      }
    }
  } else if (ef.skillIndex === 1) {
    // Skill 1: Cự Thạch Oanh Kích — giant magma boulder flying in parabolic arc
    const startX = ef.botBaseX - 24 * s;
    const startY = ef.floorY - 60 * s;
    const flyT = Math.min(1, t / 0.52);
    const arcY = -68 * s;
    const bx = startX + (px - startX) * flyT;
    const by =
      startY + (ef.midY - startY) * flyT + Math.sin(flyT * Math.PI) * arcY;

    if (flyT < 1) {
      // Fiery trail ribbon
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo((startX + bx) * 0.5, Math.min(startY, by) - 22 * s, bx, by);
      strokeGlowPath(ctx, '#ef4444', 20 * s, 0.28, '#fde047', 6 * s, 0.85);

      // Giant molten boulder
      ctx.translate(bx, by);
      ctx.rotate(-flyT * Math.PI * 2.5);
      ctx.fillStyle = '#3b241d';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const rad = 18 * s;
      ctx.moveTo(-rad, -rad * 0.2);
      ctx.lineTo(-rad * 0.4, -rad);
      ctx.lineTo(rad * 0.6, -rad * 0.8);
      ctx.lineTo(rad, rad * 0.1);
      ctx.lineTo(rad * 0.4, rad);
      ctx.lineTo(-rad * 0.7, rad * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing lava crack lines
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.5, -rad * 0.3);
      ctx.lineTo(0, rad * 0.1);
      ctx.lineTo(rad * 0.6, -rad * 0.2);
      ctx.stroke();
      ctx.restore();
    } else {
      if (!ef.impactFired) {
        ef.impactFired = true;
        for (let r = 0; r < 12; r++) {
          pushParticle(state, {
            x: px,
            y: ef.midY,
            vx: (Math.random() - 0.5) * 260,
            vy: -(60 + Math.random() * 190),
            size: (3 + Math.random() * 4) * Math.min(1.2, s),
            color: r % 2 === 0 ? '#f97316' : '#57534e',
            alpha: 1,
            life: 0.48,
            maxLife: 0.48,
            gravity: 480,
            kind: r % 2 === 0 ? 'ember' : 'rock',
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 14,
          });
        }
      }
      const exT = (t - 0.52) / 0.48;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - exT);
      ctx.beginPath();
      ctx.arc(px, ef.midY, (18 + exT * 48) * s, 0, Math.PI * 2);
      strokeGlowPath(ctx, '#ef4444', 10 * s, 0.45, '#fde047', 3.5 * s, 1);
      ctx.restore();
    }
  } else {
    // Skill 2: Yêu Vương Cuồng Hống — multiple expanding red-gold acoustic shockwave rings
    const rx = ef.botBaseX - 18 * s;
    const ry = ef.floorY - 70 * s;
    for (let i = 0; i < 4; i++) {
      const rt = (t - i * 0.14) / 0.58;
      if (rt <= 0 || rt >= 1) continue;
      const radX = (22 + rt * 150) * s;
      const radY = (18 + rt * 72) * s;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - rt) * 0.9);
      ctx.beginPath();
      ctx.ellipse(rx - rt * 58 * s, ry + rt * 14 * s, radX * 0.42, radY, 0, Math.PI * 0.45, Math.PI * 1.55);
      strokeGlowPath(ctx, '#ef4444', 9 * s, 0.42, '#fde047', 3.2 * s, 1);
      ctx.restore();
    }
  }
}

/* --- Cửu Vĩ Yêu Hồ VFX --- */
function drawFoxSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: MythicBeastBossVfxState,
  ef: ActiveMythicBeastEffect,
  t: number,
  elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Hồ Hỏa Liên Hoàn — 7 undulating cyan-core pink-rimmed fox-fire orbs
    ef.foxFires.forEach((f) => {
      if (ef.elapsed < f.delay) return;
      const p = Math.min(1, (ef.elapsed - f.delay) / f.duration);
      const bx =
        (1 - p) * (1 - p) * f.startX +
        2 * (1 - p) * p * f.ctrlX +
        p * p * f.targetX;
      const by =
        (1 - p) * (1 - p) * f.startY +
        2 * (1 - p) * p * f.ctrlY +
        p * p * f.targetY +
        Math.sin(p * 8 + f.phase) * f.waveAmp * (1 - p);

      if (p < 1) {
        // 2-pass luminous fox-fire orb (NO shadowBlur)
        ctx.fillStyle = 'rgba(236, 72, 153, 0.34)';
        ctx.beginPath();
        ctx.arc(bx, by, 12.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(bx, by, 7.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath();
        ctx.arc(bx, by, 4.0 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (!f.exploded) {
        f.exploded = true;
        for (let k = 0; k < 4; k++) {
          pushParticle(state, {
            x: f.targetX,
            y: f.targetY,
            vx: (Math.random() - 0.5) * 180,
            vy: (Math.random() - 0.5) * 180,
            size: 2.5,
            color: k % 2 === 0 ? '#67e8f9' : '#ec4899',
            alpha: 1,
            life: 0.28,
            maxLife: 0.28,
            gravity: 100,
            kind: 'spark',
            rot: 0,
            vRot: 0,
          });
        }
      }
    });
  } else if (ef.skillIndex === 1) {
    // Skill 1: Cửu Vĩ Huyễn Ảnh — 9 tail energy sweep ribbons across arena
    const sweepP = Math.min(1, t / 0.48);
    const fade = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
    const startX = ef.botBaseX - 8 * s;
    const endX = startX + (px - 36 * s - startX) * sweepP;

    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 9; i++) {
      const oy = (i - 4) * 9 * s;
      const midY = ef.midY + oy + Math.sin(elapsedSim * 9 + i * 0.7) * 10 * s;
      ctx.beginPath();
      ctx.moveTo(startX, ef.midY + oy * 0.55);
      ctx.quadraticCurveTo((startX + endX) * 0.5, midY - 12 * s, endX, ef.midY + oy * 0.72);
      strokeGlowPath(
        ctx,
        i % 2 === 0 ? '#d946ef' : '#ec4899',
        10 * s,
        0.26,
        '#fdf2f8',
        2.8 * s,
        0.88,
      );
    }
    ctx.restore();
  } else {
    // Skill 2: Thiên Hồ Mị Hoặc Trận — giant pink-white beam + concentric light rings
    const x0 = ef.botBaseX - 18 * s;
    const x1 = Math.max(0, px - 38 * s);
    const y = ef.midY - 4 * s;
    const fade = t < 0.72 ? Math.min(1, t / 0.14) : Math.max(0, (1 - t) / 0.28);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    strokeGlowPath(ctx, '#ec4899', 42 * s, 0.32, '#fce7f3', 18 * s, 0.95);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7 * s;
    ctx.stroke();

    // 4 concentric glowing rings along beam
    for (let r = 0; r < 4; r++) {
      const rx = x0 + (x1 - x0) * (0.16 + r * 0.22);
      ctx.beginPath();
      ctx.ellipse(rx, y, 7 * s, (22 + r * 4) * s, 0, 0, Math.PI * 2);
      strokeGlowPath(ctx, '#d946ef', 5 * s, 0.45, '#ffffff', 2 * s, 1);
    }
    ctx.restore();
  }
}

/* --- Thanh Long Cổ Thần VFX --- */
function drawDragonSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: MythicBeastBossVfxState,
  ef: ActiveMythicBeastEffect,
  t: number,
  elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Long Trảo Xé Mây — 3 sharp jade-teal crescent wind blades
    ef.windBlades.forEach((wb) => {
      if (ef.elapsed < wb.delay) return;
      const p = Math.min(1, (ef.elapsed - wb.delay) / wb.duration);
      const bx = wb.startX + (wb.targetX - wb.startX) * p;
      const by = wb.startY + (wb.targetY - wb.startY) * p;
      const alpha = p < 0.8 ? 0.95 : (1 - p) / 0.2;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(wb.tilt);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.beginPath();
      ctx.arc(8 * s, 0, wb.radius * 0.72, Math.PI * 0.6, Math.PI * 1.4);
      strokeGlowPath(ctx, '#0d9488', 11 * s, 0.36, '#ccfbf1', 3.4 * s, 1);
      ctx.restore();
    });
  } else if (ef.skillIndex === 1) {
    // Skill 1: Cuồng Phong Bạo Vũ — swirling teal water-lightning cyclone sweeping floor
    const travel = Math.min(1, t / 0.72);
    const fade = t < 0.76 ? 1 : Math.max(0, (1 - t) / 0.24);
    const cx = ef.botBaseX - 24 * s + (px - 22 * s - (ef.botBaseX - 24 * s)) * travel;

    ctx.save();
    ctx.globalAlpha = fade;
    // Tornado funnel rings rising from floor
    for (let ring = 0; ring < 7; ring++) {
      const frac = ring / 6;
      const ry = ef.floorY - 6 * s - frac * 84 * s;
      const rw = (16 + frac * 26) * s;
      const rx = cx + Math.sin(elapsedSim * 14 + ring) * 5 * s;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, 5.5 * s, 0, 0, Math.PI * 2);
      strokeGlowPath(
        ctx,
        '#06b6d4',
        7 * s,
        0.28,
        ring % 2 === 0 ? '#a5f3fc' : '#e0f2fe',
        2.1 * s,
        0.85,
      );
    }
    // Electric lightning arc slashing through cyclone
    ctx.beginPath();
    ctx.moveTo(cx - 12 * s, ef.floorY - 88 * s);
    ctx.lineTo(cx + 8 * s, ef.floorY - 56 * s);
    ctx.lineTo(cx - 6 * s, ef.floorY - 28 * s);
    ctx.lineTo(cx + 4 * s, ef.floorY - 4 * s);
    strokeGlowPath(ctx, '#38bdf8', 5.5 * s, 0.45, '#fef9c3', 1.8 * s, 1);
    ctx.restore();

    if (!ef.impactFired && t > 0.28) {
      ef.impactFired = true;
      for (let d = 0; d < 12; d++) {
        pushParticle(state, {
          x: cx + (Math.random() - 0.5) * 32 * s,
          y: ef.floorY - 12 * s,
          vx: -80 + (Math.random() - 0.5) * 180,
          vy: -(90 + Math.random() * 140),
          size: 2.5,
          color: d % 2 === 0 ? '#38bdf8' : '#fef9c3',
          alpha: 0.9,
          life: 0.42,
          maxLife: 0.42,
          gravity: 260,
          kind: 'spark',
          rot: 0,
          vRot: 0,
        });
      }
    }
  } else {
    // Skill 2: Thanh Long Lôi Tức — colossal jade-teal dragon breath beam + white lightning
    const x0 = ef.botBaseX - 38 * s;
    const x1 = Math.max(0, px - 42 * s);
    const y0 = ef.floorY - 62 * s;
    const y1 = ef.midY;
    const fade = t < 0.72 ? Math.min(1, t / 0.14) : Math.max(0, (1 - t) / 0.28);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    strokeGlowPath(ctx, '#06b6d4', 36 * s, 0.34, '#5eead4', 16 * s, 0.95);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6 * s;
    ctx.stroke();

    // Jagged white-cyan lightning streaking along breath beam
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const segs = 7;
    for (let k = 1; k < segs; k++) {
      const f = k / segs;
      const lx = x0 + (x1 - x0) * f;
      const ly =
        y0 + (y1 - y0) * f + Math.sin(elapsedSim * 36 + k * 2.1 + ef.lightningSeed) * 14 * s;
      ctx.lineTo(lx, ly);
    }
    ctx.lineTo(x1, y1);
    strokeGlowPath(ctx, '#38bdf8', 5 * s, 0.5, '#ffffff', 1.8 * s, 1);

    // Impact ring at player
    ctx.beginPath();
    ctx.arc(px, y1, (20 + t * 34) * s, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#14b8a6', 8 * s, 0.4, '#e0f2fe', 2.4 * s, 0.95);
    ctx.restore();
  }
}
