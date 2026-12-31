/**
 * Cổ Nguyệt Phương Nguyên (Cổ Chân Nhân) — Chibi 2D Vector Renderer & 12-Skill VFX
 * Replaces sword_cultivator visual while keeping internal ID 'sword_cultivator'.
 *
 * Style: Crisp Chibi 2D Vector (1:2 head:body ratio, bold #111827 outlines, lineWidth = 2.2,
 * flat cel colors + glowing 2-pass VFX).
 * Particle budget strictly capped at <= 50 per skill for 60fps mobile.
 */

import {
  EXTRA_FANG_YUAN_FORM_META,
  drawExtraFangYuan,
  drawExtraFangYuanSkillEffect,
  getExtraFangYuanForm,
  resolveExtraFangYuanSkill,
  type ExtraFangYuanForm,
  type ResolvedExtraSkill,
} from './fangYuanExtraFormsRenderer';

export type FangYuanForm = 1 | 2 | 3 | 4 | ExtraFangYuanForm;

export interface FangYuanFormMeta {
  label: string;
  accent: string;
}

export const FANG_YUAN_FORM_META: Record<FangYuanForm, FangYuanFormMeta> = {
  1: { label: 'Phàm Nhân Cổ Sư', accent: '#38bdf8' },
  2: { label: 'Lực Đạo Cổ Tiên', accent: '#fbbf24' },
  3: { label: 'Chí Tôn Tiên Thể', accent: '#38bdf8' },
  4: { label: 'Cửu Chuyển Tôn Giả', accent: '#f59e0b' },
  5: { label: EXTRA_FANG_YUAN_FORM_META[5].label, accent: EXTRA_FANG_YUAN_FORM_META[5].accent },
  6: { label: EXTRA_FANG_YUAN_FORM_META[6].label, accent: EXTRA_FANG_YUAN_FORM_META[6].accent },
  7: { label: EXTRA_FANG_YUAN_FORM_META[7].label, accent: EXTRA_FANG_YUAN_FORM_META[7].accent },
  8: { label: EXTRA_FANG_YUAN_FORM_META[8].label, accent: EXTRA_FANG_YUAN_FORM_META[8].accent },
  9: { label: EXTRA_FANG_YUAN_FORM_META[9].label, accent: EXTRA_FANG_YUAN_FORM_META[9].accent },
};

export function getFangYuanForm(combo: number): FangYuanForm {
  if (combo >= 9) return getExtraFangYuanForm(combo);
  if (combo >= 7) return 4;
  if (combo >= 5) return 3;
  if (combo >= 2) return 2;
  return 1;
}

type SkillId =
  | 'f1_moon_blade'
  | 'f1_spiral_bone'
  | 'f2_fixed_immortal'
  | 'f2_strength_palm'
  | 'f2_myriad_self'
  | 'f2_cicada_slash'
  | 'f3_five_finger_sword'
  | 'f3_reverse_flow'
  | 'f3_myriad_dragons'
  | 'f4_dream_butterfly'
  | 'f4_qi_sea'
  | 'f4_refine_heaven';

interface ResolvedSkill {
  id: SkillId;
  name: string;
  subtext: string;
  color: string;
  glow: string;
  duration: number;
  shakeTime: number;
  shakeMag: number;
  isFastKill: boolean;
}

function resolveFangYuanSkill(
  form: FangYuanForm,
  responseSec: number,
  isFastKillHint: boolean,
): ResolvedSkill {
  const t = Number.isFinite(responseSec) && responseSec > 0 ? responseSec : 3.0;
  if (form === 1) {
    if (t >= 3.0 && !isFastKillHint) {
      return {
        id: 'f1_moon_blade',
        name: 'Nguyệt Quang Cổ · Nguyệt Nhận',
        subtext: `${t.toFixed(1)}s`,
        color: '#e0f2fe',
        glow: '#38bdf8',
        duration: 0.65,
        shakeTime: 0.16,
        shakeMag: 4.0,
        isFastKill: false,
      };
    }
    return {
      id: 'f1_spiral_bone',
      name: 'Loa Toàn Cốt Thương Cổ',
      subtext: `${t.toFixed(1)}s`,
      color: '#f8fafc',
      glow: '#94a3b8',
      duration: 0.68,
      shakeTime: 0.22,
      shakeMag: 5.5,
      isFastKill: t < 1.8 || isFastKillHint,
    };
  }
  if (form === 2) {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f2_cicada_slash',
        name: 'Xuân Thu Thiền · Quang Âm Phi Nhận',
        subtext: 'Thuấn Sát!',
        color: '#fef08a',
        glow: '#10b981',
        duration: 0.8,
        shakeTime: 0.36,
        shakeMag: 8.8,
        isFastKill: true,
      };
    }
    if (t < 2.2) {
      return {
        id: 'f2_myriad_self',
        name: 'Vạn Ngã',
        subtext: `${t.toFixed(1)}s`,
        color: '#e0f2fe',
        glow: '#38bdf8',
        duration: 0.78,
        shakeTime: 0.28,
        shakeMag: 7.0,
        isFastKill: false,
      };
    }
    if (t < 3.5) {
      return {
        id: 'f2_strength_palm',
        name: 'Lực Đạo Đại Thủ Ấn',
        subtext: `${t.toFixed(1)}s`,
        color: '#fef08a',
        glow: '#f59e0b',
        duration: 0.74,
        shakeTime: 0.3,
        shakeMag: 7.4,
        isFastKill: false,
      };
    }
    return {
      id: 'f2_fixed_immortal',
      name: 'Định Tiên Du Cổ',
      subtext: `${t.toFixed(1)}s`,
      color: '#d1fae5',
      glow: '#10b981',
      duration: 0.7,
      shakeTime: 0.18,
      shakeMag: 4.5,
      isFastKill: false,
    };
  }
  if (form === 3) {
    if (t < 1.6 || isFastKillHint) {
      return {
        id: 'f3_myriad_dragons',
        name: 'Vạn Giao',
        subtext: 'Thuấn Sát!',
        color: '#e0f2fe',
        glow: '#06b6d4',
        duration: 0.84,
        shakeTime: 0.38,
        shakeMag: 9.2,
        isFastKill: true,
      };
    }
    if (t < 2.8) {
      return {
        id: 'f3_reverse_flow',
        name: 'Nghịch Lưu Hộ Thân Ấn',
        subtext: `${t.toFixed(1)}s`,
        color: '#fecaca',
        glow: '#38bdf8',
        duration: 0.78,
        shakeTime: 0.28,
        shakeMag: 6.8,
        isFastKill: false,
      };
    }
    return {
      id: 'f3_five_finger_sword',
      name: 'Ngũ Chỉ Quyền Tâm Kiếm',
      subtext: `${t.toFixed(1)}s`,
      color: '#fef9c3',
      glow: '#fbbf24',
      duration: 0.72,
      shakeTime: 0.22,
      shakeMag: 5.5,
      isFastKill: false,
    };
  }
  // Form 4 (Combo 7+)
  if (t < 1.5 || isFastKillHint) {
    return {
      id: 'f4_refine_heaven',
      name: 'Luyện Cổ · Luyện Nhân · Luyện Thiên',
      subtext: 'Thuấn Sát!',
      color: '#fef08a',
      glow: '#ef4444',
      duration: 0.96,
      shakeTime: 0.5,
      shakeMag: 12.2,
      isFastKill: true,
    };
  }
  if (t < 2.6) {
    return {
      id: 'f4_qi_sea',
      name: 'Khí Hải Vô Lượng',
      subtext: `${t.toFixed(1)}s`,
      color: '#e0f2fe',
      glow: '#0284c7',
      duration: 0.86,
      shakeTime: 0.34,
      shakeMag: 8.6,
      isFastKill: false,
    };
  }
  return {
    id: 'f4_dream_butterfly',
    name: 'Mộng Điệp · Nhất Niệm Hoa Khai',
    subtext: `${t.toFixed(1)}s`,
    color: '#fdf4ff',
    glow: '#c084fc',
    duration: 0.86,
    shakeTime: 0.26,
    shakeMag: 6.2,
    isFastKill: false,
  };
}

const MAX_PARTICLES = 55;

interface FYParticle {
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

interface ActiveFYEffect {
  skill?: ResolvedSkill;
  extraSkill?: ResolvedExtraSkill;
  duration: number;
  elapsed: number;
  playerBaseX: number;
  botHitX: number;
  botHitY: number;
  floorY: number;
  charScale: number;
  impactFired: boolean;
}

interface TransformationBurst {
  x: number;
  y: number;
  color: string;
  label: string;
  charScale: number;
  elapsed: number;
  duration: number;
}

export interface FangYuanVfxState {
  effects: ActiveFYEffect[];
  particles: FYParticle[];
  screenFlash: number;
  screenFlashColor: string;
  lastForm: FangYuanForm;
  transformBurst: TransformationBurst | null;
}

export function createFangYuanVfxState(): FangYuanVfxState {
  return {
    effects: [],
    particles: [],
    screenFlash: 0,
    screenFlashColor: '#fef08a',
    lastForm: 1,
    transformBurst: null,
  };
}

export function resetFangYuanVfxState(state: FangYuanVfxState): void {
  state.effects = [];
  state.particles = [];
  state.screenFlash = 0;
  state.lastForm = 1;
  state.transformBurst = null;
}

function pushParticle(state: FangYuanVfxState, p: FYParticle): void {
  if (state.particles.length >= MAX_PARTICLES) {
    state.particles.shift();
  }
  state.particles.push(p);
}

/** Lightweight 2-pass glow stroke helper */
function strokeGlow(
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

/* ==========================================================================
 * REUSABLE CHIBI VECTOR HELPERS
 * ========================================================================== */

/** Xuân Thu Thiền (Spring Autumn Cicada) chibi — figure-8 orbit & flapping wings */
export function drawSpringAutumnCicada(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  scale = 1,
): void {
  const flap = Math.sin(time * 24) * 0.45;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft jade glow circle
  ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  // 2 pairs of translucent yellow-green wings
  ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 0.9;
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.rotate(side * (0.55 + flap));
    ctx.beginPath();
    ctx.ellipse(side * 6, -1.5, 6.2, 2.5, side * -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(side * (0.95 + flap * 0.7));
    ctx.beginPath();
    ctx.ellipse(side * 4.5, 2, 4.4, 1.8, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Oval emerald-teal cicada body
  ctx.fillStyle = '#34d399';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, 3.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Tiny golden eye dots
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(-1.3, -2.5, 0.9, 0, Math.PI * 2);
  ctx.arc(1.3, -2.5, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Mộng Điệp Cổ (Dream Butterfly Gu) — purple-pink fluttering wings */
export function drawDreamButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  scale = 1,
): void {
  const wing = 0.52 + Math.abs(Math.sin(time * 9 + x * 0.1)) * 0.58;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(192, 132, 252, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side * wing, 1);
    ctx.fillStyle = '#c084fc';
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(5, -3, 5.8, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(4, 3.5, 4.2, 3.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

interface DrawChibiBodyOpts {
  form: FangYuanForm;
  time: number;
  lean?: number;
  swing?: number;
  tintColor?: string;
  alpha?: number;
}

/**
 * Crisp Chibi 2D Vector body (1:2 head:body ratio, bold #111827 outline, lineWidth = 2.2)
 * Reused across all 4 forms AND Myriad Self / Fixed Immortal Travel clones!
 */
export function drawChibiBody(
  ctx: CanvasRenderingContext2D,
  opts: DrawChibiBodyOpts,
): void {
  const { form, time, lean = 0, swing = 0, tintColor, alpha = 1 } = opts;
  const breath = Math.sin(time * 3.1) * 1.1;
  const hairSway = Math.sin(time * 3.2) * 3.5;

  const isForm4 = form === 4;
  const isForm3 = form === 3;
  const isForm2 = form === 2;

  const robeMain = tintColor ? tintColor : isForm4 ? '#f1f5f9' : '#1e242b';
  const robeInner = tintColor ? tintColor : isForm4 ? '#1e242b' : '#334155';
  const robeTrim = tintColor
    ? '#e0f2fe'
    : isForm4
      ? '#f59e0b'
      : isForm3
        ? '#fbbf24'
        : isForm2
          ? '#d4a34b'
          : '#64748b';
  const outline = tintColor ? '#bae6fd' : '#111827';

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.rotate(lean * 0.55);

  // Back long black hair strands (3–4 Bezier ribbons swaying gently)
  ctx.fillStyle = tintColor ?? '#14181f';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-12, -46 + breath);
  ctx.bezierCurveTo(-22, -32, -24 + hairSway, -14, -18 + hairSway * 1.2, -4);
  ctx.lineTo(-10 + hairSway * 0.8, -10);
  ctx.lineTo(-6, -18);
  ctx.lineTo(6, -18);
  ctx.lineTo(12, -10);
  ctx.bezierCurveTo(16, -24, 15, -36, 12, -46 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Trapezoidal Chibi Daoist Robe (body height ~30, head diameter ~28 -> ~1:2 total)
  ctx.fillStyle = robeMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-9, -30 + breath * 0.4);
  ctx.lineTo(9, -30 + breath * 0.4);
  ctx.lineTo(15, -2);
  ctx.quadraticCurveTo(0, 1, -15, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner dark collar / crossed V lapel
  ctx.fillStyle = robeInner;
  ctx.beginPath();
  ctx.moveTo(-5, -30 + breath * 0.4);
  ctx.lineTo(1, -18 + breath * 0.4);
  ctx.lineTo(6, -30 + breath * 0.4);
  ctx.closePath();
  ctx.fill();

  // Robe trim borders (gold on Forms 2–4, slate on Form 1)
  ctx.strokeStyle = robeTrim;
  ctx.lineWidth = form >= 2 ? 2.0 : 1.4;
  ctx.beginPath();
  ctx.moveTo(-5, -30 + breath * 0.4);
  ctx.lineTo(1, -17 + breath * 0.4);
  ctx.lineTo(6, -30 + breath * 0.4);
  // Belt sash
  ctx.moveTo(-11, -17 + breath * 0.3);
  ctx.lineTo(11, -17 + breath * 0.3);
  // Hem line
  ctx.moveTo(-14, -4);
  ctx.lineTo(14, -4);
  ctx.stroke();

  // Form 4 jade waist pendant
  if (isForm4 && !tintColor) {
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(-5, -10, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Right arm extending forward/right to command Gu worms
  const reach = swing * 7;
  ctx.fillStyle = robeMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.4, 7, 3.5);
  ctx.fill();
  ctx.stroke();
  // Pale chibi hand
  ctx.fillStyle = tintColor ?? '#fde7d3';
  ctx.beginPath();
  ctx.arc(19 + reach * 0.4, -23.5 + breath * 0.4, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Round Chibi Head (radius ~14, big expressive proportions)
  ctx.fillStyle = tintColor ?? '#fde7d3';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -43 + breath, 13.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top & framing bangs (sharp obsidian hair)
  ctx.fillStyle = tintColor ?? '#111827';
  ctx.beginPath();
  ctx.arc(0, -45 + breath, 14.3, Math.PI * 0.96, Math.PI * 2.04);
  ctx.lineTo(13, -38 + breath);
  ctx.lineTo(9, -46 + breath);
  ctx.lineTo(3, -43 + breath);
  ctx.lineTo(-2, -48 + breath);
  ctx.lineTo(-8, -42 + breath);
  ctx.lineTo(-13, -38 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cold sharp dark eyes (facing slightly RIGHT toward Boss!)
  if (!tintColor) {
    // Whites
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-2.5, -40 + breath, 3.4, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6.5, -40 + breath, 3.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cold dark pupils
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-1.6, -40 + breath, 1.9, 2.0, 0, 0, Math.PI * 2);
    ctx.ellipse(7.3, -40 + breath, 1.8, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp flat brows
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -43.5 + breath);
    ctx.lineTo(0.8, -42.5 + breath);
    ctx.moveTo(3.5, -42.5 + breath);
    ctx.lineTo(10, -43.5 + breath);
    ctx.stroke();
    // Calm stoic mouth
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0.5, -34 + breath);
    ctx.lineTo(4.2, -34 + breath);
    ctx.stroke();
  }

  ctx.restore();
}

export interface DrawFangYuanOpts {
  x: number;
  floorY: number;
  jumpY: number;
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  auraIntensity: number;
  combo: number;
  defeatedProg: number;
}

export function drawFangYuan(
  ctx: CanvasRenderingContext2D,
  opts: DrawFangYuanOpts,
): void {
  const { x, floorY, jumpY, scale, time, lean, swing, flashAlpha, combo, defeatedProg } = opts;
  if (combo >= 9) {
    drawExtraFangYuan(ctx, {
      form: getExtraFangYuanForm(combo),
      x,
      floorY,
      jumpY,
      scale,
      time,
      lean,
      swing,
      flashAlpha,
      defeatedProg,
      drawCicada: drawSpringAutumnCicada,
      drawButterfly: drawDreamButterfly,
    });
    return;
  }
  const form = getFangYuanForm(combo);
  const isHover = form >= 3;
  const hoverOffset = isHover ? -6 + Math.sin(time * 3) * 4 : 0;

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(-defeatedProg * 0.48);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Contact shadow
  ctx.fillStyle = isHover ? 'rgba(56, 189, 248, 0.28)' : 'rgba(15, 23, 42, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 1, isHover ? 16 : 19, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, jumpY / Math.max(0.5, scale) + hoverOffset);

  // --- Form 2: Golden-Bronze Strength Path Giant Phantom behind back ---
  if (form === 2) {
    ctx.save();
    ctx.translate(-8, -14 + Math.sin(time * 2.5) * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.48)';
    ctx.lineWidth = 1.6;
    // Broad shoulders & torso block
    ctx.beginPath();
    ctx.roundRect(-24, -48, 48, 36, 10);
    ctx.fill();
    ctx.stroke();
    // Phantom head
    ctx.beginPath();
    ctx.arc(0, -58, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Two raised fists
    ctx.beginPath();
    ctx.arc(-28, -26, 9, 0, Math.PI * 2);
    ctx.arc(28, -26, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // --- Form 4: Rotating Geometric Refinement Path Array behind back ---
  if (form === 4) {
    ctx.save();
    ctx.translate(0, -34);
    ctx.rotate(time * 0.45);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.fillStyle = i % 3 === 0 ? '#10b981' : i % 2 === 0 ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(3.6, -32);
      ctx.lineTo(-3.6, -32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // --- Main Chibi Body ---
  drawChibiBody(ctx, { form, time, lean, swing });

  // --- Form 3: Flowing Reverse Flow River water ribbons (2 Bezier curves) ---
  if (form === 3) {
    const wave = Math.sin(time * 3.8) * 5;
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.bezierCurveTo(-28, -36 + wave, 14, -54 - wave, 26, -24);
    strokeGlow(ctx, '#38bdf8', 7, 0.36, '#e0f2fe', 2.4);

    ctx.beginPath();
    ctx.moveTo(18, -12);
    ctx.bezierCurveTo(28, -38 - wave, -16, -52 + wave, -24, -22);
    strokeGlow(ctx, '#38bdf8', 6, 0.3, '#e0f2fe', 2.0);
  }

  // --- Xuân Thu Thiền orbiting in figure-8 beside outstretched hand (ALL 4 Forms!) ---
  const cX = 24 + Math.sin(time * 2.4) * 5;
  const cY = -30 + Math.sin(time * 4.8) * 4;
  drawSpringAutumnCicada(ctx, cX, cY, time, 0.92);

  // --- Mộng Điệp Cổ appearing from Form 3–4 ---
  if (form >= 3) {
    const bX = -22 + Math.cos(time * 2.1) * 4;
    const bY = -44 + Math.sin(time * 3.4) * 5;
    drawDreamButterfly(ctx, bX, bY, time, 0.95);
  }

  // Hit flash overlay
  if (flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.82, flashAlpha);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -30, 18, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
 * 12 VELOCITY-DRIVEN KILLER MOVES VFX
 * ========================================================================== */
export interface TriggerFangYuanAttackParams {
  combo: number;
  responseTimeMs?: number;
  isFastKill: boolean;
  playerBaseX: number;
  botHitX: number;
  botHitY: number;
  floorY: number;
  charScale: number;
}

export function triggerFangYuanAttack(
  state: FangYuanVfxState,
  params: TriggerFangYuanAttackParams,
): {
  calloutText: string;
  calloutSubtext: string;
  calloutColor: string;
  calloutGlow: string;
  shakeTime: number;
  shakeMag: number;
  isFastKill: boolean;
} {
  const form = getFangYuanForm(params.combo);
  const responseSec = (params.responseTimeMs ?? 3000) / 1000;

  if (form !== state.lastForm) {
    const meta = FANG_YUAN_FORM_META[form];
    state.transformBurst = {
      x: params.playerBaseX,
      y: params.floorY - 30 * params.charScale,
      color: meta.accent,
      label: meta.label,
      charScale: params.charScale,
      elapsed: 0,
      duration: 0.72,
    };
    state.lastForm = form;
  }

  if (params.combo >= 9) {
    const extraForm = getExtraFangYuanForm(params.combo);
    const extraSkill = resolveExtraFangYuanSkill(extraForm, responseSec, params.isFastKill);
    state.effects.push({
      extraSkill,
      duration: extraSkill.duration,
      elapsed: 0,
      playerBaseX: params.playerBaseX,
      botHitX: params.botHitX,
      botHitY: params.botHitY,
      floorY: params.floorY,
      charScale: params.charScale,
      impactFired: false,
    });
    if (state.effects.length > 3) {
      state.effects.shift();
    }
    if (extraSkill.flashAlpha > 0) {
      state.screenFlash = Math.max(state.screenFlash, extraSkill.flashAlpha);
      state.screenFlashColor = extraSkill.flashColor;
    }
    return {
      calloutText: extraSkill.name,
      calloutSubtext: extraSkill.subtext,
      calloutColor: extraSkill.color,
      calloutGlow: extraSkill.glow,
      shakeTime: extraSkill.shakeTime,
      shakeMag: extraSkill.shakeMag,
      isFastKill: extraSkill.isFastKill,
    };
  }

  const skill = resolveFangYuanSkill(form, responseSec, params.isFastKill);

  state.effects.push({
    skill,
    duration: skill.duration,
    elapsed: 0,
    playerBaseX: params.playerBaseX,
    botHitX: params.botHitX,
    botHitY: params.botHitY,
    floorY: params.floorY,
    charScale: params.charScale,
    impactFired: false,
  });
  if (state.effects.length > 3) {
    state.effects.shift();
  }

  if (skill.id === 'f4_refine_heaven') {
    state.screenFlash = 0.42;
    state.screenFlashColor = '#fef08a';
  } else if (skill.isFastKill) {
    state.screenFlash = 0.22;
    state.screenFlashColor = skill.glow;
  }

  return {
    calloutText: skill.name,
    calloutSubtext: skill.subtext,
    calloutColor: skill.color,
    calloutGlow: skill.glow,
    shakeTime: skill.shakeTime,
    shakeMag: skill.shakeMag,
    isFastKill: skill.isFastKill,
  };
}

export function updateAndDrawFangYuanVfx(
  ctx: CanvasRenderingContext2D,
  state: FangYuanVfxState,
  params: { dt: number; rawDt: number; elapsedSim: number; width: number; height: number },
): void {
  const { dt, rawDt, elapsedSim, width, height } = params;

  if (state.screenFlash > 0.005) {
    ctx.save();
    ctx.fillStyle = state.screenFlashColor;
    ctx.globalAlpha = state.screenFlash;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    state.screenFlash = Math.max(0, state.screenFlash - rawDt * 2.2);
  }

  if (state.transformBurst) {
    const tb = state.transformBurst;
    tb.elapsed += rawDt;
    const p = Math.min(1, tb.elapsed / tb.duration);
    const fade = 1 - p;
    ctx.save();
    ctx.globalAlpha = fade * 0.9;
    const r = (18 + p * 68) * tb.charScale;
    ctx.beginPath();
    ctx.arc(tb.x, tb.y, r, 0, Math.PI * 2);
    strokeGlow(ctx, tb.color, 10 * tb.charScale * fade + 2, 0.55, '#ffffff', 2.4 * tb.charScale);
    ctx.beginPath();
    ctx.arc(tb.x, tb.y, r * 0.65, 0, Math.PI * 2);
    strokeGlow(ctx, tb.color, 4 * tb.charScale, 0.42, '#fef08a', 1.4 * tb.charScale);
    ctx.restore();
    if (tb.elapsed >= tb.duration) {
      state.transformBurst = null;
    }
  }

  for (let i = state.effects.length - 1; i >= 0; i--) {
    const ef = state.effects[i];
    ef.elapsed += dt;
    const t = Math.min(1, ef.elapsed / ef.duration);
    drawFangYuanSkillEffect(ctx, state, ef, t, elapsedSim);
    if (ef.elapsed >= ef.duration) {
      state.effects.splice(i, 1);
    }
  }

  // Particles capped <= 50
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

function spawnBurst(
  state: FangYuanVfxState,
  x: number,
  y: number,
  colors: string[],
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const spd = 70 + Math.random() * 140;
    pushParticle(state, {
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      size: 2.2 + Math.random() * 2.2,
      color: colors[i % colors.length],
      life: 0.34 + Math.random() * 0.16,
      maxLife: 0.5,
      gravity: 220,
    });
  }
}

function drawFangYuanSkillEffect(
  ctx: CanvasRenderingContext2D,
  state: FangYuanVfxState,
  ef: ActiveFYEffect,
  t: number,
  elapsedSim: number,
): void {
  const s = ef.charScale;
  const px = ef.playerBaseX;
  const bx = ef.botHitX;
  const by = ef.botHitY;
  const fy = ef.floorY;

  const fireImpactOnce = (atT: number, colors: string[], cnt = 12) => {
    if (!ef.impactFired && t >= atT) {
      ef.impactFired = true;
      spawnBurst(state, bx, by, colors, cnt);
    }
  };

  if (ef.extraSkill) {
    drawExtraFangYuanSkillEffect({
      ctx,
      skillId: ef.extraSkill.id,
      t,
      elapsedSim,
      px,
      bx,
      by,
      fy,
      s,
      fireImpact: fireImpactOnce,
    });
    return;
  }

  if (!ef.skill) return;
  const id = ef.skill.id;

  if (id === 'f1_moon_blade') {
    const p = Math.min(1, t / 0.58);
    const x = px + 20 * s + (bx - px - 12 * s) * p;
    ctx.save();
    ctx.globalAlpha = t < 0.72 ? 1 : (1 - t) / 0.28;
    ctx.translate(x, by);
    ctx.beginPath();
    ctx.arc(-10 * s, 0, 28 * s, -Math.PI * 0.42, Math.PI * 0.42);
    strokeGlow(ctx, '#38bdf8', 11 * s, 0.38, '#e0f2fe', 3.4 * s);
    ctx.restore();
    fireImpactOnce(0.5, ['#38bdf8', '#e0f2fe'], 10);
    return;
  }

  if (id === 'f1_spiral_bone') {
    const p = Math.min(1, t / 0.55);
    const x = px + 22 * s + (bx - px - 14 * s) * p;
    ctx.save();
    ctx.globalAlpha = t < 0.75 ? 1 : (1 - t) / 0.25;
    // White-silver bone spear
    ctx.beginPath();
    ctx.moveTo(x - 36 * s, by);
    ctx.lineTo(x + 12 * s, by);
    strokeGlow(ctx, '#94a3b8', 7 * s, 0.42, '#ffffff', 3 * s);
    // 3 concentric spinning wind ellipse rings
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.ellipse(x - (8 + r * 10) * s, by, 5 * s, (12 + r * 5) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#cbd5e1', 4 * s, 0.35, '#f8fafc', 1.6 * s);
    }
    ctx.restore();
    fireImpactOnce(0.48, ['#f8fafc', '#94a3b8'], 12);
    return;
  }

  if (id === 'f2_fixed_immortal') {
    const fade = t < 0.7 ? 1 : (1 - t) / 0.3;
    ctx.save();
    ctx.globalAlpha = fade;
    // Emerald magic circle under feet
    ctx.beginPath();
    ctx.ellipse(px, fy - 2, 34 * s, 9 * s, 0, 0, Math.PI * 2);
    strokeGlow(ctx, '#10b981', 7 * s, 0.4, '#d1fae5', 2.2 * s);
    // 3 emerald chibi afterimages sliding toward Boss
    for (let i = 0; i < 3; i++) {
      const f = Math.min(1, (t - i * 0.08) / 0.48);
      if (f <= 0) continue;
      ctx.save();
      ctx.translate(px + (bx - px - 22 * s) * f, fy);
      ctx.scale(s, s);
      drawChibiBody(ctx, { form: 2, time: elapsedSim, lean: 0.25, tintColor: '#10b981', alpha: 0.46 });
      ctx.restore();
    }
    ctx.restore();
    fireImpactOnce(0.55, ['#10b981', '#a7f3d0'], 10);
    return;
  }

  if (id === 'f2_strength_palm') {
    const slam = Math.min(1, t / 0.28);
    const fade = t < 0.7 ? 1 : (1 - t) / 0.3;
    const py = -42 * s + (fy - 22 * s + 42 * s) * (1 - Math.pow(1 - slam, 3));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 24 * s, py - 18 * s, 48 * s, 32 * s, 10 * s);
    ctx.fill();
    ctx.stroke();
    if (slam >= 0.9) {
      const sw = (t - 0.25) / 0.75;
      ctx.beginPath();
      ctx.ellipse(bx, fy - 3, (22 + sw * 68) * s, (7 + sw * 16) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#f59e0b', 8 * s, 0.45 * (1 - sw), '#fef08a', 2.6 * s);
    }
    ctx.restore();
    fireImpactOnce(0.28, ['#fbbf24', '#fef08a'], 14);
    return;
  }

  if (id === 'f2_myriad_self') {
    // 5 glowing blue-white chibi clones rushing together toward Boss!
    for (let i = 0; i < 5; i++) {
      const p = Math.min(1, Math.max(0, (t - i * 0.05) / 0.56));
      if (p <= 0) continue;
      const cx = px + (bx - px) * p;
      const cy = fy + ((i - 2) * 14) * s;
      ctx.save();
      ctx.translate(cx, Math.min(fy + 2, cy));
      ctx.scale(s * 0.86, s * 0.86);
      drawChibiBody(ctx, {
        form: 2,
        time: elapsedSim,
        lean: 0.3,
        tintColor: i % 2 === 0 ? '#7dd3fc' : '#e0f2fe',
        alpha: 0.55 * (1 - p * 0.35),
      });
      ctx.restore();
    }
    fireImpactOnce(0.5, ['#38bdf8', '#e0f2fe'], 14);
    return;
  }

  if (id === 'f2_cicada_slash') {
    // Green-gold crescent arc tearing a jagged dark emerald-rimmed rift at Boss!
    const fade = t < 0.65 ? 1 : (1 - t) / 0.35;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(bx, by);
    // Crescent arc
    ctx.beginPath();
    ctx.arc(-8 * s, 0, 44 * s, -Math.PI * 0.55, Math.PI * 0.55);
    strokeGlow(ctx, '#10b981', 14 * s, 0.42, '#fef08a', 4 * s);
    // Jagged dark space rift
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(-10 * s, -36 * s);
    ctx.lineTo(6 * s, -10 * s);
    ctx.lineTo(-4 * s, 12 * s);
    ctx.lineTo(8 * s, 34 * s);
    ctx.stroke();
    strokeGlow(ctx, '#34d399', 4 * s, 0.7, '#d1fae5', 1.4 * s);
    ctx.restore();
    fireImpactOnce(0.2, ['#34d399', '#fef08a'], 16);
    return;
  }

  if (id === 'f3_five_finger_sword') {
    const p = Math.min(1, t / 0.52);
    const fade = t < 0.72 ? 1 : (1 - t) / 0.28;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 5; i++) {
      const ang = (i - 2) * 0.14;
      const sx = px + 18 * s;
      const sy = by - 8 * s;
      const dist = (bx - sx) * p;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(ang) * dist * 0.5, sy + Math.sin(ang) * dist * 0.5);
      ctx.lineTo(sx + Math.cos(ang) * dist, sy + Math.sin(ang) * dist);
      strokeGlow(ctx, '#f59e0b', 7 * s, 0.42, '#fef9c3', 2.4 * s);
    }
    ctx.restore();
    fireImpactOnce(0.46, ['#fbbf24', '#fef9c3'], 14);
    return;
  }

  if (id === 'f3_reverse_flow') {
    const fade = t < 0.72 ? 1 : (1 - t) / 0.28;
    ctx.save();
    ctx.globalAlpha = fade;
    // Water shield sphere around Phương Nguyên
    ctx.beginPath();
    ctx.arc(px, fy - 30 * s, (30 + t * 8) * s, 0, Math.PI * 2);
    strokeGlow(ctx, '#38bdf8', 10 * s, 0.4, '#e0f2fe', 3 * s);
    // Reflected shockwave laser into Boss
    if (t > 0.18) {
      ctx.beginPath();
      ctx.moveTo(px + 28 * s, by);
      ctx.lineTo(bx + 12 * s, by);
      strokeGlow(ctx, '#ef4444', 14 * s, 0.4, '#fef08a', 4 * s);
    }
    ctx.restore();
    fireImpactOnce(0.28, ['#38bdf8', '#f87171'], 14);
    return;
  }

  if (id === 'f3_myriad_dragons') {
    // 3 undulating blue-silver spirit dragons surging through Boss
    const fade = t < 0.75 ? 1 : (1 - t) / 0.25;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let d = 0; d < 3; d++) {
      const startX = px + 14 * s;
      const headX = startX + (bx - startX + 36 * s) * Math.min(1, t / 0.6);
      const baseY = by + (d - 1) * 18 * s;
      ctx.beginPath();
      ctx.moveTo(startX, baseY);
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const f = k / steps;
        ctx.lineTo(
          startX + (headX - startX) * f,
          baseY + Math.sin(f * 8 - elapsedSim * 16 + d * 2) * 11 * s,
        );
      }
      strokeGlow(ctx, '#06b6d4', 11 * s, 0.36, '#e0f2fe', 3.6 * s);
    }
    ctx.restore();
    fireImpactOnce(0.45, ['#38bdf8', '#e0f2fe'], 16);
    return;
  }

  if (id === 'f4_dream_butterfly') {
    // 12 purple-pink butterflies waving toward Boss then blooming stars!
    for (let b = 0; b < 12; b++) {
      const delay = b * 0.032;
      const p = Math.min(1, Math.max(0, (t - delay) / 0.56));
      if (p <= 0 || p >= 1) continue;
      const x = px + 20 * s + (bx - px - 12 * s) * p;
      const y =
        by + (b % 3 - 1) * 18 * s + Math.sin(p * 10 + b) * 14 * s;
      drawDreamButterfly(ctx, x, y, elapsedSim + b * 0.3, 0.9 * s);
    }
    fireImpactOnce(0.54, ['#c084fc', '#f472b6', '#fef08a'], 18);
    return;
  }

  if (id === 'f4_qi_sea') {
    // Layered blue-white tsunami qi wave sweeping across entire arena floor!
    const travel = Math.min(1, t / 0.65);
    const fade = t < 0.72 ? 1 : (1 - t) / 0.28;
    const headX = px + 24 * s + (bx - px + 48 * s) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let layer = 0; layer < 2; layer++) {
      const h = (52 - layer * 14) * s;
      ctx.fillStyle = layer === 0 ? 'rgba(2, 132, 199, 0.5)' : 'rgba(224, 242, 254, 0.62)';
      ctx.beginPath();
      ctx.moveTo(px - 10 * s, fy);
      ctx.lineTo(headX - 24 * s, fy - h);
      ctx.quadraticCurveTo(headX + 18 * s, fy - h * 1.15, headX + 8 * s, fy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    fireImpactOnce(0.45, ['#38bdf8', '#e0f2fe'], 16);
    return;
  }

  // f4_refine_heaven — Refinement array overhead + vertical gold-red pillar!
  const fade = t < 0.74 ? Math.min(1, t / 0.1) : (1 - t) / 0.26;
  ctx.save();
  ctx.globalAlpha = fade;
  // Overhead rotating geometric refinement circle above Boss
  const arrayY = Math.max(26, by - 78 * s);
  ctx.save();
  ctx.translate(bx, arrayY);
  ctx.scale(1.3, 0.34);
  ctx.rotate(elapsedSim * 4);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 48 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 34 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Massive vertical gold-red pillar slamming Boss!
  const pillarW = (42 + Math.sin(elapsedSim * 44) * 5) * s * fade;
  const pg = ctx.createLinearGradient(bx - pillarW * 0.5, 0, bx + pillarW * 0.5, 0);
  pg.addColorStop(0, 'rgba(239, 68, 68, 0)');
  pg.addColorStop(0.25, '#ef4444');
  pg.addColorStop(0.5, '#fef08a');
  pg.addColorStop(0.75, '#f59e0b');
  pg.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = pg;
  ctx.fillRect(bx - pillarW * 0.5, arrayY, pillarW, fy - arrayY);
  ctx.restore();
  fireImpactOnce(0.18, ['#fef08a', '#ef4444', '#10b981'], 22);
}
