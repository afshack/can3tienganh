/**
 * Pack 4 Legendary Bosses 2D Canvas Renderer (Pure HTML5 Canvas 2D)
 * Strictly follows Goi_4_Boss_HuyenThoai_CuThu.pdf:
 * 1. Tề Thiên Đại Thánh (sun_wukong, Đấu Chiến Thắng Phật)
 * 2. Cự Thú Nguyên Tử — Godzilla (atomic_kaiju, Hủy Diệt Cự Thú — Tối Thượng)
 *
 * Mobile 60fps discipline:
 * - Zero heavy shadowBlur on individual plates/spines; uses 2-pass layered strokes.
 * - Godzilla scales imposing (~55–65% of arena canvas height) clamped strictly below top edge.
 * - Godzilla Atomic Breath: ~0.35s sequential dorsal-spine charge (tail -> nape -> jaws) + ~0.65s beam.
 * - Particle pool strictly capped at <= 60 active particles.
 * - Orientation convention: all bosses stand/hover on the RIGHT and face LEFT (-x).
 */

export type LegendaryBossId = 'sun_wukong' | 'atomic_kaiju';

export interface LegendarySkillMeta {
  name: string;
  accent: string;
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  duration: number;
}

export const LEGENDARY_BOSS_SKILLS: Record<
  LegendaryBossId,
  [LegendarySkillMeta, LegendarySkillMeta, LegendarySkillMeta]
> = {
  sun_wukong: [
    {
      name: 'Kim Cô Bổng Phóng Đại',
      accent: '#facc15',
      isRanged: true,
      shakeTime: 0.44,
      shakeMag: 10.2,
      duration: 0.92,
    },
    {
      name: 'Thất Thập Nhị Biến',
      accent: '#fde047',
      isRanged: true,
      shakeTime: 0.36,
      shakeMag: 8.4,
      duration: 0.94,
    },
    {
      name: 'Hỏa Nhãn Kim Tinh',
      accent: '#f97316',
      isRanged: true,
      shakeTime: 0.48,
      shakeMag: 11.2,
      duration: 0.98,
    },
  ],
  atomic_kaiju: [
    {
      name: 'Cự Vĩ Hoành Tảo',
      accent: '#38bdf8',
      isRanged: true,
      shakeTime: 0.4,
      shakeMag: 9.8,
      duration: 0.86,
    },
    {
      name: 'Xung Chấn Hạt Nhân',
      accent: '#0ea5e9',
      isRanged: true,
      shakeTime: 0.5,
      shakeMag: 11.8,
      duration: 0.96,
    },
    {
      name: 'Hơi Thở Nguyên Tử',
      accent: '#7dd3fc',
      isRanged: true,
      shakeTime: 0.68,
      shakeMag: 13.6,
      duration: 1.0, // ~0.35s tail->nape charge + ~0.65s plasma beam
    },
  ],
};

export function isLegendaryBoss(bossId: string): bossId is LegendaryBossId {
  return bossId === 'sun_wukong' || bossId === 'atomic_kaiju';
}

export function resolveLegendarySkillIndex(
  botHp: number,
  maxBotHp: number,
  attackTurn: number,
): 0 | 1 | 2 {
  const ratio = maxBotHp > 0 ? botHp / maxBotHp : 1;
  if (ratio < 0.3) return 2;
  if (ratio <= 0.65) return attackTurn % 2 === 0 ? 1 : 2;
  return (attackTurn % 3) as 0 | 1 | 2;
}

/** Computes Godzilla's towering scale (55–65% of canvas height) safely below top edge */
function computeGodzillaScale(floorY: number, canvasHeight: number): number {
  const modelHeight = 112;
  const targetH = canvasHeight * 0.6;
  const maxSafeH = Math.max(72, floorY - 10);
  return Math.max(0.65, Math.min(targetH / modelHeight, maxSafeH / modelHeight));
}

const MAX_PARTICLES = 60;

interface LegendaryParticle {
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
  kind: 'spark' | 'rock' | 'ember';
  rot: number;
  vRot: number;
}

interface ActiveLegendaryEffect {
  bossId: LegendaryBossId;
  skillIndex: 0 | 1 | 2;
  elapsed: number;
  duration: number;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  charScale: number;
  canvasWidth: number;
  canvasHeight: number;
  impactFired: boolean;
}

export interface LegendaryBossVfxState {
  activeSkillIndex: 0 | 1 | 2;
  castGlow: number;
  atomicChargeProgress: number; // 0..1 sweeping tail -> nape during Atomic Breath
  atomicBeamActive: boolean;
  effects: ActiveLegendaryEffect[];
  particles: LegendaryParticle[];
  calloutText: string;
  calloutColor: string;
  calloutLife: number;
  calloutMaxLife: number;
  skyDim: number;
  skyDimColor: string;
}

export function createLegendaryBossVfxState(): LegendaryBossVfxState {
  return {
    activeSkillIndex: 0,
    castGlow: 0,
    atomicChargeProgress: 0,
    atomicBeamActive: false,
    effects: [],
    particles: [],
    calloutText: '',
    calloutColor: '#facc15',
    calloutLife: 0,
    calloutMaxLife: 1.15,
    skyDim: 0,
    skyDimColor: '#0b1220',
  };
}

export function resetLegendaryBossVfxState(state: LegendaryBossVfxState): void {
  state.activeSkillIndex = 0;
  state.castGlow = 0;
  state.atomicChargeProgress = 0;
  state.atomicBeamActive = false;
  state.effects = [];
  state.particles = [];
  state.calloutText = '';
  state.calloutLife = 0;
  state.skyDim = 0;
}

function pushParticle(
  state: LegendaryBossVfxState,
  p: LegendaryParticle,
): void {
  if (state.particles.length >= MAX_PARTICLES) {
    state.particles.shift();
  }
  state.particles.push(p);
}

/** 2-pass layered glow stroke (smooth 60fps on mobile without heavy shadowBlur) */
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

export interface TriggerLegendaryBossParams {
  bossId: LegendaryBossId;
  skillIndex: 0 | 1 | 2;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  charScale: number;
  canvasWidth: number;
  canvasHeight: number;
}

export function triggerLegendaryBossAttack(
  state: LegendaryBossVfxState,
  params: TriggerLegendaryBossParams,
): {
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  sparkColors: string[];
  skillName: string;
} {
  const meta = LEGENDARY_BOSS_SKILLS[params.bossId][params.skillIndex];
  state.activeSkillIndex = params.skillIndex;
  state.castGlow = 1.0;
  state.calloutText = meta.name;
  state.calloutColor = meta.accent;
  state.calloutMaxLife = 1.15;
  state.calloutLife = 1.15;

  if (params.bossId === 'atomic_kaiju' && params.skillIndex === 2) {
    state.atomicChargeProgress = 0.01;
    state.atomicBeamActive = false;
    state.skyDim = Math.max(state.skyDim, 0.34);
    state.skyDimColor = '#041326';
  } else if (params.bossId === 'atomic_kaiju' && params.skillIndex === 1) {
    state.skyDim = Math.max(state.skyDim, 0.28);
    state.skyDimColor = '#061a30';
  } else if (params.bossId === 'sun_wukong' && params.skillIndex === 2) {
    state.skyDim = Math.max(state.skyDim, 0.26);
    state.skyDimColor = '#281104';
  }

  state.effects.push({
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
    canvasHeight: params.canvasHeight,
    impactFired: false,
  });
  if (state.effects.length > 3) {
    state.effects.shift();
  }

  const sparkColors =
    params.bossId === 'sun_wukong'
      ? ['#facc15', '#f97316', '#fef08a']
      : ['#38bdf8', '#0ea5e9', '#e0f2fe'];

  return {
    isRanged: meta.isRanged,
    shakeTime: meta.shakeTime,
    shakeMag: meta.shakeMag,
    sparkColors,
    skillName: meta.name,
  };
}

export interface DrawLegendaryBossOpts {
  bossId: LegendaryBossId;
  x: number;
  floorY: number;
  canvasHeight: number;
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  auraIntensity: number;
  attackProgress: number;
  defeatedProg: number;
  skillIndex: 0 | 1 | 2;
  atomicChargeProgress: number;
  atomicBeamActive: boolean;
}

export function drawLegendaryBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawLegendaryBossOpts,
): void {
  if (opts.bossId === 'sun_wukong') {
    drawSunWukongModel(ctx, opts);
  } else {
    drawGodzillaModel(ctx, opts);
  }
}

/* ==========================================================================
 * 1. TỀ THIÊN ĐẠI THÁNH (sun_wukong — Đấu Chiến Thắng Phật)
 * ========================================================================== */
function drawSunWukongModel(
  ctx: CanvasRenderingContext2D,
  opts: DrawLegendaryBossOpts,
): void {
  const { x, floorY, scale, time, lean, swing, flashAlpha, auraIntensity, defeatedProg, skillIndex } = opts;
  const hover = Math.sin(time * 2.8) * 3.8;
  const isFireRing = skillIndex === 2 && (swing > 0.1 || auraIntensity > 0.2);

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.42);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Soft ground shadow beneath hovering cloud
  ctx.fillStyle = 'rgba(30, 18, 6, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 28, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Translate up onto golden Cân Đẩu Vân
  ctx.save();
  ctx.translate(0, -10 + hover);

  // --- Golden Sommersault Cloud (Cân Đẩu Vân) ---
  ctx.save();
  const cloudPuffs: Array<[number, number, number]> = [
    [-22, 4, 9.5],
    [-10, 0, 12],
    [4, 2, 11.5],
    [18, 3, 10],
    [29, 0, 7.5],
    [-2, 8, 10],
    [12, 8, 9],
  ];
  for (let i = 0; i < cloudPuffs.length; i++) {
    const [cx, cy, cr] = cloudPuffs[i];
    const cg = ctx.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, cr);
    cg.addColorStop(0, '#fef9c3');
    cg.addColorStop(0.6, '#facc15');
    cg.addColorStop(1, '#b45309');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, cr + Math.sin(time * 3.5 + i) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Blazing ring of fire around cloud when Skill 2 active
  if (isFireRing) {
    ctx.save();
    ctx.translate(0, -28);
    ctx.rotate(time * 5.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 30, 0.15, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#ef4444', 12, 0.42, '#fde047', 4, 0.95);
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(lean * 0.6);

  // Monkey tail curving back-right
  ctx.beginPath();
  ctx.moveTo(10, -22);
  ctx.bezierCurveTo(26, -24, 32, -38 + Math.sin(time * 4) * 5, 22, -46);
  strokeGlowPath(ctx, '#92400e', 5.2, 0.95, '#eab308', 2.4, 0.95);

  // Flowing Crimson Cape (áo choàng đỏ) billowing right
  const wave = Math.sin(time * 5.4);
  const capeG = ctx.createLinearGradient(0, -52, 38, -8);
  capeG.addColorStop(0, '#b91c1c');
  capeG.addColorStop(0.6, '#ef4444');
  capeG.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = capeG;
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, -52);
  ctx.quadraticCurveTo(20, -48 + wave * 3, 38, -32 + wave * 5);
  ctx.lineTo(30, -18 + wave * 3);
  ctx.lineTo(36, -10);
  ctx.lineTo(18, -16 + wave * 2);
  ctx.lineTo(8, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden Armored Boots & Legs
  ctx.fillStyle = '#b45309';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-14, -22, 8.5, 20, 3);
  ctx.roundRect(4, -22, 8.5, 20, 3);
  ctx.fill();
  ctx.stroke();

  // Tiger-pelt waist kilt (khố da hổ)
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12, -28);
  ctx.lineTo(12, -28);
  ctx.lineTo(15, -14);
  ctx.lineTo(-14, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Tiger stripes
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7, -27);
  ctx.lineTo(-4, -18);
  ctx.moveTo(1, -27);
  ctx.lineTo(3, -17);
  ctx.moveTo(8, -27);
  ctx.lineTo(10, -18);
  ctx.stroke();

  // Golden Chainmail Armor Torso (Hoàng Kim Tỏa Tử Giáp)
  const armorG = ctx.createLinearGradient(-13, -52, 13, -26);
  armorG.addColorStop(0, '#fef08a');
  armorG.addColorStop(0.5, '#eab308');
  armorG.addColorStop(1, '#92400e');
  ctx.fillStyle = armorG;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-13, -50);
  ctx.lineTo(13, -50);
  ctx.lineTo(10, -28);
  ctx.lineTo(-10, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Emerald jade chest gem
  ctx.fillStyle = '#10b981';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -40, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ornate golden shoulder pauldrons
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#78350f';
  ctx.beginPath();
  ctx.ellipse(-13, -49, 7, 5, -0.3, 0, Math.PI * 2);
  ctx.ellipse(13, -49, 7, 5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ruyi Jingu Bang (Như Ý Kim Cô Bổng) blazing at both tips!
  ctx.save();
  ctx.translate(-10, -38);
  ctx.rotate(0.45 - swing * 1.15);
  // Crimson staff shaft
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-36, -2.8, 74, 5.6, 2.8);
  ctx.fill();
  ctx.stroke();
  // Ornate gold end-caps
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.fillRect(-38, -3.8, 12, 7.6);
  ctx.strokeRect(-38, -3.8, 12, 7.6);
  ctx.fillRect(28, -3.8, 12, 7.6);
  ctx.strokeRect(28, -3.8, 12, 7.6);
  // Flickering fire aura at both tips (2-pass circles, no heavy blur)
  const tipPulse = 1 + Math.sin(time * 16) * 0.16 + swing * 0.35;
  [-38, 40].forEach((tx) => {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
    ctx.beginPath();
    ctx.arc(tx, 0, 8.5 * tipPulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(tx, 0, 4.2 * tipPulse, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Fierce Monkey King Head facing LEFT
  ctx.save();
  ctx.translate(-2, -60);
  // Golden fur ruff
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Peach heart face mask
  ctx.fillStyle = '#fde6c4';
  ctx.beginPath();
  ctx.ellipse(-3.5, 1, 6, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Golden Fiery Eyes (Hỏa Nhãn Kim Tinh)
  ctx.fillStyle = skillIndex === 2 ? '#fef08a' : '#facc15';
  ctx.beginPath();
  ctx.ellipse(-6.2, -0.8, 2.2, 1.4, -0.15, 0, Math.PI * 2);
  ctx.fill();
  if (skillIndex === 2 && swing > 0.1) {
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(-34, -6);
    strokeGlowPath(ctx, '#f97316', 5, 0.45, '#fef08a', 2, 1);
  }
  // Golden Phoenix-Wing Crown (mũ Phượng Sí)
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#78350f';
  ctx.beginPath();
  ctx.moveTo(-10, -5);
  ctx.lineTo(-6, -13);
  ctx.lineTo(0, -10);
  ctx.lineTo(6, -14);
  ctx.lineTo(9, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2 VERY LONG Curved Pheasant Plumes (2 lông trĩ dài uốn lượn)
  const pSway = Math.sin(time * 3.6) * 5;
  for (let p = 0; p < 2; p++) {
    ctx.beginPath();
    ctx.moveTo(2 + p * 2, -12);
    ctx.bezierCurveTo(
      14,
      -34 - p * 5,
      36,
      -30 - p * 6 + pSway,
      54 + p * 4,
      -10 + pSway * 1.4,
    );
    strokeGlowPath(
      ctx,
      '#92400e',
      3.8,
      0.7,
      p === 0 ? '#fde68a' : '#f59e0b',
      1.7,
      0.95,
    );
  }
  ctx.restore();

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.82, flashAlpha);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.ellipse(0, -34, 24, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 2. CỰ THÚ NGUYÊN TỬ — GODZILLA (atomic_kaiju, Towering 55–65% Height!)
 * ========================================================================== */
function drawGodzillaModel(
  ctx: CanvasRenderingContext2D,
  opts: DrawLegendaryBossOpts,
): void {
  const {
    x,
    floorY,
    canvasHeight,
    time,
    lean,
    swing,
    flashAlpha,
    auraIntensity,
    defeatedProg,
    skillIndex,
    atomicChargeProgress,
    atomicBeamActive,
  } = opts;

  // Towering scale clamped safely below canvas top edge!
  const gScale = computeGodzillaScale(floorY, canvasHeight);
  const breath = Math.sin(time * 2.1) * 1.6;
  const isPulse = skillIndex === 1 && (swing > 0.1 || auraIntensity > 0.25);
  const jawOpen =
    atomicBeamActive || (skillIndex === 2 && atomicChargeProgress > 0.7) ? 1 : 0;

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * gScale);
  ctx.scale(gScale, gScale);

  if (defeatedProg > 0.01) {
    ctx.rotate(defeatedProg * 0.28);
    ctx.globalAlpha = Math.max(0.22, 1 - defeatedProg * 0.72);
  }

  // Heavy ground shadow & ambient cyan radioactive mist
  ctx.fillStyle = 'rgba(10, 18, 28, 0.56)';
  ctx.beginPath();
  ctx.ellipse(6, 2, 46, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let m = 0; m < 4; m++) {
    const mx = -28 + m * 22 + Math.sin(time * 1.8 + m) * 5;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.beginPath();
    ctx.ellipse(mx, -3, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.rotate(lean * 0.28);

  // --- Long Powerful Sweeping Tail extending RIGHT and curling UP ---
  const tailWhip = skillIndex === 0 ? Math.sin(swing * Math.PI) * 12 : 0;
  ctx.fillStyle = '#2c333b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, -24);
  ctx.quadraticCurveTo(38, -14 + tailWhip, 56, -34 + tailWhip);
  ctx.quadraticCurveTo(64, -50 + tailWhip, 58, -68 + Math.sin(time * 2.5) * 4);
  ctx.quadraticCurveTo(50, -50 + tailWhip, 42, -32 + tailWhip);
  ctx.quadraticCurveTo(26, -24, 14, -40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // --- Iconic Dorsal Spines (tail tip -> lower -> upper -> nape!) ---
  // Sequential lighting from index 0 (tail tip) up to last index (nape)!
  const spines: Array<[number, number, number, number]> = [
    [57, -60, 7, -0.3], // 0 tail tip
    [53, -47, 9, -0.2],
    [47, -36, 11, 0.05],
    [39, -28, 13, 0.3],
    [28, -32, 16, 0.45],
    [22, -46, 20, 0.6],
    [18, -61, 22, 0.55], // tallest mid-back spine
    [14, -75, 19, 0.4],
    [8, -87, 15, 0.2], // upper back
    [2, -97, 11, 0.05], // nape
  ];
  spines.forEach(([sx, sy, sh, tilt], idx) => {
    const orderFrac = idx / (spines.length - 1);
    // Sequential charge glow during Atomic Breath!
    let spineGlow = isPulse ? 1 : 0.28 + Math.sin(time * 3 + idx * 0.4) * 0.08;
    if (atomicBeamActive) {
      spineGlow = 1;
    } else if (atomicChargeProgress > 0.01) {
      const wave = (atomicChargeProgress - orderFrac * 0.72) / 0.26;
      spineGlow = Math.max(spineGlow, Math.min(1, Math.max(0, wave)));
    }

    ctx.save();
    ctx.translate(sx, sy + (idx > 3 ? breath : 0));
    ctx.rotate(tilt);
    // Outer translucent glow halo when lit (no heavy shadowBlur)
    if (spineGlow > 0.35) {
      ctx.fillStyle = `rgba(56, 189, 248, ${spineGlow * 0.38})`;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(sh * 0.85, -sh * 0.45);
      ctx.lineTo(4, 10);
      ctx.closePath();
      ctx.fill();
    }
    // Crisp jagged maple-leaf dorsal crystal
    ctx.fillStyle =
      spineGlow > 0.65 ? '#7dd3fc' : spineGlow > 0.35 ? '#0284c7' : '#334155';
    ctx.strokeStyle = spineGlow > 0.55 ? '#e0f2fe' : '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(sh * 0.72, -sh * 0.42);
    ctx.lineTo(sh * 0.48, -sh * 0.06);
    ctx.lineTo(sh * 0.66, sh * 0.1);
    ctx.lineTo(2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  // Back thick reptilian leg
  ctx.fillStyle = '#242a32';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(2, -32, 22, 31, 8);
  ctx.fill();
  ctx.stroke();

  // Massive Obsidian-Charcoal Kaiju Torso & Chest
  const bodyG = ctx.createLinearGradient(-22, -96, 26, -12);
  bodyG.addColorStop(0, '#475569');
  bodyG.addColorStop(0.45, '#2c333b');
  bodyG.addColorStop(1, '#111827');
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(-18, -32);
  ctx.quadraticCurveTo(-24, -64 + breath, -12, -88 + breath);
  ctx.quadraticCurveTo(-4, -104 + breath, 10, -96 + breath);
  ctx.quadraticCurveTo(24, -72 + breath, 24, -40);
  ctx.quadraticCurveTo(22, -16, 4, -16);
  ctx.lineTo(-14, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Front massive thigh & clawed foot
  ctx.fillStyle = '#333b45';
  ctx.beginPath();
  ctx.ellipse(-6, -24, 15, 19, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#272e36';
  ctx.beginPath();
  ctx.roundRect(-20, -14, 24, 13, 4);
  ctx.fill();
  ctx.stroke();
  // Heavy bone-grey claws
  ctx.fillStyle = '#cbd5e1';
  for (let c = 0; c < 3; c++) {
    ctx.beginPath();
    ctx.moveTo(-20 + c * 6, -2);
    ctx.lineTo(-24 + c * 6, -1);
    ctx.lineTo(-19 + c * 6, -6);
    ctx.closePath();
    ctx.fill();
  }

  // Ribbed chest scale ridge highlights
  ctx.strokeStyle = isPulse ? '#7dd3fc' : 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = isPulse ? 1.8 : 1.1;
  for (let r = 0; r < 5; r++) {
    const ry = -72 + r * 9 + breath;
    ctx.beginPath();
    ctx.moveTo(-16, ry);
    ctx.quadraticCurveTo(-4, ry + 3, 6, ry);
    ctx.stroke();
  }

  // Muscular clawed arm reaching LEFT
  ctx.fillStyle = '#374151';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-14, -68 + breath);
  ctx.lineTo(-28, -56 + breath);
  ctx.lineTo(-24, -48 + breath);
  ctx.lineTo(-10, -56 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Claws
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(-28, -56 + breath);
  ctx.lineTo(-34, -52 + breath);
  ctx.lineTo(-26, -51 + breath);
  ctx.closePath();
  ctx.fill();

  // --- Fierce Kaiju Head facing LEFT (jaws open wide during Atomic Breath!) ---
  ctx.save();
  ctx.translate(-12, -92 + breath);
  // Upper skull & snout
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.quadraticCurveTo(-10, -14, 10, -11);
  ctx.lineTo(14, 2);
  ctx.lineTo(-18, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Lower jaw (drops open for Atomic Breath!)
  ctx.save();
  ctx.rotate(-jawOpen * 0.38);
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.lineTo(8, 2);
  ctx.lineTo(6, 9);
  ctx.lineTo(-14, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Glowing neon-blue atomic maw core during charge/fire
  if (jawOpen > 0.5) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.beginPath();
    ctx.arc(-14, 4, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(-14, 4, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Intense cyan eye
  ctx.fillStyle = atomicBeamActive || isPulse ? '#e0f2fe' : '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(-6, -6.5, 2.4, 1.4, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hit flash
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.8, flashAlpha);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(0, -54, 34, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 6-SKILL VFX UPDATE & DRAW PASS
 * ========================================================================== */
export interface UpdateLegendaryVfxParams {
  dt: number;
  rawDt: number;
  elapsedSim: number;
  width: number;
  height: number;
}

export function updateAndDrawLegendaryBossVfx(
  ctx: CanvasRenderingContext2D,
  state: LegendaryBossVfxState,
  params: UpdateLegendaryVfxParams,
): void {
  const { dt, rawDt, elapsedSim, width } = params;

  state.castGlow = Math.max(0, state.castGlow - rawDt * 2.2);
  state.atomicBeamActive = false;
  let maxCharge = 0;

  if (state.skyDim > 0.005) {
    ctx.save();
    ctx.fillStyle = state.skyDimColor;
    ctx.globalAlpha = state.skyDim;
    ctx.fillRect(0, 0, width, params.height);
    ctx.restore();
    state.skyDim = Math.max(0, state.skyDim - rawDt * 0.65);
  }

  for (let i = state.effects.length - 1; i >= 0; i--) {
    const ef = state.effects[i];
    ef.elapsed += dt;
    const t = Math.min(1, ef.elapsed / ef.duration);

    if (ef.bossId === 'sun_wukong') {
      drawSunWukongSkillVfx(ctx, state, ef, t, elapsedSim);
    } else {
      const ch = drawGodzillaSkillVfx(ctx, state, ef, t, elapsedSim);
      maxCharge = Math.max(maxCharge, ch.charge);
      if (ch.beam) state.atomicBeamActive = true;
    }

    if (ef.elapsed >= ef.duration) {
      state.effects.splice(i, 1);
    }
  }
  state.atomicChargeProgress = maxCharge;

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

  // Callout badge (~1.15s)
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

    ctx.fillStyle = 'rgba(18, 16, 22, 0.88)';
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

/* --- Sun Wukong VFX --- */
function drawSunWukongSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: LegendaryBossVfxState,
  ef: ActiveLegendaryEffect,
  t: number,
  elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Kim Cô Bổng Phóng Đại — colossal golden pillar slamming straight down
    const slamP = Math.min(1, t / 0.24);
    const fade = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
    const topY = -28;
    const bottomY = topY + (ef.floorY - topY) * (1 - Math.pow(1 - slamP, 3));
    const pillarW = 28 * s;

    if (slamP >= 1 && !ef.impactFired) {
      ef.impactFired = true;
      for (let r = 0; r < 14; r++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 48 * s,
          y: ef.floorY - 4 * s,
          vx: (Math.random() - 0.5) * 240,
          vy: -(110 + Math.random() * 170),
          size: (3.2 + Math.random() * 4) * Math.min(1.2, s),
          color: r % 3 === 0 ? '#facc15' : '#78716c',
          alpha: 0.95,
          life: 0.52,
          maxLife: 0.52,
          gravity: 520,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
        });
      }
    }

    ctx.save();
    ctx.globalAlpha = fade;
    const pg = ctx.createLinearGradient(px - pillarW * 0.5, 0, px + pillarW * 0.5, 0);
    pg.addColorStop(0, '#92400e');
    pg.addColorStop(0.35, '#fde047');
    pg.addColorStop(0.65, '#f59e0b');
    pg.addColorStop(1, '#78350f');
    ctx.fillStyle = pg;
    ctx.fillRect(px - pillarW * 0.5, topY, pillarW, bottomY - topY);
    // Decorative crimson-gold band near base
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(px - pillarW * 0.56, bottomY - 18 * s, pillarW * 1.12, 8 * s);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - pillarW * 0.5, topY, pillarW, bottomY - topY);

    if (slamP >= 0.9) {
      const sw = (t - 0.22) / 0.78;
      ctx.beginPath();
      ctx.ellipse(px, ef.floorY - 3 * s, (24 + sw * 84) * s, (7 + sw * 18) * s, 0, 0, Math.PI * 2);
      strokeGlowPath(ctx, '#f97316', 8 * s, Math.max(0, 0.7 * (1 - sw)), '#fef08a', 2.8 * s, Math.max(0, 1 - sw));
    }
    ctx.restore();
  } else if (ef.skillIndex === 1) {
    // Skill 1: Thất Thập Nhị Biến — 4 golden translucent monkey clones charging left
    for (let c = 0; c < 4; c++) {
      const delay = c * 0.08;
      if (ef.elapsed < delay) continue;
      const p = Math.min(1, (ef.elapsed - delay) / 0.46);
      const cx = ef.botBaseX - 20 * s + (px - 32 * s - (ef.botBaseX - 20 * s)) * p;
      const cy = ef.floorY - (6 + (c % 2) * 16) * s - Math.sin(p * Math.PI) * 18 * s;
      const alpha = p < 0.12 ? p / 0.12 : p > 0.78 ? (1 - p) / 0.22 : 0.82;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      // Golden speed streak behind clone
      ctx.beginPath();
      ctx.moveTo(cx + 38 * s, cy - 22 * s);
      ctx.lineTo(cx, cy - 22 * s);
      strokeGlowPath(ctx, '#eab308', 10 * s, 0.34, '#fef9c3', 3 * s, 0.85);

      // Stylized golden monkey clone silhouette wielding staff
      ctx.translate(cx, cy);
      ctx.scale(s * 0.88, s * 0.88);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, -24, 9, 14, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-5, -40, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Charging golden staff thrust forward
      ctx.beginPath();
      ctx.moveTo(14, -22);
      ctx.lineTo(-32, -26);
      strokeGlowPath(ctx, '#f97316', 5, 0.45, '#fef08a', 2.4, 1);
      ctx.restore();
    }
  } else {
    // Skill 2: Hỏa Nhãn Kim Tinh & Vòng Lửa — flaming ring dive + golden lightning burst
    const fade = t < 0.68 ? 1 : Math.max(0, (1 - t) / 0.32);
    if (!ef.impactFired && t > 0.22) {
      ef.impactFired = true;
      for (let k = 0; k < 14; k++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 40 * s,
          y: ef.floorY - 6 * s,
          vx: (Math.random() - 0.5) * 230,
          vy: -(90 + Math.random() * 165),
          size: 2.8,
          color: k % 2 === 0 ? '#facc15' : '#f97316',
          alpha: 1,
          life: 0.44,
          maxLife: 0.44,
          gravity: 260,
          kind: 'spark',
          rot: 0,
          vRot: 0,
        });
      }
    }

    ctx.save();
    ctx.globalAlpha = fade;
    // Giant blazing fire ring sweeping onto player
    ctx.beginPath();
    ctx.ellipse(px + 22 * s, ef.midY - 8 * s, 58 * s, 32 * s, -0.25, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#ef4444', 13 * s, 0.4, '#fde047', 4.5 * s, 0.96);

    // Golden-amber lightning bolts striking impact crater
    for (let b = 0; b < 3; b++) {
      const bx = px + (b - 1) * 28 * s;
      ctx.beginPath();
      ctx.moveTo(bx + Math.sin(elapsedSim * 18 + b) * 12, -10);
      ctx.lineTo(bx - 8 * s, ef.midY - 12 * s);
      ctx.lineTo(bx + 7 * s, ef.midY + 12 * s);
      ctx.lineTo(bx, ef.floorY - 2);
      strokeGlowPath(ctx, '#f59e0b', 7 * s, 0.45, '#fef9c3', 2.4 * s, 1);
    }
    ctx.restore();
  }
}

/* --- Godzilla VFX --- */
function drawGodzillaSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: LegendaryBossVfxState,
  ef: ActiveLegendaryEffect,
  t: number,
  elapsedSim: number,
): { charge: number; beam: boolean } {
  const s = ef.charScale;
  const gScale = computeGodzillaScale(ef.floorY, ef.canvasHeight);
  const px = ef.playerBaseX + 6 * s;

  if (ef.skillIndex === 0) {
    // Skill 0: Cự Vĩ Hoành Tảo — sweeping electric-blue tail slash across floor
    const p = Math.min(1, t / 0.48);
    const fade = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);

    if (!ef.impactFired && t > 0.18) {
      ef.impactFired = true;
      for (let r = 0; r < 14; r++) {
        pushParticle(state, {
          x: px + (Math.random() - 0.5) * 60 * s,
          y: ef.floorY - 4 * s,
          vx: -100 + (Math.random() - 0.5) * 200,
          vy: -(110 + Math.random() * 170),
          size: (3 + Math.random() * 3.8) * Math.min(1.2, s),
          color: r % 3 === 0 ? '#38bdf8' : '#475569',
          alpha: 0.95,
          life: 0.5,
          maxLife: 0.5,
          gravity: 500,
          kind: 'rock',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
        });
      }
    }

    ctx.save();
    ctx.globalAlpha = fade;
    const sweepX = ef.botBaseX + (px - 36 * s - ef.botBaseX) * p;
    ctx.beginPath();
    ctx.moveTo(ef.botBaseX + 32 * gScale, ef.floorY - 22 * gScale);
    ctx.quadraticCurveTo(
      (ef.botBaseX + sweepX) * 0.5,
      ef.floorY + 12 * s,
      sweepX,
      ef.floorY - 12 * s,
    );
    strokeGlowPath(ctx, '#0284c7', 22 * s, 0.42, '#e0f2fe', 6.5 * s, 0.96);
    ctx.restore();
    return { charge: 0, beam: false };
  }

  if (ef.skillIndex === 1) {
    // Skill 1: Xung Chấn Hạt Nhân — expanding blue spherical nuclear pulse dome + lightning
    const cx = ef.botBaseX;
    const cy = ef.floorY - 56 * gScale;
    const maxR = Math.max(ef.canvasWidth * 0.72, 220);
    const rad = 28 + t * maxR;
    const fade = Math.max(0, 1 - t * 0.92);

    ctx.save();
    ctx.globalAlpha = fade;
    // Translucent sphere pulse
    const pg = ctx.createRadialGradient(cx, cy, rad * 0.6, cx, cy, rad);
    pg.addColorStop(0, 'rgba(14, 165, 233, 0)');
    pg.addColorStop(0.8, 'rgba(56, 189, 248, 0.28)');
    pg.addColorStop(1, 'rgba(224, 242, 254, 0.75)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Expanding shock ring
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#0284c7', 12 * s, 0.45, '#e0f2fe', 3.4 * s, 1);

    // Radiating electric lightning spokes
    for (let l = 0; l < 5; l++) {
      const la = Math.PI * 0.65 + l * 0.28 + Math.sin(elapsedSim * 22 + l) * 0.08;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(la) * rad * 0.55 + (Math.random() - 0.5) * 14,
        cy + Math.sin(la) * rad * 0.55 + (Math.random() - 0.5) * 14,
      );
      ctx.lineTo(cx + Math.cos(la) * rad * 0.96, cy + Math.sin(la) * rad * 0.96);
      strokeGlowPath(ctx, '#38bdf8', 4.5, 0.55, '#ffffff', 1.6, 1);
    }
    ctx.restore();
    return { charge: 0.9, beam: false };
  }

  // Skill 2: Hơi Thở Nguyên Tử (Atomic Breath)
  // Phase 1 (0.00 -> 0.35s): sequential dorsal spine charge from tail tip -> nape -> jaws!
  const chargeDur = 0.35;
  if (ef.elapsed < chargeDur) {
    const ch = ef.elapsed / chargeDur;
    const mx = ef.botBaseX - 24 * gScale;
    const my = ef.floorY - 88 * gScale;
    ctx.save();
    ctx.globalAlpha = 0.5 + ch * 0.5;
    // Gathering glowing plasma rings pulling into Godzilla's open jaws
    ctx.beginPath();
    ctx.arc(mx, my, (28 * (1 - ch * 0.65)) * gScale, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#0284c7', 6 * gScale, 0.45, '#e0f2fe', 2 * gScale, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(mx, my, (3 + ch * 7) * gScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return { charge: ch, beam: false };
  }

  // Phase 2 (0.35 -> 1.00s): colossal neon-blue plasma beam + blinding white core + shock rings!
  const beamT = Math.min(1, (ef.elapsed - chargeDur) / Math.max(0.01, ef.duration - chargeDur));
  const fade = beamT < 0.78 ? 1 : Math.max(0, (1 - beamT) / 0.22);
  const mx = ef.botBaseX - 24 * gScale;
  const my = ef.floorY - 88 * gScale;
  const endX = -20;
  const endY = ef.midY + 6 * s;
  const beamPulse = 1 + Math.sin(elapsedSim * 48) * 0.1;

  if (!ef.impactFired) {
    ef.impactFired = true;
    for (let k = 0; k < 16; k++) {
      pushParticle(state, {
        x: px,
        y: endY + (Math.random() - 0.5) * 24 * s,
        vx: -140 + (Math.random() - 0.5) * 220,
        vy: (Math.random() - 0.5) * 210,
        size: 3,
        color: k % 2 === 0 ? '#38bdf8' : '#e0f2fe',
        alpha: 1,
        life: 0.46,
        maxLife: 0.46,
        gravity: 160,
        kind: 'spark',
        rot: 0,
        vRot: 0,
      });
    }
  }

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(endX, endY);
  strokeGlowPath(ctx, '#0284c7', 44 * gScale * beamPulse, 0.36, '#38bdf8', 22 * gScale * beamPulse, 0.94);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8.5 * gScale * beamPulse;
  ctx.stroke();

  // Concentric expanding plasma shockwave rings along the beam!
  const dx = endX - mx;
  const dy = endY - my;
  const ang = Math.atan2(dy, dx);
  for (let r = 0; r < 5; r++) {
    const frac = ((r * 0.22 + beamT * 0.85) % 1);
    const rx = mx + dx * frac;
    const ry = my + dy * frac;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8 * gScale, (22 + frac * 18) * gScale, 0, 0, Math.PI * 2);
    strokeGlowPath(ctx, '#38bdf8', 6 * gScale, 0.52, '#e0f2fe', 2 * gScale, 1);
    ctx.restore();
  }
  ctx.restore();
  return { charge: 1, beam: true };
}
