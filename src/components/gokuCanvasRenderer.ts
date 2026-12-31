/**
 * Son Goku — Chibi 2D Vector Renderer & 12-Skill VFX (Pack 1: Forms 1–4, Combo 0–8)
 *
 * Style: Crisp Chibi 2D Vector (1:2 head:body ratio, bold #111827 outlines, lineWidth = 2.2,
 * flat cel colors + glowing 2-pass VFX), matching Cổ Nguyệt Phương Nguyên.
 * Particle budget strictly <= 55 per skill; zero heavy shadowBlur for 60fps mobile.
 *
 * Pack 2 Hook: exports drawChibiGokuBase, ChibiGokuConfig, strokeGlow, drawGokuLightningBolt,
 * and allows future forms 5–8 to reuse the exact chibi head/body renderer.
 */

import {
  EXTRA_GOKU_FORM_META,
  drawExtraGoku,
  drawExtraGokuSkillVfx,
  isExtraGokuForm,
  resolveExtraGokuSkill,
  type ExtraGokuForm,
  type ExtraGokuSkillId,
} from './gokuExtraFormsRenderer';

export type DuelHeroId = 'sword_cultivator' | 'goku';
export type GokuForm = 'base' | 'ssj1' | 'ssj2' | 'ssj3' | ExtraGokuForm;

export interface GokuFormMeta {
  id: GokuForm;
  badge: string;
  name: string;
  skillName: string;
  transformCallout: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  hpStart: string;
  hpEnd: string;
}

export const GOKU_FORM_META: Record<GokuForm, GokuFormMeta> = {
  base: {
    id: 'base',
    badge: 'BASE',
    name: 'Son Goku',
    skillName: 'Như Ý Bổng',
    transformCallout: 'SON GOKU!',
    primaryColor: '#38bdf8',
    secondaryColor: '#ef4444',
    glowColor: '#0284c7',
    hpStart: '#ea580c',
    hpEnd: '#fb923c',
  },
  ssj1: {
    id: 'ssj1',
    badge: 'SSJ1',
    name: 'Super Saiyan 1',
    skillName: 'Kamehameha Phẫn Nộ',
    transformCallout: 'SUPER SAIYAN!',
    primaryColor: '#facc15',
    secondaryColor: '#f97316',
    glowColor: '#eab308',
    hpStart: '#d97706',
    hpEnd: '#fde047',
  },
  ssj2: {
    id: 'ssj2',
    badge: 'SSJ2',
    name: 'Super Saiyan 2',
    skillName: 'Siêu Quả Cầu Kênh Khi',
    transformCallout: 'SUPER SAIYAN 2!',
    primaryColor: '#fde047',
    secondaryColor: '#38bdf8',
    glowColor: '#38bdf8',
    hpStart: '#ca8a04',
    hpEnd: '#38bdf8',
  },
  ssj3: {
    id: 'ssj3',
    badge: 'SSJ3',
    name: 'Super Saiyan 3',
    skillName: 'Long Quyền',
    transformCallout: 'SUPER SAIYAN 3!',
    primaryColor: '#facc15',
    secondaryColor: '#38bdf8',
    glowColor: '#f59e0b',
    hpStart: '#b45309',
    hpEnd: '#fef08a',
  },
  ssj4: EXTRA_GOKU_FORM_META.ssj4,
  ssg: EXTRA_GOKU_FORM_META.ssg,
  ssbkk: EXTRA_GOKU_FORM_META.ssbkk,
  mui: EXTRA_GOKU_FORM_META.mui,
};

export const GOKU_FORM_ORDER: readonly GokuForm[] = [
  'base',
  'ssj1',
  'ssj2',
  'ssj3',
  'ssj4',
  'ssg',
  'ssbkk',
  'mui',
];

/**
 * Dynamically scale questions required per transformation form (capped at 10).
 * Endless mode or invalid totalQuestions (<= 0) falls back to totalForms * 10.
 */
export function computeQuestionsPerForm(
  totalQuestions: number | undefined,
  totalForms: number,
): number {
  const safeForms = Math.max(1, totalForms);
  const effectiveTotal =
    typeof totalQuestions === 'number' && totalQuestions > 0
      ? totalQuestions
      : safeForms * 10;
  return Math.min(10, Math.max(1, Math.floor(effectiveTotal / safeForms)));
}

export function getGokuForm(combo: number, totalQuestions?: number): GokuForm {
  const safeCombo = Math.max(0, Math.floor(combo));
  const questionsPerForm = computeQuestionsPerForm(
    totalQuestions,
    GOKU_FORM_ORDER.length,
  );
  const formIdx = Math.min(
    GOKU_FORM_ORDER.length - 1,
    Math.floor(safeCombo / questionsPerForm),
  );
  return GOKU_FORM_ORDER[formIdx];
}

export function getGokuFormRank(form: GokuForm): number {
  switch (form) {
    case 'base':
      return 0;
    case 'ssj1':
      return 1;
    case 'ssj2':
      return 2;
    case 'ssj3':
      return 3;
    case 'ssj4':
      return 4;
    case 'ssg':
      return 5;
    case 'ssbkk':
      return 6;
    case 'mui':
      return 7;
  }
}

export type GokuPose =
  | 'idle'
  | 'punch'
  | 'kick'
  | 'beam'
  | 'spirit_bomb'
  | 'solar_flare'
  | 'roar'
  | 'pole';

export type GokuSkillSpeedTier = 'normal' | 'fast' | 'very_fast' | 'instant';

export type GokuSkillId =
  | 'f1_power_pole'
  | 'f1_solar_flare'
  | 'f1_kaioken_x4'
  | 'f2_destructo_disc'
  | 'f2_meteor_smash'
  | 'f2_angry_kame'
  | 'f3_instant_kick'
  | 'f3_thunder_barrage'
  | 'f3_spirit_bomb'
  | 'f4_thunder_punch'
  | 'f4_dragon_roar'
  | 'f4_dragon_fist'
  | ExtraGokuSkillId;

export interface GokuSkillMeta {
  id: GokuSkillId;
  name: string;
  speedLabel: string;
  tier: GokuSkillSpeedTier;
  pose: GokuPose;
  color: string;
  glow: string;
  duration: number;
  shakeTime: number;
  shakeMag: number;
  isFastKill: boolean;
  flashAlpha: number;
  flashColor: string;
}

export function resolveGokuSkill(
  form: GokuForm,
  responseTimeMs?: number,
  isFastKillHint = false,
): GokuSkillMeta {
  return resolveGokuSkillInternal(form, (responseTimeMs ?? 3000) / 1000, isFastKillHint);
}

function resolveGokuSkillInternal(
  form: GokuForm,
  responseSec: number,
  isFastKillHint: boolean,
): GokuSkillMeta {
  const m = resolveGokuSkillRaw(form, responseSec, isFastKillHint);
  return {
    ...m,
    speedLabel: m.isFastKill ? 'Thuấn Sát' : m.tier === 'fast' ? 'Nhanh' : 'Chuẩn',
  };
}

function resolveGokuSkillRaw(
  form: GokuForm,
  responseSec: number,
  isFastKillHint: boolean,
): Omit<GokuSkillMeta, 'speedLabel'> {
  const t = Number.isFinite(responseSec) && responseSec > 0 ? responseSec : 3.0;

  if (isExtraGokuForm(form)) {
    return resolveExtraGokuSkill(form, t, isFastKillHint);
  }

  if (form === 'base') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f1_kaioken_x4',
        name: 'Giới Vương Quyền x4',
        tier: 'instant',
        pose: 'punch',
        color: '#fecaca',
        glow: '#ef4444',
        duration: 0.78,
        shakeTime: 0.34,
        shakeMag: 8.6,
        isFastKill: true,
        flashAlpha: 0.24,
        flashColor: '#ef4444',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f1_solar_flare',
        name: 'Thái Dương Quyền (Solar Flare)',
        tier: 'fast',
        pose: 'solar_flare',
        color: '#fef9c3',
        glow: '#facc15',
        duration: 0.72,
        shakeTime: 0.18,
        shakeMag: 4.5,
        isFastKill: false,
        flashAlpha: 0.36,
        flashColor: '#fef9c3',
      };
    }
    return {
      id: 'f1_power_pole',
      name: 'Như Ý Bổng Liên Kích',
      tier: 'normal',
      pose: 'pole',
      color: '#e0f2fe',
      glow: '#ef4444',
      duration: 0.68,
      shakeTime: 0.16,
      shakeMag: 4.2,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#ef4444',
    };
  }

  if (form === 'ssj1') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f2_angry_kame',
        name: 'Kamehameha Phẫn Nộ',
        tier: 'instant',
        pose: 'beam',
        color: '#fef08a',
        glow: '#f59e0b',
        duration: 0.62,
        shakeTime: 0.4,
        shakeMag: 9.8,
        isFastKill: true,
        flashAlpha: 0.28,
        flashColor: '#fde047',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f2_meteor_smash',
        name: 'Lưu Tinh Liên Kích',
        tier: 'fast',
        pose: 'kick',
        color: '#fef08a',
        glow: '#eab308',
        duration: 0.74,
        shakeTime: 0.26,
        shakeMag: 6.4,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#facc15',
      };
    }
    return {
      id: 'f2_destructo_disc',
      name: 'Khí Viên Trảm',
      tier: 'normal',
      pose: 'punch',
      color: '#fef9c3',
      glow: '#eab308',
      duration: 0.74,
      shakeTime: 0.22,
      shakeMag: 5.2,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#facc15',
    };
  }

  if (form === 'ssj2') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f3_spirit_bomb',
        name: 'Siêu Quả Cầu Kênh Khi',
        tier: 'instant',
        pose: 'spirit_bomb',
        color: '#e0f2fe',
        glow: '#38bdf8',
        duration: 0.96,
        shakeTime: 0.46,
        shakeMag: 11.4,
        isFastKill: true,
        flashAlpha: 0.32,
        flashColor: '#38bdf8',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f3_thunder_barrage',
        name: 'Lôi Quang Liên Đạn',
        tier: 'fast',
        pose: 'punch',
        color: '#fef08a',
        glow: '#38bdf8',
        duration: 0.84,
        shakeTime: 0.32,
        shakeMag: 7.6,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#38bdf8',
      };
    }
    return {
      id: 'f3_instant_kick',
      name: 'Dịch Chuyển Tức Thời · Phi Cước',
      tier: 'normal',
      pose: 'kick',
      color: '#e0f2fe',
      glow: '#38bdf8',
      duration: 0.76,
      shakeTime: 0.24,
      shakeMag: 5.8,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#38bdf8',
    };
  }

  // Form 4: SSJ3 (Combo 6–8)
  if (t < 1.5 || isFastKillHint) {
    return {
      id: 'f4_dragon_fist',
      name: 'Long Quyền (Dragon Fist)',
      tier: 'instant',
      pose: 'punch',
      color: '#fef08a',
      glow: '#f59e0b',
      duration: 1.0,
      shakeTime: 0.56,
      shakeMag: 13.8,
      isFastKill: true,
      flashAlpha: 0.4,
      flashColor: '#fef08a',
    };
  }
  if (t < 2.6) {
    return {
      id: 'f4_dragon_roar',
      name: 'Siêu Sóng Âm Rồng Gầm',
      tier: 'fast',
      pose: 'roar',
      color: '#fef9c3',
      glow: '#eab308',
      duration: 0.86,
      shakeTime: 0.34,
      shakeMag: 8.6,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#fde047',
    };
  }
  return {
    id: 'f4_thunder_punch',
    name: 'Chấn Động Lôi Quyền',
    tier: 'normal',
    pose: 'punch',
    color: '#e0f2fe',
    glow: '#38bdf8',
    duration: 0.78,
    shakeTime: 0.28,
    shakeMag: 6.8,
    isFastKill: false,
    flashAlpha: 0,
    flashColor: '#38bdf8',
  };
}

/* ==========================================================================
 * LIGHTWEIGHT SHARED DRAWING HELPERS (EXPORTED FOR PACK 2 REUSE)
 * ========================================================================== */

/** 2-pass glow stroke — crisp luminous aura without expensive shadowBlur */
export function strokeGlow(
  ctx: CanvasRenderingContext2D,
  outerColor: string,
  outerW: number,
  outerA: number,
  innerColor: string,
  innerW: number,
): void {
  const prev = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = outerW;
  ctx.globalAlpha = prev * outerA;
  ctx.stroke();
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = innerW;
  ctx.globalAlpha = prev;
  ctx.stroke();
}

/** Crisp zigzag electric arc helper */
export function drawGokuLightningBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = '#38bdf8',
  seed = 0,
): void {
  const segs = 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const jx = Math.sin(seed * 12.7 + i * 7.3) * 6;
    const jy = Math.cos(seed * 9.1 + i * 5.7) * 6;
    ctx.lineTo(x1 + (x2 - x1) * f + jx, y1 + (y2 - y1) * f + jy);
  }
  ctx.lineTo(x2, y2);
  strokeGlow(ctx, color, 4.2, 0.58, '#ffffff', 1.4);
}

/* ==========================================================================
 * VFX STATE POOL (MAX 55 PARTICLES)
 * ========================================================================== */

const MAX_PARTICLES = 55;

interface GokuParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface GokuTransformBurst {
  x: number;
  floorY: number;
  form: Exclude<GokuForm, 'base'>;
  life: number;
  maxLife: number;
  calloutText: string;
}

interface GokuAfterimage {
  x: number;
  floorY: number;
  jumpY: number;
  lean: number;
  swing: number;
  form: GokuForm;
  pose: GokuPose;
  life: number;
  maxLife: number;
  tintColor: string;
  outlineOnly?: boolean;
}

interface ActiveGokuSkill {
  meta: GokuSkillMeta;
  elapsed: number;
  playerBaseX: number;
  botHitX: number;
  botHitY: number;
  floorY: number;
  charScale: number;
  canvasWidth: number;
  impactFired: boolean;
}

export interface GokuVfxState {
  transforms: GokuTransformBurst[];
  afterimages: GokuAfterimage[];
  skills: ActiveGokuSkill[];
  particles: GokuParticle[];
  activePose: GokuPose;
  poseTimer: number;
  flashAlpha: number;
  flashColor: string;
  cosmicDimTimer: number;
  cosmicDimMax: number;
  cosmicDimAlpha: number;
}

export function createGokuVfxState(): GokuVfxState {
  return {
    transforms: [],
    afterimages: [],
    skills: [],
    particles: [],
    activePose: 'idle',
    poseTimer: 0,
    flashAlpha: 0,
    flashColor: '#fef08a',
    cosmicDimTimer: 0,
    cosmicDimMax: 0.8,
    cosmicDimAlpha: 0,
  };
}

export function resetGokuVfxState(state: GokuVfxState): void {
  state.transforms = [];
  state.afterimages = [];
  state.skills = [];
  state.particles = [];
  state.activePose = 'idle';
  state.poseTimer = 0;
  state.flashAlpha = 0;
  state.cosmicDimTimer = 0;
  state.cosmicDimAlpha = 0;
}

function pushParticle(state: GokuVfxState, p: GokuParticle): void {
  if (state.particles.length >= MAX_PARTICLES) {
    state.particles.shift();
  }
  state.particles.push(p);
}

function spawnBurst(
  state: GokuVfxState,
  x: number,
  y: number,
  colors: string[],
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.45;
    const spd = 75 + Math.random() * 145;
    pushParticle(state, {
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      size: 2.2 + Math.random() * 2.2,
      color: colors[i % colors.length],
      life: 0.34 + Math.random() * 0.16,
      maxLife: 0.5,
      gravity: 210,
    });
  }
}

export function triggerGokuTransform(
  state: GokuVfxState,
  opts: {
    x: number;
    floorY: number;
    form: Exclude<GokuForm, 'base'>;
  },
): void {
  const meta = GOKU_FORM_META[opts.form];
  state.transforms.push({
    x: opts.x,
    floorY: opts.floorY,
    form: opts.form,
    life: 0.95,
    maxLife: 0.95,
    calloutText: meta.transformCallout,
  });
  state.flashAlpha = Math.max(state.flashAlpha, 0.2);
  state.flashColor = meta.primaryColor;
}

export interface GokuAttackTriggerResult {
  skillId: GokuSkillId;
  skillName: string;
  playerOffsetX: number;
  playerJumpY: number;
  playerLean: number;
  playerSwing: number;
  playerAuraBurst: number;
  botOffsetX: number;
  botLean: number;
  botFlash: number;
  hitstopTimer: number;
  shakeTime: number;
  shakeMag: number;
  sparkColors: readonly string[];
  sparkCount: number;
  sparkSpeed: number;
  calloutText: string;
  calloutSubtext?: string;
  calloutColor: string;
  calloutGlow: string;
  calloutScale: number;
  isCalligraphy: boolean;
}

export function triggerGokuAttack(
  state: GokuVfxState,
  opts: {
    form: GokuForm;
    isFastKill: boolean;
    responseTimeMs?: number;
    combo: number;
    damage: number;
    playerBaseX: number;
    botHitX: number;
    botHitY: number;
    floorY: number;
    charScale: number;
    canvasWidth: number;
    isTribulation: boolean;
  },
): GokuAttackTriggerResult {
  const responseSec = (opts.responseTimeMs ?? 3000) / 1000;
  const meta = resolveGokuSkillInternal(opts.form, responseSec, opts.isFastKill);

  state.activePose = meta.pose;
  state.poseTimer = meta.duration * 0.85;

  state.skills.push({
    meta,
    elapsed: 0,
    playerBaseX: opts.playerBaseX,
    botHitX: opts.botHitX,
    botHitY: opts.botHitY,
    floorY: opts.floorY,
    charScale: opts.charScale,
    canvasWidth: opts.canvasWidth,
    impactFired: false,
  });
  if (state.skills.length > 3) {
    state.skills.shift();
  }

  // Afterimages for Instant Transmission Kick, Kaioken x4, Meteor Smash & UI Counter
  if (
    meta.id === 'f3_instant_kick' ||
    meta.id === 'f1_kaioken_x4' ||
    meta.id === 'f2_meteor_smash' ||
    meta.id === 'f8_instinct_counter'
  ) {
    const tint =
      meta.id === 'f1_kaioken_x4'
        ? '#ef4444'
        : meta.id === 'f2_meteor_smash'
          ? '#facc15'
          : meta.id === 'f8_instinct_counter'
            ? '#e2e8f0'
            : '#38bdf8';
    for (let i = 0; i < 3; i++) {
      state.afterimages.push({
        x: opts.playerBaseX + (opts.botHitX - opts.playerBaseX) * (0.14 + i * 0.16),
        floorY: opts.floorY,
        jumpY: meta.id === 'f2_meteor_smash' ? -22 * opts.charScale : -8 * opts.charScale,
        lean: 0.28,
        swing: 1.0,
        form: opts.form,
        pose: meta.pose,
        life: 0.34 + i * 0.08,
        maxLife: 0.5,
        tintColor: tint,
      });
    }
  }

  if (meta.id === 'mui_supreme_kame') {
    state.cosmicDimTimer = 1.05;
    state.cosmicDimMax = 1.05;
  }

  if (meta.flashAlpha > 0) {
    state.flashAlpha = Math.max(state.flashAlpha, meta.flashAlpha);
    state.flashColor = meta.flashColor;
  }

  const dashDist =
    meta.id === 'f1_kaioken_x4' || meta.id === 'f2_meteor_smash' || meta.id === 'f3_instant_kick'
      ? Math.min(opts.canvasWidth * 0.24, (opts.botHitX - opts.playerBaseX) * 0.56)
      : Math.min(opts.canvasWidth * 0.1, 28 * opts.charScale);

  const subtext = meta.isFastKill ? 'Thuấn Sát!' : `${responseSec.toFixed(1)}s`;

  return {
    skillId: meta.id,
    skillName: meta.name,
    playerOffsetX: dashDist,
    playerJumpY: meta.id === 'f3_spirit_bomb' ? -30 * opts.charScale : meta.id === 'f2_meteor_smash' ? -18 * opts.charScale : 0,
    playerLean: meta.pose === 'solar_flare' || meta.pose === 'spirit_bomb' ? 0 : 0.26,
    playerSwing: 1.0,
    playerAuraBurst: meta.isFastKill ? 1.0 : 0.72,
    botOffsetX: (meta.isFastKill ? 28 : 16) * opts.charScale,
    botLean: 0.24,
    botFlash: 1.0,
    hitstopTimer: meta.isFastKill ? 0.055 : 0.032,
    shakeTime: meta.shakeTime,
    shakeMag: meta.shakeMag,
    sparkColors: [meta.color, meta.glow, '#ffffff'],
    sparkCount: meta.isFastKill ? 16 : 10,
    sparkSpeed: meta.isFastKill ? 200 : 150,
    calloutText: meta.name,
    calloutSubtext: subtext,
    calloutColor: meta.color,
    calloutGlow: meta.glow,
    calloutScale: meta.isFastKill ? 1.14 : 1.0,
    isCalligraphy: meta.isFastKill,
  };
}

/* ==========================================================================
 * EXPORTED REUSABLE CHIBI GOKU BASE MODEL (1:2 RATIO, OUTLINE #111827)
 * ========================================================================== */

export interface ChibiGokuConfig {
  hairColor: string;
  hairShade: string;
  hairStyle: 'base' | 'ssj1' | 'ssj2' | 'ssj3';
  eyeColor: string;
  noEyebrows?: boolean;
  giColor?: string;
  undershirtColor?: string;
  hasPowerPole?: boolean;
  auraOuter?: string;
  auraInner?: string;
  hasLightning?: boolean;
  lightningColor?: string;
  tintColor?: string;
  pose?: GokuPose;
  lean?: number;
  swing?: number;
}

export function drawChibiGokuBase(
  ctx: CanvasRenderingContext2D,
  cfg: ChibiGokuConfig,
  time: number,
): void {
  const breath = Math.sin(time * 3.4) * 1.1;
  const pose = cfg.pose ?? 'idle';
  const outline = cfg.tintColor ? '#bae6fd' : '#111827';
  const gi = cfg.tintColor ?? cfg.giColor ?? '#f97316';
  const blue = cfg.tintColor ?? cfg.undershirtColor ?? '#1d4ed8';
  const skin = cfg.tintColor ?? '#fde2c8';
  const hairCol = cfg.tintColor ?? cfg.hairColor;
  const hairShade = cfg.tintColor ?? cfg.hairShade;
  const reach = (cfg.swing ?? 0) * 6;

  ctx.save();
  ctx.rotate((cfg.lean ?? 0) * 0.5);

  // --- Aura flame glow behind Goku ---
  if (!cfg.tintColor && cfg.auraOuter) {
    const pulse = 1 + Math.sin(time * 12) * 0.08;
    ctx.save();
    ctx.fillStyle = cfg.auraOuter;
    ctx.globalAlpha *= 0.34;
    ctx.beginPath();
    ctx.moveTo(-26 * pulse, -2);
    ctx.quadraticCurveTo(-32 * pulse, -38, -8, -70 * pulse);
    ctx.lineTo(0, -82 * pulse);
    ctx.lineTo(10, -68 * pulse);
    ctx.quadraticCurveTo(32 * pulse, -36, 26 * pulse, -2);
    ctx.closePath();
    ctx.fill();
    if (cfg.auraInner) {
      ctx.fillStyle = cfg.auraInner;
      ctx.globalAlpha *= 0.9;
      ctx.beginPath();
      ctx.ellipse(0, -34, 18 * pulse, 28 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- Form 1: Red Power Pole (Gậy Như Ý) strapped diagonally behind back ---
  if (cfg.hasPowerPole && pose !== 'pole') {
    ctx.save();
    ctx.translate(0, -24 + breath * 0.3);
    ctx.rotate(-0.68);
    ctx.fillStyle = cfg.tintColor ?? '#ef4444';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(-30, -3.2, 60, 6.4, 3);
    ctx.fill();
    ctx.stroke();
    if (!cfg.tintColor) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-30, -3.2, 6, 6.4);
      ctx.fillRect(24, -3.2, 6, 6.4);
    }
    ctx.restore();
  }

  // --- Form 4: Floor-length tiered golden SSJ3 mane hair behind body! ---
  if (cfg.hairStyle === 'ssj3') {
    const sway = Math.sin(time * 4.2) * 3;
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, -52 + breath);
    ctx.lineTo(-27 + sway * 0.4, -40 + breath);
    ctx.lineTo(-22, -32);
    ctx.lineTo(-30 + sway * 0.7, -20);
    ctx.lineTo(-22, -12);
    ctx.lineTo(-28 + sway, -1);
    ctx.lineTo(-10, -3);
    ctx.lineTo(0, 1);
    ctx.lineTo(12, -3);
    ctx.lineTo(25 + sway * 0.8, -1);
    ctx.lineTo(20, -14);
    ctx.lineTo(27 + sway * 0.6, -24);
    ctx.lineTo(20, -34);
    ctx.lineTo(26 + sway * 0.4, -42 + breath);
    ctx.lineTo(12, -52 + breath);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // --- Chibi Legs & Boots ---
  ctx.fillStyle = gi;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-11, -13, 9.5, 10, 3);
  ctx.roundRect(1.5, -13, 9.5, 10, 3);
  ctx.fill();
  ctx.stroke();

  // Blue martial arts boots with red trim
  ctx.fillStyle = blue;
  ctx.beginPath();
  ctx.roundRect(-12, -6, 10.5, 6.5, 2.5);
  ctx.roundRect(1.5, -6, 11.5, 6.5, 2.5);
  ctx.fill();
  ctx.stroke();
  if (!cfg.tintColor) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-10.5, -4, 7.5, 1.6);
    ctx.fillRect(3, -4, 8.5, 1.6);
  }

  // --- Torso: Orange Martial Arts Gi + Blue Undershirt + Blue Sash ---
  ctx.fillStyle = gi;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, -30 + breath * 0.4);
  ctx.lineTo(10, -30 + breath * 0.4);
  ctx.lineTo(12, -12);
  ctx.lineTo(-12, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Blue V-neck undershirt
  ctx.fillStyle = blue;
  ctx.beginPath();
  ctx.moveTo(-5.5, -30 + breath * 0.4);
  ctx.lineTo(0.5, -20 + breath * 0.4);
  ctx.lineTo(6.5, -30 + breath * 0.4);
  ctx.closePath();
  ctx.fill();
  // Diagonal red strap if holding Power Pole on back
  if (cfg.hasPowerPole && !cfg.tintColor && pose !== 'pole') {
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-7, -30 + breath * 0.4);
    ctx.lineTo(10, -14);
    ctx.stroke();
  }

  // Blue belt sash + fluttering knot tail
  ctx.fillStyle = blue;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.8;
  ctx.fillRect(-11.5, -16 + breath * 0.3, 23, 4.4);
  ctx.strokeRect(-11.5, -16 + breath * 0.3, 23, 4.4);

  // --- Arms & Pose-driven Hands ---
  ctx.fillStyle = skin;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.0;
  if (pose === 'spirit_bomb' || pose === 'solar_flare') {
    const raiseY = pose === 'spirit_bomb' ? -52 : -44;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 10, -27 + breath * 0.4);
      ctx.lineTo(side * 14, raiseY + breath);
      ctx.lineWidth = 6.2;
      ctx.strokeStyle = outline;
      ctx.stroke();
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = skin;
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = outline;
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(side * 14, raiseY + breath, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else {
    // Extended front punching / blasting arm
    ctx.fillStyle = skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(7, -27 + breath * 0.4, 12 + reach * 0.5, 6.2, 3);
    ctx.fill();
    ctx.stroke();
    // Blue wristband
    ctx.fillStyle = blue;
    ctx.fillRect(14 + reach * 0.5, -27.2 + breath * 0.4, 3.5, 6.6);
    // Clenched fist
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(20 + reach * 0.5, -24 + breath * 0.4, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // --- Round Chibi Head (r = 14 -> 1:2 head:body ratio) ---
  ctx.fillStyle = skin;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -43 + breath, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // --- Iconic Spiky Hair Silhouette per Form ---
  ctx.fillStyle = hairCol;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (cfg.hairStyle === 'base') {
    // Classic asymmetric black Goku spikes
    ctx.moveTo(-13.5, -45 + breath);
    ctx.lineTo(-24, -46 + breath);
    ctx.lineTo(-16, -52 + breath);
    ctx.lineTo(-22, -60 + breath);
    ctx.lineTo(-10, -56 + breath);
    ctx.lineTo(-4, -67 + breath);
    ctx.lineTo(4, -57 + breath);
    ctx.lineTo(14, -69 + breath);
    ctx.lineTo(12, -55 + breath);
    ctx.lineTo(23, -53 + breath);
    ctx.lineTo(14, -46 + breath);
    ctx.lineTo(11, -50 + breath);
    ctx.lineTo(5, -44 + breath);
    ctx.lineTo(1, -50 + breath);
    ctx.lineTo(-6, -44 + breath);
    ctx.lineTo(-11, -49 + breath);
  } else if (cfg.hairStyle === 'ssj1' || cfg.hairStyle === 'ssj2') {
    const sharpness = cfg.hairStyle === 'ssj2' ? 1.18 : 1.0;
    ctx.moveTo(-13.5, -45 + breath);
    ctx.lineTo(-22 * sharpness, -53 + breath);
    ctx.lineTo(-14, -56 + breath);
    ctx.lineTo(-16 * sharpness, -68 + breath);
    ctx.lineTo(-6, -61 + breath);
    ctx.lineTo(0, -75 * sharpness + 12 + breath);
    ctx.lineTo(7, -60 + breath);
    ctx.lineTo(18 * sharpness, -69 + breath);
    ctx.lineTo(13, -54 + breath);
    ctx.lineTo(22, -52 + breath);
    ctx.lineTo(13, -46 + breath);
    // Single iconic front bang on SSJ2
    if (cfg.hairStyle === 'ssj2') {
      ctx.lineTo(5, -39 + breath);
      ctx.lineTo(2, -49 + breath);
    } else {
      ctx.lineTo(6, -44 + breath);
      ctx.lineTo(2, -49 + breath);
    }
    ctx.lineTo(-5, -44 + breath);
    ctx.lineTo(-10, -49 + breath);
  } else {
    // SSJ3 bold crown spikes framing fierce browless ridge
    ctx.moveTo(-14, -45 + breath);
    ctx.lineTo(-21, -56 + breath);
    ctx.lineTo(-12, -59 + breath);
    ctx.lineTo(-12, -73 + breath);
    ctx.lineTo(-3, -62 + breath);
    ctx.lineTo(3, -76 + breath);
    ctx.lineTo(9, -61 + breath);
    ctx.lineTo(19, -71 + breath);
    ctx.lineTo(14, -54 + breath);
    ctx.lineTo(21, -50 + breath);
    ctx.lineTo(13, -44 + breath);
    ctx.lineTo(6, -47 + breath);
    ctx.lineTo(0, -52 + breath);
    ctx.lineTo(-6, -47 + breath);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle cel highlight on golden hair
  if (!cfg.tintColor && cfg.hairStyle !== 'base') {
    ctx.strokeStyle = hairShade;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -60 + breath);
    ctx.lineTo(0, -68 + breath);
    ctx.moveTo(6, -58 + breath);
    ctx.lineTo(12, -64 + breath);
    ctx.stroke();
  }

  // --- Expressive Chibi Eyes & Mouth ---
  if (!cfg.tintColor) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-2.8, -39.5 + breath, 3.6, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(6.5, -39.5 + breath, 3.4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cfg.eyeColor;
    ctx.beginPath();
    ctx.ellipse(-2.0, -39.5 + breath, 2.0, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(7.2, -39.5 + breath, 1.9, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrows (omitted for SSJ3 authentic browless look!)
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    if (!cfg.noEyebrows) {
      ctx.beginPath();
      if (cfg.hairStyle === 'base') {
        ctx.moveTo(-6.5, -43.5 + breath);
        ctx.lineTo(0.8, -42.5 + breath);
        ctx.moveTo(3.2, -42.5 + breath);
        ctx.lineTo(10, -43.5 + breath);
      } else {
        ctx.moveTo(-6.5, -44.2 + breath);
        ctx.lineTo(1.2, -41.5 + breath);
        ctx.moveTo(3.0, -41.5 + breath);
        ctx.lineTo(10.2, -44.2 + breath);
      }
      ctx.stroke();
    } else {
      // Heavy angled brow ridge line for SSJ3
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6.5, -43 + breath);
      ctx.lineTo(1.2, -41 + breath);
      ctx.lineTo(9.8, -43 + breath);
      ctx.stroke();
    }

    // Mouth: smile / shout on roar & spirit_bomb / determined smirk
    if (pose === 'roar' || pose === 'spirit_bomb' || pose === 'beam') {
      ctx.fillStyle = '#7f1d1d';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(2.5, -33.2 + breath, 3.6, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0.2, -33.5 + breath);
      ctx.quadraticCurveTo(2.5, -32.2 + breath, 4.8, -33.8 + breath);
      ctx.stroke();
    }
  }

  // --- Crackling bio-lightning arcs (SSJ2 & SSJ3) ---
  if (!cfg.tintColor && cfg.hasLightning) {
    const lCol = cfg.lightningColor ?? '#38bdf8';
    const seed = Math.floor(time * 12);
    drawGokuLightningBolt(ctx, -20, -48, -14, -22, lCol, seed);
    drawGokuLightningBolt(ctx, 18, -56, 24, -28, lCol, seed + 3);
    if (cfg.hairStyle === 'ssj3') {
      drawGokuLightningBolt(ctx, -18, -18, -28, -2, lCol, seed + 7);
      drawGokuLightningBolt(ctx, 16, -16, 26, -2, lCol, seed + 11);
    }
  }

  ctx.restore();
}

function getChibiConfigForForm(form: GokuForm, pose: GokuPose, lean: number, swing: number, tint?: string): ChibiGokuConfig {
  if (form === 'ssj3') {
    return {
      hairColor: '#facc15',
      hairShade: '#fef9c3',
      hairStyle: 'ssj3',
      eyeColor: '#0d9488',
      noEyebrows: true,
      auraOuter: '#f59e0b',
      auraInner: '#fef08a',
      hasLightning: true,
      lightningColor: '#38bdf8',
      tintColor: tint,
      pose,
      lean,
      swing,
    };
  }
  if (form === 'ssj2') {
    return {
      hairColor: '#facc15',
      hairShade: '#fef9c3',
      hairStyle: 'ssj2',
      eyeColor: '#14b8a6',
      auraOuter: '#eab308',
      auraInner: '#fef08a',
      hasLightning: true,
      lightningColor: '#38bdf8',
      tintColor: tint,
      pose,
      lean,
      swing,
    };
  }
  if (form === 'ssj1') {
    return {
      hairColor: '#facc15',
      hairShade: '#fef08a',
      hairStyle: 'ssj1',
      eyeColor: '#14b8a6',
      auraOuter: '#f59e0b',
      auraInner: '#fef08a',
      tintColor: tint,
      pose,
      lean,
      swing,
    };
  }
  return {
    hairColor: '#111827',
    hairShade: '#374151',
    hairStyle: 'base',
    eyeColor: '#0f172a',
    hasPowerPole: true,
    auraOuter: '#7dd3fc',
    tintColor: tint,
    pose,
    lean,
    swing,
  };
}

/* ==========================================================================
 * MAIN PUBLIC DRAW & VFX FUNCTIONS (100% COMPATIBLE WITH DuelCanvas2D.tsx)
 * ========================================================================== */

export interface DrawGokuOpts {
  x: number;
  floorY: number;
  jumpY: number;
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  auraIntensity: number;
  form: GokuForm;
  pose: GokuPose;
  defeatedProg: number;
  ghostAlpha?: number;
  ghostTintColor?: string;
  ghostOutlineOnly?: boolean;
  isDark?: boolean;
}

export function drawSonGoku(ctx: CanvasRenderingContext2D, opts: DrawGokuOpts): void {
  const {
    x,
    floorY,
    jumpY,
    scale,
    time,
    lean,
    swing,
    flashAlpha,
    form,
    pose,
    defeatedProg,
    ghostAlpha,
    ghostTintColor,
  } = opts;

  if (isExtraGokuForm(form)) {
    drawExtraGoku(ctx, {
      form,
      x,
      floorY,
      jumpY,
      scale,
      time,
      lean,
      swing,
      flashAlpha,
      pose,
      defeatedProg,
      ghostAlpha,
      ghostTintColor,
    });
  } else {
    ctx.save();
    ctx.translate(x, floorY + defeatedProg * 14 * scale);
    ctx.scale(scale, scale);

    if (ghostAlpha !== undefined) {
      ctx.globalAlpha = ghostAlpha;
    } else if (defeatedProg > 0.01) {
      ctx.rotate(-defeatedProg * 0.48);
      ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
    }

    // Contact shadow on ground
    if (ghostAlpha === undefined) {
      ctx.fillStyle = form === 'base' ? 'rgba(15,23,42,0.34)' : 'rgba(250,204,21,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(0, jumpY / Math.max(0.5, scale));
    drawChibiGokuBase(ctx, getChibiConfigForForm(form, pose, lean, swing, ghostTintColor), time);

    if (ghostAlpha === undefined && flashAlpha > 0.02) {
      ctx.globalAlpha = Math.min(0.8, flashAlpha);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, -30, 18, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Compact Form label right underneath Goku's feet on Canvas (all 8 forms)
  if (ghostAlpha === undefined && defeatedProg < 0.6) {
    const label = GOKU_FORM_META[form].badge;
    const badgeColor =
      form === 'mui'
        ? '#818cf8'
        : form === 'ssbkk'
          ? '#06b6d4'
          : form === 'ssg'
            ? '#f43f5e'
            : form === 'ssj4'
              ? '#dc2626'
              : form === 'ssj3'
                ? '#b45309'
                : form === 'ssj2'
                  ? '#0284c7'
                  : form === 'ssj1'
                    ? '#ca8a04'
                    : '#dc2626';
    ctx.save();
    ctx.translate(x, floorY + 11 * Math.min(1.1, scale));
    ctx.font = '900 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    const bw = Math.max(32, ctx.measureText(label).width + 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = badgeColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -7, bw, 13, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
}

export function updateAndDrawGokuAfterimages(
  ctx: CanvasRenderingContext2D,
  state: GokuVfxState,
  dt: number,
  charScale: number,
  elapsedSim: number,
): void {
  if (state.poseTimer > 0) {
    state.poseTimer = Math.max(0, state.poseTimer - dt);
    if (state.poseTimer <= 0) {
      state.activePose = 'idle';
    }
  }
  for (let i = state.afterimages.length - 1; i >= 0; i--) {
    const g = state.afterimages[i];
    g.life -= dt;
    if (g.life <= 0) {
      state.afterimages.splice(i, 1);
      continue;
    }
    const alpha = (g.life / g.maxLife) * 0.48;
    drawSonGoku(ctx, {
      x: g.x,
      floorY: g.floorY,
      jumpY: g.jumpY,
      scale: charScale,
      time: elapsedSim,
      lean: g.lean,
      swing: g.swing,
      flashAlpha: 0,
      auraIntensity: 0,
      form: g.form,
      pose: g.pose,
      defeatedProg: 0,
      ghostAlpha: alpha,
      ghostTintColor: g.tintColor,
    });
  }
}

export function drawGokuCosmicBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GokuVfxState,
  opts: { rawDt: number; elapsedSim: number; width: number; height: number },
): void {
  if (state.cosmicDimTimer <= 0) {
    state.cosmicDimAlpha = 0;
    return;
  }
  state.cosmicDimTimer = Math.max(0, state.cosmicDimTimer - opts.rawDt);
  const ratio = state.cosmicDimTimer / Math.max(0.01, state.cosmicDimMax);
  state.cosmicDimAlpha = Math.min(1, ratio * 2) * 0.45;
  ctx.save();
  ctx.fillStyle = `rgba(2, 6, 23, ${state.cosmicDimAlpha})`;
  ctx.fillRect(0, 0, opts.width, opts.height);
  ctx.restore();
}

export function updateAndDrawGokuVfx(
  ctx: CanvasRenderingContext2D,
  state: GokuVfxState,
  opts: {
    dt: number;
    rawDt: number;
    elapsedSim: number;
    width: number;
    height: number;
    charScale: number;
  },
): void {
  const { dt, rawDt, elapsedSim, charScale } = opts;

  // 1. Transformation Aura Bursts
  for (let i = state.transforms.length - 1; i >= 0; i--) {
    const tr = state.transforms[i];
    tr.life -= rawDt;
    if (tr.life <= 0) {
      state.transforms.splice(i, 1);
      continue;
    }
    const p = 1 - tr.life / tr.maxLife;
    const meta = GOKU_FORM_META[tr.form];
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.85;
    ctx.beginPath();
    ctx.arc(tr.x, tr.floorY - 30 * charScale, (18 + p * 74) * charScale, 0, Math.PI * 2);
    strokeGlow(ctx, meta.primaryColor, 11 * charScale * (1 - p) + 2, 0.55, '#ffffff', 2.4 * charScale);
    ctx.fillStyle = meta.primaryColor;
    ctx.globalAlpha = (1 - p) * 0.25;
    ctx.fillRect(tr.x - 28 * charScale, 0, 56 * charScale, tr.floorY);
    ctx.restore();
  }

  // 2. Active Skill VFX (12 velocity-driven moves across Forms 1–4)
  for (let i = state.skills.length - 1; i >= 0; i--) {
    const sk = state.skills[i];
    sk.elapsed += dt;
    const t = Math.min(1, sk.elapsed / sk.meta.duration);
    drawGokuSkillVfx(ctx, state, sk, t, elapsedSim);
    if (sk.elapsed >= sk.meta.duration) {
      state.skills.splice(i, 1);
    }
  }

  // 3. Particles strictly <= 55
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
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGokuSkillVfx(
  ctx: CanvasRenderingContext2D,
  state: GokuVfxState,
  sk: ActiveGokuSkill,
  t: number,
  elapsedSim: number,
): void {
  const s = sk.charScale;
  const px = sk.playerBaseX;
  const bx = sk.botHitX;
  const by = sk.botHitY;
  const fy = sk.floorY;
  const fade = t < 0.72 ? 1 : (1 - t) / 0.28;
  const id = sk.meta.id;

  const fireImpact = (atT: number, cols: string[], count = 12) => {
    if (!sk.impactFired && t >= atT) {
      sk.impactFired = true;
      spawnBurst(state, bx, by, cols, count);
    }
  };

  if (
    id.startsWith('f5_') ||
    id.startsWith('f6_') ||
    id.startsWith('f7_') ||
    id.startsWith('f8_') ||
    id === 'mui_supreme_kame'
  ) {
    drawExtraGokuSkillVfx({
      ctx,
      skillId: id as ExtraGokuSkillId,
      t,
      elapsedSim,
      px,
      bx,
      by,
      fy,
      s,
      fireImpact,
    });
    return;
  }

  // ==================== FORM 1: BASE ====================
  if (id === 'f1_power_pole') {
    const ext = Math.min(1, t / 0.42);
    const tipX = px + 22 * s + (bx - px - 6 * s) * ext;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(px + 8 * s, by);
    ctx.lineTo(tipX, by);
    strokeGlow(ctx, '#dc2626', 8 * s, 0.55, '#fca5a5', 3.4 * s);
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.ellipse(tipX - (12 + r * 14) * s, by, 5 * s, (14 + r * 4) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#e0f2fe', 4 * s, 0.45, '#ffffff', 1.6 * s);
    }
    ctx.restore();
    fireImpact(0.38, ['#ef4444', '#ffffff', '#bae6fd'], 12);
    return;
  }

  if (id === 'f1_solar_flare') {
    const pulse = Math.sin(t * Math.PI);
    ctx.save();
    ctx.globalAlpha = pulse * 0.9;
    ctx.translate(px + 4 * s, fy - 42 * s);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, -10 * s);
      ctx.lineTo(0, -(54 + pulse * 58) * s);
      strokeGlow(ctx, '#facc15', 7 * s, 0.4, '#ffffff', 2.2 * s);
    }
    ctx.beginPath();
    ctx.arc(0, 0, (22 + pulse * 30) * s, 0, Math.PI * 2);
    strokeGlow(ctx, '#fef08a', 6 * s, 0.6, '#ffffff', 2 * s);
    ctx.restore();
    fireImpact(0.28, ['#fef08a', '#ffffff'], 14);
    return;
  }

  if (id === 'f1_kaioken_x4') {
    const p = Math.min(1, t / 0.52);
    const fx = px + 26 * s + (bx - px - 14 * s) * p;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(px, by);
    ctx.lineTo(fx, by);
    strokeGlow(ctx, '#dc2626', 24 * s, 0.46, '#fecaca', 7 * s);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fef2f2';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.arc(fx, by, 14 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    fireImpact(0.45, ['#ef4444', '#fca5a5', '#fef08a'], 18);
    return;
  }

  // ==================== FORM 2: SSJ1 ====================
  if (id === 'f2_destructo_disc') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 2; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.14) / 0.55));
      if (f <= 0) continue;
      const dx = px + 24 * s + (bx - px + 28 * s) * f;
      const dy = by + (i === 0 ? -12 : 12) * s;
      ctx.beginPath();
      ctx.ellipse(dx, dy, 26 * s, 6.5 * s, -0.06, 0, Math.PI * 2);
      strokeGlow(ctx, '#eab308', 9 * s, 0.55, '#fef9c3', 3 * s);
    }
    ctx.restore();
    fireImpact(0.48, ['#facc15', '#fef9c3', '#ffffff'], 14);
    return;
  }

  if (id === 'f2_meteor_smash') {
    const f = Math.min(1, t / 0.48);
    const sx = px + 24 * s + (bx - px - 12 * s) * f;
    const sy = by - 36 * s + 36 * s * f;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(sx - 44 * s, sy - 28 * s);
    ctx.lineTo(sx, sy);
    strokeGlow(ctx, '#f59e0b', 18 * s, 0.48, '#fef9c3', 5 * s);
    if (f >= 0.85) {
      const rw = (t - 0.4) / 0.6;
      ctx.beginPath();
      ctx.arc(bx, by, (14 + rw * 46) * s, 0, Math.PI * 2);
      strokeGlow(ctx, '#facc15', 7 * s, 0.55 * (1 - rw), '#ffffff', 2.2 * s);
    }
    ctx.restore();
    fireImpact(0.42, ['#facc15', '#fb923c', '#ffffff'], 16);
    return;
  }

  if (id === 'f2_angry_kame') {
    const beamH = (24 + Math.sin(elapsedSim * 44) * 3) * s * fade;
    const startX = px + 24 * s;
    ctx.save();
    ctx.globalAlpha = fade;
    const bg = ctx.createLinearGradient(0, by - beamH, 0, by + beamH);
    bg.addColorStop(0, 'rgba(250,204,21,0)');
    bg.addColorStop(0.32, '#f59e0b');
    bg.addColorStop(0.5, '#ffffff');
    bg.addColorStop(0.68, '#facc15');
    bg.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(startX, by - beamH, bx - startX + 46 * s, beamH * 2);
    // Impact sphere & 2 shockwave rings
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(bx + 8 * s, by, beamH * 1.25, 0, Math.PI * 2);
    ctx.fill();
    for (let r = 0; r < 2; r++) {
      ctx.beginPath();
      ctx.ellipse(startX + (30 + r * 38) * s, by, 7 * s, beamH * 1.28, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#fde047', 4 * s, 0.65, '#ffffff', 1.6 * s);
    }
    ctx.restore();
    fireImpact(0.24, ['#facc15', '#fef08a', '#ffffff'], 20);
    return;
  }

  // ==================== FORM 3: SSJ2 ====================
  if (id === 'f3_instant_kick') {
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(bx - 6 * s, by, (18 + t * 44) * s, 0, Math.PI * 2);
    strokeGlow(ctx, '#38bdf8', 7 * s, 0.6, '#ffffff', 2.4 * s);
    drawGokuLightningBolt(ctx, bx - 30 * s, by - 24 * s, bx + 20 * s, by + 20 * s, '#38bdf8', Math.floor(elapsedSim * 18));
    ctx.restore();
    fireImpact(0.22, ['#38bdf8', '#e0f2fe', '#ffffff'], 16);
    return;
  }

  if (id === 'f3_thunder_barrage') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 6; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.065) / 0.44));
      if (f <= 0) continue;
      const spread = (i - 2.5) * 14 * s;
      const ox = px + 24 * s + (bx - px - 8 * s) * f;
      const oy = by + spread * f;
      ctx.beginPath();
      ctx.moveTo(ox - 24 * s, oy - spread * 0.1);
      ctx.lineTo(ox, oy);
      strokeGlow(ctx, '#facc15', 7 * s, 0.42, '#fef9c3', 2 * s);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(ox, oy, 7.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(ox, oy, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    fireImpact(0.4, ['#fde047', '#38bdf8', '#ffffff'], 18);
    return;
  }

  if (id === 'f3_spirit_bomb') {
    const drop = Math.max(0, (t - 0.36) / 0.32);
    const sx = px + (bx - px) * Math.min(1, drop);
    const sy = Math.max(24, by - 88 * s) + (by - Math.max(24, by - 88 * s)) * Math.min(1, drop);
    const rad = (26 + Math.min(1, t / 0.35) * 18) * s;
    ctx.save();
    ctx.globalAlpha = fade;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#bae6fd');
    g.addColorStop(1, 'rgba(56,189,248,0.2)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
    drawGokuLightningBolt(ctx, sx - rad, sy - 8 * s, sx + rad, sy + 12 * s, '#38bdf8', Math.floor(elapsedSim * 20));
    drawGokuLightningBolt(ctx, sx + 8 * s, sy - rad, sx - 12 * s, sy + rad, '#e0f2fe', Math.floor(elapsedSim * 20) + 5);
    ctx.restore();
    fireImpact(0.56, ['#38bdf8', '#e0f2fe', '#ffffff'], 24);
    return;
  }

  // ==================== FORM 4: SSJ3 ====================
  if (id === 'f4_thunder_punch') {
    const f = Math.min(1, t / 0.45);
    const vx = px + 26 * s + (bx - px - 12 * s) * f;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.ellipse(vx - r * 16 * s, by, 7 * s, (16 + r * 6) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, r % 2 === 0 ? '#38bdf8' : '#facc15', 5 * s, 0.58, '#ffffff', 1.8 * s);
    }
    drawGokuLightningBolt(ctx, px + 18 * s, by - 16 * s, vx, by + 12 * s, '#38bdf8', Math.floor(elapsedSim * 18));
    ctx.restore();
    fireImpact(0.4, ['#38bdf8', '#facc15', '#ffffff'], 18);
    return;
  }

  if (id === 'f4_dragon_roar') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let r = 0; r < 4; r++) {
      const f = Math.min(1, Math.max(0, (t - r * 0.08) / 0.65));
      if (f <= 0) continue;
      const rx = px + 24 * s + (bx - px + 12 * s) * f;
      ctx.beginPath();
      ctx.ellipse(rx, by, (6 + f * 8) * s, (16 + f * 36) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#eab308', 7 * s, 0.55 * (1 - f * 0.4), '#fef9c3', 2.2 * s);
    }
    ctx.restore();
    fireImpact(0.44, ['#fef08a', '#f59e0b', '#ffffff'], 18);
    return;
  }

  // f4_dragon_fist — Colossal Golden Dragon vector coiling straight through Boss!
  const travel = Math.min(1, t / 0.54);
  const headX = px + 20 * s + (bx - px + 52 * s) * travel;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.beginPath();
  ctx.moveTo(px + 8 * s, by);
  const segs = 10;
  let hx = headX;
  let hy = by;
  for (let k = 1; k <= segs; k++) {
    const f = k / segs;
    const sx = px + 8 * s + (headX - (px + 8 * s)) * f;
    const sy = by + Math.sin(f * 7.2 - elapsedSim * 14) * 18 * s;
    ctx.lineTo(sx, sy);
    if (k === segs) {
      hx = sx;
      hy = sy;
    }
  }
  strokeGlow(ctx, '#f59e0b', 22 * s, 0.46, '#fef08a', 9 * s);
  // Fierce golden dragon head silhouette
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(hx - 14 * s, hy - 14 * s);
  ctx.lineTo(hx + 24 * s, hy - 2 * s);
  ctx.lineTo(hx + 12 * s, hy + 11 * s);
  ctx.lineTo(hx - 14 * s, hy + 9 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(hx + 5 * s, hy - 4 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  fireImpact(0.36, ['#fef08a', '#f59e0b', '#38bdf8', '#ffffff'], 24);
}

export function drawGokuOverlayEffects(
  ctx: CanvasRenderingContext2D,
  state: GokuVfxState,
  opts: { rawDt: number; width: number; height: number },
): void {
  if (state.flashAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = state.flashColor;
    ctx.globalAlpha = state.flashAlpha;
    ctx.fillRect(0, 0, opts.width, opts.height);
    ctx.restore();
    state.flashAlpha = Math.max(0, state.flashAlpha - opts.rawDt * 2.2);
  }
}

export function drawGokuHudExtras(
  ctx: CanvasRenderingContext2D,
  opts: {
    barX: number;
    barY: number;
    barW: number;
    barH: number;
    combo: number;
    form: GokuForm;
    isDark: boolean;
  },
): void {
  const { barX, barY, barW, form } = opts;
  const meta = GOKU_FORM_META[form];
  ctx.save();
  const badgeText = meta.badge;
  ctx.font = '900 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  const badgeW = Math.max(32, ctx.measureText(badgeText).width + 10);
  const badgeX = barX + 64;
  const badgeY = barY - 15;
  if (badgeX + badgeW <= barX + barW + 4) {
    ctx.fillStyle =
      form === 'ssj3'
        ? '#b45309'
        : form === 'ssj2'
          ? '#0284c7'
          : form === 'ssj1'
            ? '#ca8a04'
            : '#ea580c';
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, 13, 3.5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + badgeW * 0.5, badgeY + 6.8);
  }
  ctx.restore();
}
