/**
 * Son Goku — 4 Ultimate Chibi 2D Vector Forms (Pack 2: Forms 5–8, Combo 9+) & 12 Killer Moves
 *
 * Forms:
 * - combo 9..10  -> 'ssj4'  (Super Saiyan 4 · Huyết Mạch Cự Viên)     [badge: SSJ4]
 * - combo 11..12 -> 'ssg'   (Super Saiyan God · Thần Lực Xích Viêm)    [badge: SSG]
 * - combo 13..14 -> 'ssbkk' (SSB Kaioken x20 · Lam Thần Giới Vương)    [badge: SSB KKx20]
 * - combo >= 15  -> 'mui'   (Bản Năng Vô Cực & Pháp Tướng Khí)         [badge: MUI]
 *
 * Style: 1:2 Chibi head:body ratio, bold #111827 outlines (lineWidth = 2.2), flat cel colors
 * + lightweight 2-pass glow strokes. Particle budget strictly <= 55; zero heavy shadowBlur.
 */

export type ExtraGokuForm = 'ssj4' | 'ssg' | 'ssbkk' | 'mui';

export interface ExtraGokuFormMeta {
  id: ExtraGokuForm;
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

export const EXTRA_GOKU_FORM_META: Record<ExtraGokuForm, ExtraGokuFormMeta> = {
  ssj4: {
    id: 'ssj4',
    badge: 'SSJ4',
    name: 'Super Saiyan 4',
    skillName: 'Kamehameha Đỏ x10',
    transformCallout: 'SUPER SAIYAN 4!',
    primaryColor: '#ef4444',
    secondaryColor: '#facc15',
    glowColor: '#dc2626',
    hpStart: '#991b1b',
    hpEnd: '#f59e0b',
  },
  ssg: {
    id: 'ssg',
    badge: 'SSG',
    name: 'Super Saiyan God',
    skillName: 'Thần Hỏa Thiên Thạch',
    transformCallout: 'SUPER SAIYAN GOD!',
    primaryColor: '#f43f5e',
    secondaryColor: '#fde047',
    glowColor: '#e11d48',
    hpStart: '#be123c',
    hpEnd: '#fb7185',
  },
  ssbkk: {
    id: 'ssbkk',
    badge: 'SSB KKx20',
    name: 'SSB Kaioken x20',
    skillName: 'Lam Đỏ Thần Kích',
    transformCallout: 'BLUE KAIOKEN x20!',
    primaryColor: '#06b6d4',
    secondaryColor: '#ef4444',
    glowColor: '#0891b2',
    hpStart: '#0e7490',
    hpEnd: '#ef4444',
  },
  mui: {
    id: 'mui',
    badge: 'MUI',
    name: 'True Ultra Instinct',
    skillName: 'Pháp Tướng Vô Cực',
    transformCallout: 'MASTERED ULTRA INSTINCT!',
    primaryColor: '#f8fafc',
    secondaryColor: '#a855f7',
    glowColor: '#6366f1',
    hpStart: '#4f46e5',
    hpEnd: '#e2e8f0',
  },
};

export function getExtraGokuForm(combo: number): ExtraGokuForm {
  if (combo >= 15) return 'mui';
  if (combo >= 13) return 'ssbkk';
  if (combo >= 11) return 'ssg';
  return 'ssj4';
}

export function isExtraGokuForm(form: string): form is ExtraGokuForm {
  return form === 'ssj4' || form === 'ssg' || form === 'ssbkk' || form === 'mui';
}

export type ExtraGokuSkillId =
  | 'f5_red_claw'
  | 'f5_dragon_impact'
  | 'f5_kame_x10'
  | 'f6_flaming_rush'
  | 'f6_god_bind'
  | 'f6_solar_meteor'
  | 'f7_ice_blue_x_slash'
  | 'f7_hakai_sphere'
  | 'f7_blue_red_strike'
  | 'f8_instinct_counter'
  | 'f8_shockwave_barrage'
  | 'mui_supreme_kame';

export interface ResolvedExtraGokuSkill {
  id: ExtraGokuSkillId;
  name: string;
  tier: 'normal' | 'fast' | 'instant';
  pose: 'punch' | 'kick' | 'beam' | 'roar' | 'idle';
  color: string;
  glow: string;
  duration: number;
  shakeTime: number;
  shakeMag: number;
  isFastKill: boolean;
  flashAlpha: number;
  flashColor: string;
}

export function resolveExtraGokuSkill(
  form: ExtraGokuForm,
  responseSec: number,
  isFastKillHint: boolean,
): ResolvedExtraGokuSkill {
  const t = Number.isFinite(responseSec) && responseSec > 0 ? responseSec : 3.0;

  if (form === 'ssj4') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f5_kame_x10',
        name: 'Kamehameha Đỏ x10',
        tier: 'instant',
        pose: 'beam',
        color: '#fecaca',
        glow: '#dc2626',
        duration: 0.96,
        shakeTime: 0.48,
        shakeMag: 12.2,
        isFastKill: true,
        flashAlpha: 0.34,
        flashColor: '#ef4444',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f5_dragon_impact',
        name: 'Long Xung Pháo',
        tier: 'fast',
        pose: 'punch',
        color: '#fed7aa',
        glow: '#ea580c',
        duration: 0.84,
        shakeTime: 0.34,
        shakeMag: 8.6,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#ef4444',
      };
    }
    return {
      id: 'f5_red_claw',
      name: 'Xích Vĩ Cuồng Trảo',
      tier: 'normal',
      pose: 'punch',
      color: '#fecaca',
      glow: '#ef4444',
      duration: 0.74,
      shakeTime: 0.24,
      shakeMag: 6.0,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#ef4444',
    };
  }

  if (form === 'ssg') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f6_solar_meteor',
        name: 'Thần Hỏa Thiên Thạch',
        tier: 'instant',
        pose: 'beam',
        color: '#fef08a',
        glow: '#f43f5e',
        duration: 0.94,
        shakeTime: 0.46,
        shakeMag: 11.6,
        isFastKill: true,
        flashAlpha: 0.32,
        flashColor: '#fb7185',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f6_god_bind',
        name: 'Trói Buộc Thần Thánh (God Bind)',
        tier: 'fast',
        pose: 'beam',
        color: '#fde68a',
        glow: '#f43f5e',
        duration: 0.84,
        shakeTime: 0.28,
        shakeMag: 7.0,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#f43f5e',
      };
    }
    return {
      id: 'f6_flaming_rush',
      name: 'Liên Hoàn Hỏa Quyền',
      tier: 'normal',
      pose: 'punch',
      color: '#fecdd3',
      glow: '#f43f5e',
      duration: 0.78,
      shakeTime: 0.26,
      shakeMag: 6.4,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#f43f5e',
    };
  }

  if (form === 'ssbkk') {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f7_blue_red_strike',
        name: 'Lam Đỏ Thần Kích',
        tier: 'instant',
        pose: 'punch',
        color: '#cffafe',
        glow: '#ef4444',
        duration: 0.96,
        shakeTime: 0.5,
        shakeMag: 12.8,
        isFastKill: true,
        flashAlpha: 0.36,
        flashColor: '#06b6d4',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f7_hakai_sphere',
        name: 'Hủy Diệt Cầu (Hakai Sphere)',
        tier: 'fast',
        pose: 'beam',
        color: '#f5d0fe',
        glow: '#9333ea',
        duration: 0.88,
        shakeTime: 0.34,
        shakeMag: 8.6,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#9333ea',
      };
    }
    return {
      id: 'f7_ice_blue_x_slash',
      name: 'Băng Lam Thuấn Đao',
      tier: 'normal',
      pose: 'punch',
      color: '#cffafe',
      glow: '#06b6d4',
      duration: 0.76,
      shakeTime: 0.26,
      shakeMag: 6.2,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#06b6d4',
    };
  }

  // Form 8: True Ultra Instinct (Combo 15+ — VIP PRO)
  if (t < 1.5 || isFastKillHint) {
    return {
      id: 'mui_supreme_kame',
      name: 'Pháp Tướng Vô Cực · Supreme Kamehameha',
      tier: 'instant',
      pose: 'beam',
      color: '#f8fafc',
      glow: '#818cf8',
      duration: 1.12,
      shakeTime: 0.64,
      shakeMag: 15.6,
      isFastKill: true,
      flashAlpha: 0.5,
      flashColor: '#e0e7ff',
    };
  }
  if (t < 2.6) {
    return {
      id: 'f8_shockwave_barrage',
      name: 'Liên Hoàn Sóng Xung Kích',
      tier: 'fast',
      pose: 'punch',
      color: '#e0e7ff',
      glow: '#a855f7',
      duration: 0.88,
      shakeTime: 0.36,
      shakeMag: 9.0,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#a855f7',
    };
  }
  return {
    id: 'f8_instinct_counter',
    name: 'Né Tránh Bản Năng & Phản Đòn',
    tier: 'normal',
    pose: 'beam',
    color: '#f1f5f9',
    glow: '#38bdf8',
    duration: 0.8,
    shakeTime: 0.28,
    shakeMag: 6.8,
    isFastKill: false,
    flashAlpha: 0,
    flashColor: '#94a3b8',
  };
}

/** Shared lightweight 2-pass glow stroke */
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

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.25, -r * 0.25);
  ctx.lineTo(r, 0);
  ctx.lineTo(r * 0.25, r * 0.25);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.25, r * 0.25);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-r * 0.25, -r * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Giant Silver Ki Avatar (Pháp Tướng Khí Bạc) hovering majestically behind True UI Goku */
function drawSilverKiAvatar(ctx: CanvasRenderingContext2D, time: number, pose: string): void {
  const bob = Math.sin(time * 2.6) * 2.5;
  ctx.save();
  ctx.translate(-6, -24 + bob);
  ctx.scale(2.15, 2.15);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.lineWidth = 1.1;

  // Shoulders & torso
  ctx.beginPath();
  ctx.moveTo(-16, -2);
  ctx.quadraticCurveTo(-24, -18, -14, -26);
  ctx.lineTo(14, -26);
  ctx.quadraticCurveTo(24, -18, 16, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Giant arms (spread outward when idle, thrust right on beam!)
  if (pose === 'beam') {
    ctx.beginPath();
    ctx.roundRect(10, -24, 16, 7, 3.5);
    ctx.fill();
    ctx.stroke();
  } else {
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(s * 16, -22);
      ctx.quadraticCurveTo(s * 26, -18, s * 28, -8);
      ctx.lineWidth = 6.2;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
      ctx.stroke();
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.beginPath();
      ctx.arc(s * 28, -6, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  // Head & spiky UI hair silhouette
  ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.75)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(0, -34, 8.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-8, -36);
  ctx.lineTo(-16, -42);
  ctx.lineTo(-9, -45);
  ctx.lineTo(-10, -54);
  ctx.lineTo(-3, -47);
  ctx.lineTo(2, -57);
  ctx.lineTo(6, -46);
  ctx.lineTo(14, -52);
  ctx.lineTo(10, -42);
  ctx.lineTo(16, -38);
  ctx.lineTo(8, -36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing white-blue avatar eyes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(-2.5, -33, 2, 1.1, 0.12, 0, Math.PI * 2);
  ctx.ellipse(3.5, -33, 2, 1.1, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSpikyChibiHead(
  ctx: CanvasRenderingContext2D,
  opts: {
    hairColor: string;
    hairShade: string;
    eyeColor: string;
    ssj4Eyes?: boolean;
    longMane?: boolean;
    breath: number;
    pose: string;
  },
): void {
  const b = opts.breath;
  const outline = '#111827';

  // SSJ4 wild lion-mane back hair
  if (opts.longMane) {
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, -50 + b);
    ctx.lineTo(-26, -38 + b);
    ctx.lineTo(-19, -30 + b);
    ctx.lineTo(-26, -22);
    ctx.lineTo(-12, -18);
    ctx.lineTo(12, -18);
    ctx.lineTo(24, -23);
    ctx.lineTo(19, -32 + b);
    ctx.lineTo(24, -40 + b);
    ctx.lineTo(12, -50 + b);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Round chibi head (r = 14 matching Forms 1–4)
  ctx.fillStyle = '#fde2c8';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -43 + b, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sharp spiky hair
  ctx.fillStyle = opts.hairColor;
  ctx.beginPath();
  ctx.moveTo(-13.5, -45 + b);
  ctx.lineTo(-23, -53 + b);
  ctx.lineTo(-14, -56 + b);
  ctx.lineTo(-17, -69 + b);
  ctx.lineTo(-6, -61 + b);
  ctx.lineTo(0, -73 + b);
  ctx.lineTo(7, -60 + b);
  ctx.lineTo(18, -70 + b);
  ctx.lineTo(13, -54 + b);
  ctx.lineTo(23, -51 + b);
  ctx.lineTo(13, -46 + b);
  ctx.lineTo(6, -44 + b);
  ctx.lineTo(1, -50 + b);
  ctx.lineTo(-5, -44 + b);
  ctx.lineTo(-10, -49 + b);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Highlight stripe
  ctx.strokeStyle = opts.hairShade;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -60 + b);
  ctx.lineTo(0, -67 + b);
  ctx.moveTo(6, -58 + b);
  ctx.lineTo(12, -64 + b);
  ctx.stroke();

  // Eyes (with iconic crimson rims for SSJ4!)
  if (opts.ssj4Eyes) {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(-2.8, -39.5 + b, 3.8, 2.9, 0, 0, Math.PI * 2);
    ctx.ellipse(6.5, -39.5 + b, 3.6, 2.9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-2.8, -39.5 + b, 3.5, 2.7, 0, 0, Math.PI * 2);
  ctx.ellipse(6.5, -39.5 + b, 3.3, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = opts.eyeColor;
  ctx.beginPath();
  ctx.ellipse(-2.0, -39.5 + b, 2.0, 2.1, 0, 0, Math.PI * 2);
  ctx.ellipse(7.2, -39.5 + b, 1.9, 2.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fierce brows
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-6.5, -44.2 + b);
  ctx.lineTo(1.2, -41.5 + b);
  ctx.moveTo(3.0, -41.5 + b);
  ctx.lineTo(10.2, -44.2 + b);
  ctx.stroke();

  // Mouth
  if (opts.pose === 'beam' || opts.pose === 'roar') {
    ctx.fillStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(2.5, -33.2 + b, 3.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0.2, -33.5 + b);
    ctx.lineTo(4.6, -34.2 + b);
    ctx.stroke();
  }
}

/* ==========================================================================
 * MAIN CHIBI RENDERER FOR FORMS 5–8 (SSJ4 / SSG / SSB KKx20 / MUI)
 * ========================================================================== */

export interface DrawExtraGokuOpts {
  form: ExtraGokuForm;
  x: number;
  floorY: number;
  jumpY: number;
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  pose: string;
  defeatedProg: number;
  ghostAlpha?: number;
  ghostTintColor?: string;
}

export function drawExtraGoku(ctx: CanvasRenderingContext2D, opts: DrawExtraGokuOpts): void {
  const {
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
  } = opts;

  const breath = Math.sin(time * 3.4) * 1.1;
  const reach = swing * 6;
  const pulse = 1 + Math.sin(time * 12) * 0.08;
  const outline = ghostTintColor ? '#bae6fd' : '#111827';
  const skin = ghostTintColor ?? '#fde2c8';

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  if (ghostAlpha !== undefined) {
    ctx.globalAlpha = ghostAlpha;
  } else if (defeatedProg > 0.01) {
    ctx.rotate(-defeatedProg * 0.48);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Ground contact shadow
  if (ghostAlpha === undefined) {
    ctx.fillStyle =
      form === 'ssj4'
        ? 'rgba(220,38,38,0.34)'
        : form === 'ssg'
          ? 'rgba(244,63,94,0.34)'
          : form === 'ssbkk'
            ? 'rgba(6,182,212,0.34)'
            : 'rgba(168,85,247,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 19, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(0, jumpY / Math.max(0.5, scale));
  ctx.rotate(lean * 0.5);

  // --- Giant Silver Ki Avatar behind True UI Goku (Form 8!) ---
  if (!ghostTintColor && form === 'mui') {
    drawSilverKiAvatar(ctx, time, pose);
  }

  // --- Aura layers per Form ---
  if (!ghostTintColor) {
    if (form === 'ssbkk') {
      // Iconic dual-layer Kaioken x20 aura: OUTER crimson fire + INNER neon cyan!
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
      ctx.beginPath();
      ctx.moveTo(-32 * pulse, -2);
      ctx.quadraticCurveTo(-38 * pulse, -42, -10, -82 * pulse);
      ctx.lineTo(0, -94 * pulse);
      ctx.lineTo(12, -80 * pulse);
      ctx.quadraticCurveTo(38 * pulse, -40, 32 * pulse, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.46)';
      ctx.beginPath();
      ctx.ellipse(0, -34, 21 * pulse, 32 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const auraCol =
        form === 'ssj4'
          ? 'rgba(220, 38, 38, 0.42)'
          : form === 'ssg'
            ? 'rgba(244, 63, 94, 0.42)'
            : 'rgba(192, 132, 252, 0.32)';
      const innerCol =
        form === 'ssj4'
          ? 'rgba(250, 204, 21, 0.34)'
          : form === 'ssg'
            ? 'rgba(253, 224, 71, 0.32)'
            : 'rgba(224, 242, 254, 0.38)';
      ctx.save();
      ctx.fillStyle = auraCol;
      ctx.beginPath();
      ctx.moveTo(-28 * pulse, -2);
      ctx.quadraticCurveTo(-34 * pulse, -40, -8, -76 * pulse);
      ctx.lineTo(0, -88 * pulse);
      ctx.lineTo(10, -74 * pulse);
      ctx.quadraticCurveTo(34 * pulse, -38, 28 * pulse, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = innerCol;
      ctx.beginPath();
      ctx.ellipse(0, -34, 18 * pulse, 28 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- SSJ4 Red Monkey Tail swaying behind back ---
  if (form === 'ssj4') {
    const tw = Math.sin(time * 4.5) * 4;
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.bezierCurveTo(-24, -8, -32, -24 + tw, -26, -34 + tw);
    strokeGlow(ctx, '#111827', 7.2, 1, ghostTintColor ?? '#dc2626', 4.4);
  }

  // --- Chibi Legs & Boots ---
  const pantsColor =
    ghostTintColor ?? (form === 'ssj4' ? '#eab308' : '#f97316');
  const beltColor = ghostTintColor ?? '#1d4ed8';
  ctx.fillStyle = pantsColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-11, -13, 9.5, 10, 3);
  ctx.roundRect(1.5, -13, 9.5, 10, 3);
  ctx.fill();
  ctx.stroke();

  // Boots
  ctx.fillStyle = beltColor;
  ctx.beginPath();
  ctx.roundRect(-12, -6, 10.5, 6.5, 2.5);
  ctx.roundRect(1.5, -6, 11.5, 6.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // --- Torso per Form ---
  if (form === 'ssj4') {
    // Crimson fur chest + bare peach abs center strip
    ctx.fillStyle = ghostTintColor ?? '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-11, -30 + breath * 0.4);
    ctx.lineTo(11, -30 + breath * 0.4);
    ctx.lineTo(12.5, -12);
    ctx.lineTo(-12.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!ghostTintColor) {
      ctx.fillStyle = '#fde2c8';
      ctx.fillRect(-4.2, -25 + breath * 0.3, 8.4, 11);
    }
  } else if (form === 'mui') {
    // Shirtless muscular chibi torso (True UI)
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-10.5, -30 + breath * 0.4);
    ctx.lineTo(10.5, -30 + breath * 0.4);
    ctx.lineTo(12, -12);
    ctx.lineTo(-12, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!ghostTintColor) {
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-5, -22);
      ctx.lineTo(5, -22);
      ctx.moveTo(0, -25);
      ctx.lineTo(0, -16);
      ctx.stroke();
    }
  } else {
    // Classic orange gi + blue undershirt (SSG & SSB KKx20)
    ctx.fillStyle = ghostTintColor ?? '#f97316';
    ctx.beginPath();
    ctx.moveTo(-10, -30 + breath * 0.4);
    ctx.lineTo(10, -30 + breath * 0.4);
    ctx.lineTo(12, -12);
    ctx.lineTo(-12, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = beltColor;
    ctx.beginPath();
    ctx.moveTo(-5.5, -30 + breath * 0.4);
    ctx.lineTo(0.5, -20 + breath * 0.4);
    ctx.lineTo(6.5, -30 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // Blue belt sash
  ctx.fillStyle = beltColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.8;
  ctx.fillRect(-11.5, -16 + breath * 0.3, 23, 4.4);
  ctx.strokeRect(-11.5, -16 + breath * 0.3, 23, 4.4);

  // Extended arm & fist
  ctx.fillStyle = ghostTintColor ?? (form === 'ssj4' ? '#dc2626' : '#fde2c8');
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(7, -27 + breath * 0.4, 12 + reach * 0.5, 6.2, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = beltColor;
  ctx.fillRect(14 + reach * 0.5, -27.2 + breath * 0.4, 3.5, 6.6);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(20 + reach * 0.5, -24 + breath * 0.4, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head & Hair per Form
  if (!ghostTintColor) {
    drawSpikyChibiHead(ctx, {
      hairColor:
        form === 'ssj4'
          ? '#111827'
          : form === 'ssg'
            ? '#f43f5e'
            : form === 'ssbkk'
              ? '#06b6d4'
              : '#f8fafc',
      hairShade:
        form === 'ssj4'
          ? '#374151'
          : form === 'ssg'
            ? '#fda4af'
            : form === 'ssbkk'
              ? '#a5f3fc'
              : '#cbd5e1',
      eyeColor:
        form === 'ssj4'
          ? '#facc15'
          : form === 'ssg'
            ? '#e11d48'
            : form === 'ssbkk'
              ? '#06b6d4'
              : '#cbd5e1',
      ssj4Eyes: form === 'ssj4',
      longMane: form === 'ssj4',
      breath,
      pose,
    });
  } else {
    ctx.fillStyle = ghostTintColor;
    ctx.beginPath();
    ctx.arc(0, -43 + breath, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // SSG floating 4-point golden stars / MUI galactic stardust
  if (!ghostTintColor && (form === 'ssg' || form === 'mui')) {
    const col = form === 'ssg' ? '#fde047' : '#e0f2fe';
    for (let i = 0; i < 4; i++) {
      const ang = time * 2.2 + (i * Math.PI) / 2;
      drawFourPointStar(
        ctx,
        Math.cos(ang) * 28,
        -32 + Math.sin(ang * 1.4) * 20,
        3.6 + (i % 2) * 1.4,
        col,
      );
    }
  }

  // Hit flash overlay
  if (ghostAlpha === undefined && flashAlpha > 0.02) {
    ctx.globalAlpha = Math.min(0.8, flashAlpha);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -30, 18, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* ==========================================================================
 * 12 ULTIMATE VFX FOR FORMS 5–8
 * ========================================================================== */

export interface DrawExtraGokuSkillParams {
  ctx: CanvasRenderingContext2D;
  skillId: ExtraGokuSkillId;
  t: number;
  elapsedSim: number;
  px: number;
  bx: number;
  by: number;
  fy: number;
  s: number;
  fireImpact: (atT: number, colors: string[], count?: number) => void;
}

export function drawExtraGokuSkillVfx(p: DrawExtraGokuSkillParams): void {
  const { ctx, skillId, t, elapsedSim, px, bx, by, fy, s, fireImpact } = p;
  const fade = t < 0.72 ? 1 : (1 - t) / 0.28;

  // ==================== FORM 5: SSJ4 ====================
  if (skillId === 'f5_red_claw') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.08) / 0.34));
      if (f <= 0) continue;
      const yOff = (i - 1) * 16 * s;
      ctx.beginPath();
      ctx.moveTo(bx - 40 * s, by + yOff - 16 * s);
      ctx.quadraticCurveTo(bx, by + yOff + 4 * s, bx - 40 * s + 86 * s * f, by + yOff + 18 * s * f);
      strokeGlow(ctx, '#dc2626', 11 * s, 0.52, '#fef08a', 3.0 * s);
    }
    ctx.restore();
    fireImpact(0.28, ['#ef4444', '#facc15', '#ffffff'], 16);
    return;
  }

  if (skillId === 'f5_dragon_impact') {
    const slam = Math.min(1, t / 0.32);
    const pillarH = 98 * s * Math.sin(Math.min(1, t / 0.85) * Math.PI);
    ctx.save();
    ctx.globalAlpha = fade;
    const pg = ctx.createLinearGradient(bx - 36 * s, 0, bx + 36 * s, 0);
    pg.addColorStop(0, 'rgba(220,38,38,0)');
    pg.addColorStop(0.3, '#dc2626');
    pg.addColorStop(0.5, '#fef08a');
    pg.addColorStop(0.7, '#f97316');
    pg.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(bx - 36 * s, fy - pillarH, 72 * s, pillarH);
    if (slam >= 0.6) {
      ctx.beginPath();
      ctx.ellipse(bx, fy - 3, (22 + t * 56) * s, (7 + t * 14) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#ef4444', 7 * s, 0.55 * fade, '#fef08a', 2.2 * s);
    }
    ctx.restore();
    fireImpact(0.3, ['#ef4444', '#facc15', '#f97316'], 20);
    return;
  }

  if (skillId === 'f5_kame_x10') {
    const beamH = (28 + Math.sin(elapsedSim * 44) * 4) * s * fade;
    const startX = px + 24 * s;
    const len = bx - startX + 80 * s;
    ctx.save();
    ctx.globalAlpha = fade;
    const bg = ctx.createLinearGradient(0, by - beamH, 0, by + beamH);
    bg.addColorStop(0, 'rgba(220,38,38,0)');
    bg.addColorStop(0.28, '#dc2626');
    bg.addColorStop(0.5, '#fef2f2');
    bg.addColorStop(0.72, '#ef4444');
    bg.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(startX, by - beamH, len, beamH * 2);
    // Swirling golden fire rings along red beam
    for (let r = 0; r < 4; r++) {
      const rx = startX + 24 * s + ((r * 58 + elapsedSim * 190) % Math.max(80, len));
      ctx.beginPath();
      ctx.ellipse(rx, by, 8 * s, beamH * 1.24, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#facc15', 5 * s, 0.72, '#fef9c3', 1.8 * s);
    }
    ctx.restore();
    fireImpact(0.2, ['#dc2626', '#facc15', '#ffffff'], 24);
    return;
  }

  // ==================== FORM 6: SSG ====================
  if (skillId === 'f6_flaming_rush') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 4; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.08) / 0.42));
      if (f <= 0) continue;
      const fx = px + 24 * s + (bx - px - 14 * s) * f;
      const fyOff = by + Math.sin(i * 1.9) * 16 * s;
      ctx.beginPath();
      ctx.moveTo(fx - 26 * s, fyOff);
      ctx.lineTo(fx, fyOff);
      strokeGlow(ctx, '#f43f5e', 8 * s, 0.45, '#fde047', 2.4 * s);
      ctx.fillStyle = 'rgba(244,63,94,0.72)';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(fx, fyOff, 8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    fireImpact(0.4, ['#f43f5e', '#facc15', '#ffffff'], 16);
    return;
  }

  if (skillId === 'f6_god_bind') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let r = 0; r < 4; r++) {
      const f = Math.min(1, Math.max(0, (t - r * 0.07) / 0.56));
      if (f <= 0) continue;
      const rx = px + 24 * s + (bx - px) * f;
      ctx.beginPath();
      ctx.ellipse(rx, by, 7 * s, (16 + r * 7) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#f43f5e', 7 * s, 0.62, '#fde047', 2.2 * s);
    }
    ctx.restore();
    fireImpact(0.46, ['#f43f5e', '#fde047', '#ffffff'], 16);
    return;
  }

  if (skillId === 'f6_solar_meteor') {
    const f = Math.min(1, t / 0.52);
    const sx = px + 24 * s + (bx - px) * f;
    const rad = (20 + (f > 0.85 ? (t - 0.44) * 58 : 0)) * s;
    ctx.save();
    ctx.globalAlpha = fade;
    const g = ctx.createRadialGradient(sx, by, 2, sx, by, rad);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#fde047');
    g.addColorStop(0.78, '#f43f5e');
    g.addColorStop(1, 'rgba(244,63,94,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, by, rad, 0, Math.PI * 2);
    ctx.fill();
    drawFourPointStar(ctx, sx, by, rad * 0.9, 'rgba(254,240,138,0.85)');
    ctx.restore();
    fireImpact(0.46, ['#f43f5e', '#fde047', '#ffffff'], 22);
    return;
  }

  // ==================== FORM 7: SSB KAIOKEN x20 ====================
  if (skillId === 'f7_ice_blue_x_slash') {
    ctx.save();
    ctx.globalAlpha = fade;
    const p1 = Math.min(1, t / 0.34);
    ctx.beginPath();
    ctx.moveTo(bx - 36 * s, by - 34 * s);
    ctx.lineTo(bx - 36 * s + 72 * s * p1, by - 34 * s + 68 * s * p1);
    strokeGlow(ctx, '#06b6d4', 12 * s, 0.55, '#cffafe', 3.4 * s);
    if (t > 0.12) {
      const p2 = Math.min(1, (t - 0.12) / 0.32);
      ctx.beginPath();
      ctx.moveTo(bx + 36 * s, by - 34 * s);
      ctx.lineTo(bx + 36 * s - 72 * s * p2, by - 34 * s + 68 * s * p2);
      strokeGlow(ctx, '#06b6d4', 12 * s, 0.55, '#ffffff', 3.4 * s);
    }
    ctx.restore();
    fireImpact(0.28, ['#06b6d4', '#cffafe', '#ffffff'], 18);
    return;
  }

  if (skillId === 'f7_hakai_sphere') {
    const f = Math.min(1, t / 0.52);
    const sx = px + 24 * s + (bx - px) * f;
    const rad = (18 + f * 18) * s;
    ctx.save();
    ctx.globalAlpha = fade;
    // Swirling outer cyan & purple ring
    ctx.beginPath();
    ctx.arc(sx, by, rad * 1.25, elapsedSim * 8, elapsedSim * 8 + Math.PI * 1.45);
    strokeGlow(ctx, '#06b6d4', 6 * s, 0.65, '#f5d0fe', 2.2 * s);
    // Dark destruction core
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(sx, by, rad * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    fireImpact(0.46, ['#a855f7', '#06b6d4', '#e0f2fe'], 22);
    return;
  }

  if (skillId === 'f7_blue_red_strike') {
    const f = Math.min(1, t / 0.46);
    const hx = px + 20 * s + (bx - px + 14 * s) * f;
    ctx.save();
    ctx.globalAlpha = fade;
    // Twin comet streak: cyan + crimson
    ctx.beginPath();
    ctx.moveTo(px - 10 * s, by - 6 * s);
    ctx.lineTo(hx, by - 6 * s);
    strokeGlow(ctx, '#06b6d4', 18 * s, 0.55, '#cffafe', 5 * s);
    ctx.beginPath();
    ctx.moveTo(px - 10 * s, by + 6 * s);
    ctx.lineTo(hx, by + 6 * s);
    strokeGlow(ctx, '#ef4444', 18 * s, 0.55, '#fecaca', 5 * s);
    if (f >= 0.85) {
      const rw = (t - 0.38) / 0.62;
      ctx.beginPath();
      ctx.arc(bx, by, (20 + rw * 68) * s, 0, Math.PI * 2);
      strokeGlow(ctx, '#06b6d4', 10 * s, 0.6 * (1 - rw), '#ffffff', 3 * s);
      ctx.beginPath();
      ctx.arc(bx, by, (12 + rw * 52) * s, 0, Math.PI * 2);
      strokeGlow(ctx, '#ef4444', 7 * s, 0.58 * (1 - rw), '#fecaca', 2 * s);
    }
    ctx.restore();
    fireImpact(0.4, ['#06b6d4', '#ef4444', '#ffffff'], 24);
    return;
  }

  // ==================== FORM 8: TRUE UI & PHÁP TƯỚNG KHÍ ====================
  if (skillId === 'f8_instinct_counter') {
    ctx.save();
    ctx.globalAlpha = fade;
    // Crisp silver palm blast to Boss
    const f = Math.min(1, t / 0.4);
    ctx.beginPath();
    ctx.moveTo(px + 22 * s, by);
    ctx.lineTo(px + 22 * s + (bx - px) * f, by);
    strokeGlow(ctx, '#38bdf8', 14 * s, 0.48, '#f8fafc', 4.5 * s);
    ctx.beginPath();
    ctx.arc(bx, by, (16 + t * 34) * s, 0, Math.PI * 2);
    strokeGlow(ctx, '#e2e8f0', 5 * s, 0.65 * fade, '#ffffff', 1.8 * s);
    ctx.restore();
    fireImpact(0.32, ['#f8fafc', '#38bdf8', '#c084fc'], 18);
    return;
  }

  if (skillId === 'f8_shockwave_barrage') {
    ctx.save();
    ctx.globalAlpha = fade;
    for (let r = 0; r < 5; r++) {
      const f = Math.min(1, Math.max(0, (t - r * 0.065) / 0.56));
      if (f <= 0) continue;
      const rx = px + 24 * s + (bx - px + 14 * s) * f;
      ctx.beginPath();
      ctx.ellipse(rx, by, (6 + f * 7) * s, (14 + f * 38) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, r % 2 === 0 ? '#a855f7' : '#38bdf8', 6.5 * s, 0.62 * (1 - f * 0.3), '#f8fafc', 2.2 * s);
    }
    ctx.restore();
    fireImpact(0.42, ['#f8fafc', '#a855f7', '#38bdf8'], 20);
    return;
  }

  // mui_supreme_kame — Giant galactic silver-blue-violet Supreme Kamehameha!
  const beamFade = t < 0.74 ? Math.min(1, t / 0.1) : (1 - t) / 0.26;
  const beamH = (40 + Math.sin(elapsedSim * 46) * 6) * s * beamFade;
  const startX = px + 24 * s;
  const len = bx - startX + 120 * s;
  ctx.save();
  ctx.globalAlpha = beamFade;
  const bg = ctx.createLinearGradient(0, by - beamH, 0, by + beamH);
  bg.addColorStop(0, 'rgba(168, 85, 247, 0)');
  bg.addColorStop(0.22, '#a855f7');
  bg.addColorStop(0.38, '#38bdf8');
  bg.addColorStop(0.5, '#ffffff');
  bg.addColorStop(0.62, '#bae6fd');
  bg.addColorStop(0.78, '#818cf8');
  bg.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(startX, by - beamH, len, beamH * 2);
  for (let r = 0; r < 4; r++) {
    const rx = startX + 28 * s + ((r * 60 + elapsedSim * 220) % Math.max(80, len));
    ctx.beginPath();
    ctx.ellipse(rx, by, 10 * s, beamH * 1.18, 0, 0, Math.PI * 2);
    strokeGlow(ctx, r % 2 === 0 ? '#a855f7' : '#38bdf8', 6 * s, 0.72, '#ffffff', 2.0 * s);
  }
  ctx.restore();
  fireImpact(0.18, ['#f8fafc', '#38bdf8', '#a855f7', '#fef08a'], 26);
}
