/**
 * Cổ Nguyệt Phương Nguyên — 5 Extended Chibi 2D Vector Forms (Combo 9+) & 15 Killer Moves
 *
 * Matches the bold #111827 outline (lineWidth = 2.2), 1:2 Chibi head:body ratio,
 * flat cel colors + lightweight 2-pass glowing VFX of fangYuanCanvasRenderer.ts.
 *
 * Particle budget strictly <= 55 per skill; zero heavy shadowBlur for 60fps mobile.
 */

export type ExtraFangYuanForm = 5 | 6 | 7 | 8 | 9;

export interface ExtraFormMeta {
  label: string;
  shortTitle: string;
  accent: string;
  flashColor: string;
}

export const EXTRA_FANG_YUAN_FORM_META: Record<ExtraFangYuanForm, ExtraFormMeta> = {
  5: {
    label: 'Tiên Cương Huyết Đạo',
    shortTitle: 'Bát Tí Ma Đầu',
    accent: '#ef4444',
    flashColor: '#ef4444',
  },
  6: {
    label: 'Nô Đạo Phân Thân · Ngô Soái',
    shortTitle: 'Long Nhân Nô Đạo',
    accent: '#f59e0b',
    flashColor: '#fbbf24',
  },
  7: {
    label: 'Mộng Đạo Phân Thân · Mộng Cầu Chân',
    shortTitle: 'Mộng Đạo',
    accent: '#a855f7',
    flashColor: '#c084fc',
  },
  8: {
    label: 'Biến Hóa Đạo · Chiến Bộ Độ',
    shortTitle: 'Cuồng Man',
    accent: '#f97316',
    flashColor: '#fb923c',
  },
  9: {
    label: 'Chí Tôn Hợp Nhất',
    shortTitle: 'Thiên · Trí · Trụ Đạo',
    accent: '#38bdf8',
    flashColor: '#fef08a',
  },
};

export function getExtraFangYuanForm(combo: number): ExtraFangYuanForm {
  if (combo >= 17) return 9;
  if (combo >= 15) return 8;
  if (combo >= 13) return 7;
  if (combo >= 11) return 6;
  return 5;
}

export type ExtraSkillId =
  | 'f5_blood_blade'
  | 'f5_eight_arm_barrage'
  | 'f5_blood_sea_tsunami'
  | 'f6_ant_swarm'
  | 'f6_dream_smoke'
  | 'f6_dragon_palace'
  | 'f7_dream_within_dream'
  | 'f7_pure_dream_orbs'
  | 'f7_dream_rift_crystals'
  | 'f8_eagle_claw'
  | 'f8_fire_cape_vortex'
  | 'f8_sword_flood_dragon'
  | 'f9_wisdom_meteors'
  | 'f9_time_river_freeze'
  | 'f9_supreme_rainbow_beam';

export interface ResolvedExtraSkill {
  id: ExtraSkillId;
  name: string;
  subtext: string;
  color: string;
  glow: string;
  duration: number;
  shakeTime: number;
  shakeMag: number;
  isFastKill: boolean;
  flashAlpha: number;
  flashColor: string;
}

export function resolveExtraFangYuanSkill(
  form: ExtraFangYuanForm,
  responseSec: number,
  isFastKillHint: boolean,
): ResolvedExtraSkill {
  const t = Number.isFinite(responseSec) && responseSec > 0 ? responseSec : 3.0;

  if (form === 5) {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f5_blood_sea_tsunami',
        name: 'Huyết Hải Trùng Thiên',
        subtext: 'Thuấn Sát!',
        color: '#fecaca',
        glow: '#dc2626',
        duration: 0.92,
        shakeTime: 0.42,
        shakeMag: 10.5,
        isFastKill: true,
        flashAlpha: 0.3,
        flashColor: '#dc2626',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f5_eight_arm_barrage',
        name: 'Bát Tí Lực Đạo Oanh Kích',
        subtext: `${t.toFixed(1)}s`,
        color: '#fee2e2',
        glow: '#ef4444',
        duration: 0.82,
        shakeTime: 0.3,
        shakeMag: 7.8,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#ef4444',
      };
    }
    return {
      id: 'f5_blood_blade',
      name: 'Huyết Đao Cổ · Huyết Nhận',
      subtext: `${t.toFixed(1)}s`,
      color: '#fecaca',
      glow: '#ef4444',
      duration: 0.72,
      shakeTime: 0.2,
      shakeMag: 5.0,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#ef4444',
    };
  }

  if (form === 6) {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f6_dragon_palace',
        name: 'Long Cung Trấn Áp',
        subtext: 'Thuấn Sát!',
        color: '#fef08a',
        glow: '#f59e0b',
        duration: 0.95,
        shakeTime: 0.46,
        shakeMag: 11.4,
        isFastKill: true,
        flashAlpha: 0.3,
        flashColor: '#fbbf24',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f6_dream_smoke',
        name: 'Mộng Lý Khinh Yên',
        subtext: `${t.toFixed(1)}s`,
        color: '#fde68a',
        glow: '#f472b6',
        duration: 0.86,
        shakeTime: 0.26,
        shakeMag: 6.4,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#f472b6',
      };
    }
    return {
      id: 'f6_ant_swarm',
      name: 'Nghĩ Quân Trùng Kích',
      subtext: `${t.toFixed(1)}s`,
      color: '#fef08a',
      glow: '#d97706',
      duration: 0.8,
      shakeTime: 0.22,
      shakeMag: 5.2,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#f59e0b',
    };
  }

  if (form === 7) {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f7_dream_rift_crystals',
        name: 'Mộng Dẫn Chư Thiên',
        subtext: 'Thuấn Sát!',
        color: '#fdf4ff',
        glow: '#a855f7',
        duration: 0.96,
        shakeTime: 0.44,
        shakeMag: 10.6,
        isFastKill: true,
        flashAlpha: 0.32,
        flashColor: '#c084fc',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f7_pure_dream_orbs',
        name: 'Thuần Mộng Cầu Chân Bạo',
        subtext: `${t.toFixed(1)}s`,
        color: '#f5d0fe',
        glow: '#38bdf8',
        duration: 0.84,
        shakeTime: 0.3,
        shakeMag: 7.4,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#a855f7',
      };
    }
    return {
      id: 'f7_dream_within_dream',
      name: 'Mộng Trung Chi Mộng',
      subtext: `${t.toFixed(1)}s`,
      color: '#e9d5ff',
      glow: '#818cf8',
      duration: 0.84,
      shakeTime: 0.22,
      shakeMag: 5.0,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#a855f7',
    };
  }

  if (form === 8) {
    if (t < 1.5 || isFastKillHint) {
      return {
        id: 'f8_sword_flood_dragon',
        name: 'Thượng Cổ Kiếm Giao Biến',
        subtext: 'Thuấn Sát!',
        color: '#fef9c3',
        glow: '#f97316',
        duration: 0.98,
        shakeTime: 0.5,
        shakeMag: 12.6,
        isFastKill: true,
        flashAlpha: 0.34,
        flashColor: '#fb923c',
      };
    }
    if (t < 2.6) {
      return {
        id: 'f8_fire_cape_vortex',
        name: 'Cuồng Man Huyết Chú · Phi Phong',
        subtext: `${t.toFixed(1)}s`,
        color: '#fed7aa',
        glow: '#ea580c',
        duration: 0.84,
        shakeTime: 0.32,
        shakeMag: 8.2,
        isFastKill: false,
        flashAlpha: 0,
        flashColor: '#f97316',
      };
    }
    return {
      id: 'f8_eagle_claw',
      name: 'Tự Do Tàn Biến · Ưng Trảo',
      subtext: `${t.toFixed(1)}s`,
      color: '#ffedd5',
      glow: '#f97316',
      duration: 0.72,
      shakeTime: 0.24,
      shakeMag: 6.0,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#f97316',
    };
  }

  // Form 9 (Combo 17+ — Đỉnh Phong)
  if (t < 1.5 || isFastKillHint) {
    return {
      id: 'f9_supreme_rainbow_beam',
      name: 'Thiên Đố Anh Tài · Chí Tôn Vô Cực',
      subtext: 'Thuấn Sát!',
      color: '#fef08a',
      glow: '#a855f7',
      duration: 1.08,
      shakeTime: 0.62,
      shakeMag: 15.0,
      isFastKill: true,
      flashAlpha: 0.48,
      flashColor: '#fef9c3',
    };
  }
  if (t < 2.6) {
    return {
      id: 'f9_time_river_freeze',
      name: 'Quang Âm Trường Hà · Ngưng Đọng',
      subtext: `${t.toFixed(1)}s`,
      color: '#e0f2fe',
      glow: '#38bdf8',
      duration: 0.9,
      shakeTime: 0.36,
      shakeMag: 8.8,
      isFastKill: false,
      flashAlpha: 0,
      flashColor: '#38bdf8',
    };
  }
  return {
    id: 'f9_wisdom_meteors',
    name: 'Trí Tuệ Quang Hoàn · Nhiên Niệm Phi Thạch',
    subtext: `${t.toFixed(1)}s`,
    color: '#fdf4ff',
    glow: '#c084fc',
    duration: 0.88,
    shakeTime: 0.3,
    shakeMag: 7.2,
    isFastKill: false,
    flashAlpha: 0,
    flashColor: '#c084fc',
  };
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

const WISDOM_COLORS = [
  '#f43f5e',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#2dd4bf',
  '#38bdf8',
  '#818cf8',
  '#c084fc',
  '#f472b6',
];

/* ==========================================================================
 * SMALL REUSABLE PROPS & GU WORMS FOR FORMS 5–9
 * ========================================================================== */

function drawBloodSphereGu(ctx: CanvasRenderingContext2D, x: number, y: number, r = 4.2): void {
  ctx.save();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fecaca';
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAntGu(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  scale = 1,
  angle = 0,
): void {
  const flap = Math.sin(time * 28 + x * 0.2) * 0.35;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Translucent golden wings
  ctx.fillStyle = 'rgba(254, 240, 138, 0.68)';
  ctx.beginPath();
  ctx.ellipse(-1, -4, 3.8, 1.8, -0.4 + flap, 0, Math.PI * 2);
  ctx.ellipse(-1, 4, 3.8, 1.8, 0.4 - flap, 0, Math.PI * 2);
  ctx.fill();
  // Segmented amber-red body
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(-3.5, 0, 2.8, 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(0.5, 0, 2.0, 1.5, 0, 0, Math.PI * 2);
  ctx.ellipse(3.2, 0, 1.6, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawDragonPalaceIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Rotating sun-ray halo
  ctx.save();
  ctx.rotate(time * 0.8);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -15.5);
    ctx.lineTo(0, -19.5);
    ctx.stroke();
  }
  ctx.restore();

  // Miniature pagoda silhouette
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  // Upper roof
  ctx.moveTo(-7, -3);
  ctx.lineTo(0, -9);
  ctx.lineTo(7, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Lower roof + hall body
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(0, -3);
  ctx.lineTo(10, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-7, 2, 14, 6);
  ctx.strokeRect(-7, 2, 14, 6);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(-2, 3.5, 4, 4.5);
  ctx.restore();
}

function drawDreamBubble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.55, 'rgba(192,132,252,0.18)');
  g.addColorStop(0.85, 'rgba(103,232,249,0.42)');
  g.addColorStop(1, 'rgba(244,114,182,0.45)');
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.34, r * 0.24, r * 0.14, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStarSpark(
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
  ctx.lineTo(r * 0.24, -r * 0.24);
  ctx.lineTo(r, 0);
  ctx.lineTo(r * 0.24, r * 0.24);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.24, r * 0.24);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-r * 0.24, -r * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMiniClock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(224,242,254,0.85)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(t * 2) * r * 0.72, Math.sin(t * 2) * r * 0.72);
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(t * 0.5) * r * 0.5, Math.sin(t * 0.5) * r * 0.5);
  ctx.stroke();
  ctx.restore();
}

/* ==========================================================================
 * SHARED CHIBI HEAD & ROBE BASE FOR FORMS 5–9 (1:2 RATIO, OUTLINE #111827)
 * ========================================================================== */

interface ChibiExtraHeadOpts {
  skin: string;
  breath: number;
  eyeType: 'blood' | 'calm' | 'fierce' | 'starry';
  hairHighlight?: boolean;
  headbandRed?: boolean;
  topBun?: boolean;
  dragonHorns?: boolean;
  zombieCracks?: boolean;
  time: number;
}

function drawSharedChibiHead(ctx: CanvasRenderingContext2D, o: ChibiExtraHeadOpts): void {
  const b = o.breath;

  // Round Chibi Head (r = 13.8 matching Fang Yuan Forms 1–4)
  ctx.fillStyle = o.skin;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -43 + b, 13.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Optional Zombie hairline cracks (Form 5)
  if (o.zombieCracks) {
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.72)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-10, -39 + b);
    ctx.lineTo(-7, -36 + b);
    ctx.lineTo(-9, -33 + b);
    ctx.moveTo(9, -38 + b);
    ctx.lineTo(6.5, -35 + b);
    ctx.stroke();
  }

  // Optional top-knot bun (Form 6 & Form 7)
  if (o.topBun) {
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, -59.5 + b, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = o.dragonHorns ? '#f59e0b' : '#c4b5fd';
    ctx.fillRect(-4.2, -56 + b, 8.4, 2.2);
  }

  // Top & framing sharp bangs (obsidian hair)
  ctx.fillStyle = '#111827';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, -45 + b, 14.3, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(13, -38 + b);
  ctx.lineTo(9, -46 + b);
  ctx.lineTo(3, -43 + b);
  ctx.lineTo(-2, -48 + b);
  ctx.lineTo(-8, -42 + b);
  ctx.lineTo(-13, -38 + b);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Starry galaxy highlight specks in hair (Form 9)
  if (o.hairHighlight) {
    ctx.fillStyle = '#e0f2fe';
    const stars = [
      [-6, -53],
      [2, -55],
      [8, -50],
      [-9, -47],
      [5, -47],
    ];
    stars.forEach(([sx, sy], idx) => {
      const tw = 0.65 + Math.sin(o.time * 5 + idx * 1.4) * 0.35;
      ctx.beginPath();
      ctx.arc(sx, sy + b, 1.05 * tw, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Optional golden dragon horns (Form 6 — Ngô Soái)
  if (o.dragonHorns) {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.8;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 6, -53 + b);
      ctx.quadraticCurveTo(side * 15, -59 + b, side * 12, -68 + b);
      ctx.lineTo(side * 8.5, -60 + b);
      ctx.quadraticCurveTo(side * 10, -56 + b, side * 3.5, -54 + b);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  // Optional crimson headband (Form 8 — Chiến Bộ Độ)
  if (o.headbandRed) {
    const wave = Math.sin(o.time * 6) * 4;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.fillStyle = '#dc2626';
    // Fluttering tails behind left side of head
    ctx.beginPath();
    ctx.moveTo(-12, -48 + b);
    ctx.quadraticCurveTo(-24, -52 + b + wave, -32, -47 + b - wave * 0.6);
    ctx.lineTo(-29, -43 + b - wave * 0.5);
    ctx.quadraticCurveTo(-21, -47 + b + wave * 0.8, -11, -44 + b);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Main forehead band
    ctx.beginPath();
    ctx.roundRect(-13.8, -49.5 + b, 27.6, 5.2, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Eyes (facing slightly RIGHT toward Boss!)
  if (o.eyeType === 'blood') {
    // Glowing crimson zombie eyes
    ctx.fillStyle = 'rgba(239, 68, 68, 0.38)';
    ctx.beginPath();
    ctx.arc(-2.2, -39.5 + b, 4.9, 0, Math.PI * 2);
    ctx.arc(6.6, -39.5 + b, 4.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(-2.2, -39.5 + b, 3.2, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6.6, -39.5 + b, 3.0, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef2f2';
    ctx.beginPath();
    ctx.arc(-1.8, -39.7 + b, 1.25, 0, Math.PI * 2);
    ctx.arc(7.0, -39.7 + b, 1.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-2.5, -40 + b, 3.4, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6.5, -40 + b, 3.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.eyeType === 'starry' ? '#1e293b' : '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-1.6, -40 + b, 1.9, 2.0, 0, 0, Math.PI * 2);
    ctx.ellipse(7.3, -40 + b, 1.8, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    if (o.eyeType === 'starry') {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(-1.2, -40.7 + b, 0.75, 0, Math.PI * 2);
      ctx.arc(7.7, -40.7 + b, 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Brows & mouth
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = o.eyeType === 'fierce' ? 2.1 : 1.6;
  ctx.beginPath();
  if (o.eyeType === 'fierce') {
    ctx.moveTo(-6, -44.5 + b);
    ctx.lineTo(1.2, -41.8 + b);
    ctx.moveTo(3.2, -41.8 + b);
    ctx.lineTo(10.5, -44.5 + b);
  } else {
    ctx.moveTo(-6, -43.5 + b);
    ctx.lineTo(0.8, -42.5 + b);
    ctx.moveTo(3.5, -42.5 + b);
    ctx.lineTo(10, -43.5 + b);
  }
  ctx.stroke();

  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0.5, -34 + b);
  ctx.lineTo(4.4, o.eyeType === 'fierce' ? -34.8 + b : -34 + b);
  ctx.stroke();
}

function drawBackHair(ctx: CanvasRenderingContext2D, hairSway: number, breath: number, starry = false): void {
  ctx.fillStyle = '#14181f';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-12, -46 + breath);
  ctx.bezierCurveTo(-22, -32, -25 + hairSway, -14, -18 + hairSway * 1.2, -4);
  ctx.lineTo(-10 + hairSway * 0.8, -10);
  ctx.lineTo(-6, -18);
  ctx.lineTo(6, -18);
  ctx.lineTo(12, -10);
  ctx.bezierCurveTo(16, -24, 15, -36, 12, -46 + breath);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (starry) {
    ctx.fillStyle = 'rgba(224,242,254,0.8)';
    ctx.beginPath();
    ctx.arc(-16 + hairSway * 0.4, -22, 1.0, 0, Math.PI * 2);
    ctx.arc(-14 + hairSway * 0.7, -12, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ==========================================================================
 * 5 EXTENDED CHIBI MODELS (FORMS 5–9)
 * ========================================================================== */

export interface DrawExtraFangYuanOpts {
  form: ExtraFangYuanForm;
  x: number;
  floorY: number;
  jumpY: number;
  scale: number;
  time: number;
  lean: number;
  swing: number;
  flashAlpha: number;
  defeatedProg: number;
  drawCicada: (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, scale?: number) => void;
  drawButterfly: (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, scale?: number) => void;
}

export function drawExtraFangYuan(
  ctx: CanvasRenderingContext2D,
  opts: DrawExtraFangYuanOpts,
): void {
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
    defeatedProg,
    drawCicada,
    drawButterfly,
  } = opts;

  const isHover = form === 7 || form === 9;
  const hoverOffset = isHover ? -7 + Math.sin(time * 3.1) * 4 : 0;
  const breath = Math.sin(time * 3.1) * 1.1;
  const hairSway = Math.sin(time * (form === 5 || form === 8 ? 5.2 : 3.2)) * (form === 8 ? 5.0 : 3.5);
  const reach = swing * 7;

  ctx.save();
  ctx.translate(x, floorY + defeatedProg * 14 * scale);
  ctx.scale(scale, scale);

  if (defeatedProg > 0.01) {
    ctx.rotate(-defeatedProg * 0.48);
    ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
  }

  // Ground contact shadow / glowing halo ring
  ctx.fillStyle =
    form === 5
      ? 'rgba(127, 29, 29, 0.38)'
      : form === 6
        ? 'rgba(245, 158, 11, 0.32)'
        : form === 7
          ? 'rgba(168, 85, 247, 0.28)'
          : form === 8
            ? 'rgba(249, 115, 22, 0.34)'
            : 'rgba(56, 189, 248, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 1, isHover ? 20 : 19, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (form === 6 || form === 7) {
    ctx.strokeStyle = form === 6 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(103, 232, 249, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 1, 24 + Math.sin(time * 3) * 1.5, 6.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, jumpY / Math.max(0.5, scale) + hoverOffset);
  ctx.rotate(lean * 0.55);

  // ---------------- FORM 5: TIÊN CƯƠNG HUYẾT ĐẠO (BÁT TÍ MA ĐẦU) ----------------
  if (form === 5) {
    // 4 phantom crimson-black monstrous arms fanning behind back
    const armConfigs = [
      { sx: -10, sy: -30, ex: -32, ey: -48, cpx: -26, cpy: -28 },
      { sx: -10, sy: -22, ex: -36, ey: -18, cpx: -24, cpy: -14 },
      { sx: 10, sy: -30, ex: 32, ey: -46, cpx: 28, cpy: -26 },
      { sx: 10, sy: -22, ex: 36, ey: -16, cpx: 25, cpy: -12 },
    ];
    armConfigs.forEach((a, i) => {
      const sway = Math.sin(time * 4 + i * 1.3) * 3.5;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.quadraticCurveTo(a.cpx, a.cpy + sway * 0.4, a.ex, a.ey + sway);
      strokeGlow(ctx, 'rgba(239,68,68,0.45)', 9.5, 0.72, 'rgba(127,29,29,0.75)', 4.5);
      // Clawed phantom hand
      ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(a.ex, a.ey + sway, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    drawBackHair(ctx, hairSway * 1.15, breath);

    // Torn ragged dark-black robe with blood-red hem
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -30 + breath * 0.4);
    ctx.lineTo(9, -30 + breath * 0.4);
    ctx.lineTo(16, -2);
    ctx.lineTo(10, -6);
    ctx.lineTo(5, -1);
    ctx.lineTo(0, -5);
    ctx.lineTo(-6, -1);
    ctx.lineTo(-11, -6);
    ctx.lineTo(-16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Blood-red inner collar & waist sash
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -17 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-11, -17 + breath * 0.3);
    ctx.lineTo(11, -17 + breath * 0.3);
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -17 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.stroke();

    // Arm & ash-grey hand
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.4, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(19 + reach * 0.4, -23.5 + breath * 0.4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawSharedChibiHead(ctx, {
      skin: '#cbd5e1',
      breath,
      eyeType: 'blood',
      zombieCracks: true,
      time,
    });

    // 4 orbiting Blood Sea Gu spheres
    for (let i = 0; i < 4; i++) {
      const ang = time * 2.1 + (i * Math.PI) / 2;
      drawBloodSphereGu(ctx, Math.cos(ang) * 32, -30 + Math.sin(ang) * 18, i % 2 === 0 ? 4.2 : 3.2);
    }
  }

  // ---------------- FORM 6: NÔ ĐẠO PHÂN THÂN · NGÔ SOÁI (LONG NHÂN) ----------------
  else if (form === 6) {
    // Golden curling dragon tail behind robe
    const tailWave = Math.sin(time * 3.8) * 4;
    ctx.beginPath();
    ctx.moveTo(4, -10);
    ctx.bezierCurveTo(26, -6, 30, -24 + tailWave, 20, -29 + tailWave);
    strokeGlow(ctx, '#f59e0b', 8.5, 0.36, '#fbbf24', 5.4);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Tail golden tuft
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(20, -29 + tailWave);
    ctx.lineTo(27, -34 + tailWave);
    ctx.lineTo(23, -24 + tailWave);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawBackHair(ctx, hairSway * 0.9, breath);

    // Imperial gold dragon-scale robe with crimson hem & trim
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -30 + breath * 0.4);
    ctx.lineTo(9, -30 + breath * 0.4);
    ctx.lineTo(15.5, -2);
    ctx.quadraticCurveTo(0, 1, -15.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner crimson robe bottom skirt & lapel
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -17 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-6, -12, 12, 9);

    // Belt sash & scale trim
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-11, -16 + breath * 0.3);
    ctx.lineTo(11, -16 + breath * 0.3);
    ctx.moveTo(-14, -4);
    ctx.lineTo(14, -4);
    ctx.stroke();

    // Arm & pale hand
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.4, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde7d3';
    ctx.beginPath();
    ctx.arc(19 + reach * 0.4, -23.5 + breath * 0.4, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawSharedChibiHead(ctx, {
      skin: '#fde7d3',
      breath,
      eyeType: 'calm',
      topBun: true,
      dragonHorns: true,
      time,
    });

    // Floating Dragon Palace emblem at top-right
    drawDragonPalaceIcon(ctx, 26, -59 + Math.sin(time * 2.5) * 3, 0.9, time);

    // 4 orbiting golden Ant Gu worms
    for (let i = 0; i < 4; i++) {
      const ang = time * 2.4 + (i * Math.PI) / 2;
      drawAntGu(
        ctx,
        Math.cos(ang) * 28,
        -26 + Math.sin(ang * 1.3) * 14,
        time,
        0.92,
        Math.cos(ang) > 0 ? 0.35 : -2.8,
      );
    }
  }

  // ---------------- FORM 7: MỘNG ĐẠO PHÂN THÂN · MỘNG CẦU CHÂN ----------------
  else if (form === 7) {
    drawBackHair(ctx, hairSway * 0.85, breath);

    // White immortal robe with pastel lavender-cyan trim
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -30 + breath * 0.4);
    ctx.lineTo(9, -30 + breath * 0.4);
    ctx.lineTo(16, -3);
    ctx.quadraticCurveTo(0, 1, -16, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pastel lavender inner cross lapel & cyan-violet hem
    ctx.fillStyle = '#ddd6fe';
    ctx.beginPath();
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -16 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-14.5, -5);
    ctx.lineTo(14.5, -5);
    ctx.stroke();
    ctx.strokeStyle = '#a78bfa';
    ctx.beginPath();
    ctx.moveTo(-11, -17 + breath * 0.3);
    ctx.lineTo(11, -17 + breath * 0.3);
    ctx.stroke();

    // Right arm holding rainbow pastel feather fan!
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.35, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde7d3';
    ctx.beginPath();
    ctx.arc(19 + reach * 0.35, -23.5 + breath * 0.4, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iridescent Dream Feather Fan (Quạt lông mộng cảnh ngũ sắc)
    ctx.save();
    ctx.translate(21 + reach * 0.35, -26 + breath * 0.4);
    ctx.rotate(0.45 + Math.sin(time * 3.5) * 0.12);
    // Gold handle
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -10);
    ctx.stroke();
    // Layered pastel feathers
    const fCols = ['#f472b6', '#c084fc', '#67e8f9', '#a7f3d0', '#fde047'];
    fCols.forEach((fc, idx) => {
      const a = (idx - 2) * 0.28;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = fc;
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, -13, 3.2, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();

    drawSharedChibiHead(ctx, {
      skin: '#fde7d3',
      breath,
      eyeType: 'calm',
      topBun: true,
      time,
    });

    // Translucent dream bubbles & Dream Butterflies
    drawDreamBubble(ctx, -23, -48 + Math.sin(time * 2.2) * 4, 5.2);
    drawDreamBubble(ctx, -27, -22 + Math.cos(time * 2.6) * 3, 3.6);
    drawDreamBubble(ctx, 27, -50 + Math.sin(time * 2.8) * 3, 4.0);
    drawButterfly(ctx, -21 + Math.cos(time * 2.3) * 4, -36 + Math.sin(time * 3.4) * 5, time, 0.9);
    drawButterfly(ctx, 29 + Math.sin(time * 1.9) * 3, -41 + Math.cos(time * 3.1) * 4, time + 1.2, 0.8);
  }

  // ---------------- FORM 8: BIẾN HÓA ĐẠO · CHIẾN BỘ ĐỘ (CUỒNG MAN) ----------------
  else if (form === 8) {
    // Pair of blazing golden-orange eagle wings behind shoulders!
    const wFlap = Math.sin(time * 5.2) * 0.08;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(side * 6, -26 + breath * 0.3);
      ctx.rotate(side * wFlap);
      const wingPts = [
        { tx: side * 38, ty: -38, w: 6.5 },
        { tx: side * 36, ty: -24, w: 5.8 },
        { tx: side * 31, ty: -10, w: 5.2 },
        { tx: side * 24, ty: 1, w: 4.5 },
      ];
      wingPts.forEach((wp, idx) => {
        ctx.beginPath();
        ctx.moveTo(0, -6 + idx * 4);
        ctx.quadraticCurveTo(side * 16, wp.ty - 4, wp.tx, wp.ty);
        strokeGlow(
          ctx,
          '#f97316',
          wp.w * 2.1,
          0.42,
          idx < 2 ? '#fef08a' : '#fdba74',
          wp.w * 0.95,
        );
      });
      ctx.restore();
    });

    // Billowing crimson war cape behind body
    const capeWave = Math.sin(time * 5.5) * 6;
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-11, -30 + breath * 0.4);
    ctx.quadraticCurveTo(-26, -16 + capeWave * 0.4, -30 + capeWave * 0.5, -2);
    ctx.lineTo(-10, -4);
    ctx.lineTo(10, -29 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawBackHair(ctx, hairSway, breath);

    // Gold-bronze battle armor chestplate + crimson waist flaps
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-10, -30 + breath * 0.4);
    ctx.lineTo(10, -30 + breath * 0.4);
    ctx.lineTo(14, -2);
    ctx.quadraticCurveTo(0, 1, -14, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright gold chestplate & pauldrons
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.roundRect(-8.5, -29 + breath * 0.4, 17, 13, 3);
    ctx.fill();
    ctx.stroke();
    // Red skirt panel
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-5, -14);
    ctx.lineTo(5, -14);
    ctx.lineTo(6.5, -3);
    ctx.lineTo(0, -1);
    ctx.lineTo(-6.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Red scarf collar
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-9, -31.5 + breath * 0.4, 18, 4.5, 2);
    ctx.fill();
    ctx.stroke();

    // Armored fist arm
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.45, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde7d3';
    ctx.beginPath();
    ctx.arc(19 + reach * 0.45, -23.5 + breath * 0.4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawSharedChibiHead(ctx, {
      skin: '#fde7d3',
      breath,
      eyeType: 'fierce',
      headbandRed: true,
      time,
    });
  }

  // ---------------- FORM 9: CHÍ TÔN HỢP NHẤT (THIÊN · TRÍ · TRỤ ĐẠO) ----------------
  else {
    // Rotating 9-color Wisdom Gu Halo behind head!
    ctx.save();
    ctx.translate(0, -40 + breath * 0.5);
    ctx.rotate(time * 0.65);
    // Soft rainbow backing ring
    ctx.lineWidth = 4.2;
    for (let i = 0; i < 9; i++) {
      const a0 = (i * Math.PI * 2) / 9;
      const a1 = ((i + 1) * Math.PI * 2) / 9;
      ctx.strokeStyle = WISDOM_COLORS[i];
      ctx.beginPath();
      ctx.arc(0, 0, 29, a0, a1);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 24.5, 0, Math.PI * 2);
    ctx.stroke();
    // 9 glowing diamond rays around rim
    for (let i = 0; i < 9; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 9);
      ctx.fillStyle = WISDOM_COLORS[i];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -37.5);
      ctx.lineTo(3.4, -30);
      ctx.lineTo(0, -25.5);
      ctx.lineTo(-3.4, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    drawBackHair(ctx, hairSway * 0.9, breath, true);

    // Silver-white River of Time (Quang Âm Trường Hà) ribbon curving beneath feet!
    const rw = Math.sin(time * 3.4) * 3.5;
    ctx.beginPath();
    ctx.moveTo(-30, -8 + rw);
    ctx.bezierCurveTo(-18, 6, 18, 8, 30, -6 - rw);
    strokeGlow(ctx, '#38bdf8', 8.5, 0.36, '#e0f2fe', 3.0);
    // Tiny floating clock dials along the River of Time
    drawMiniClock(ctx, -22, -2 + rw * 0.5, 4.0, time);
    drawMiniClock(ctx, 21, -1 - rw * 0.5, 3.6, time + 1.4);

    // White-gold-jade immortal robe
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -30 + breath * 0.4);
    ctx.lineTo(9, -30 + breath * 0.4);
    ctx.lineTo(16, -3);
    ctx.quadraticCurveTo(0, 1, -16, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Emerald & gold robe trim, jade belt buckle & hanging tassel
    ctx.fillStyle = '#d1fae5';
    ctx.beginPath();
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -17 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-5, -30 + breath * 0.4);
    ctx.lineTo(1, -17 + breath * 0.4);
    ctx.lineTo(6, -30 + breath * 0.4);
    ctx.moveTo(-14, -4.5);
    ctx.lineTo(14, -4.5);
    ctx.stroke();

    // Emerald waist sash + jade pendant
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-11, -18 + breath * 0.3, 22, 3.5);
    ctx.beginPath();
    ctx.arc(0, -11 + breath * 0.3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outstretched arm & hand
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(6, -27 + breath * 0.4, 12 + reach * 0.35, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde7d3';
    ctx.beginPath();
    ctx.arc(19 + reach * 0.35, -23.5 + breath * 0.4, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawSharedChibiHead(ctx, {
      skin: '#fde7d3',
      breath,
      eyeType: 'starry',
      hairHighlight: true,
      time,
    });

    // Vivid glowing Spring Autumn Cicada orbiting outstretched palm
    drawCicada(ctx, 25 + Math.sin(time * 2.5) * 4, -31 + Math.sin(time * 4.8) * 3.5, time, 1.05);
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
 * 15 VELOCITY-DRIVEN VFX FOR FORMS 5–9
 * ========================================================================== */

export interface DrawExtraSkillParams {
  ctx: CanvasRenderingContext2D;
  skillId: ExtraSkillId;
  t: number;
  elapsedSim: number;
  px: number;
  bx: number;
  by: number;
  fy: number;
  s: number;
  fireImpact: (atT: number, colors: string[], count?: number) => void;
}

export function drawExtraFangYuanSkillEffect(p: DrawExtraSkillParams): void {
  const { ctx, skillId, t, elapsedSim, px, bx, by, fy, s, fireImpact } = p;
  const fade = t < 0.72 ? 1 : (1 - t) / 0.28;

  // ==================== FORM 5 ====================
  if (skillId === 'f5_blood_blade') {
    // Sweeping crimson blood-blade crescent + 3 sharp blood darts
    const travel = Math.min(1, t / 0.56);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(px + 28 * s, by);
    ctx.beginPath();
    ctx.arc(0, 0, 34 * s, -Math.PI * 0.58, Math.PI * 0.52);
    strokeGlow(ctx, '#dc2626', 13 * s, 0.45, '#fecaca', 3.4 * s);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const yOff = (i - 1) * 16 * s;
      const dx = px + 36 * s + (bx - px - 22 * s) * Math.min(1, Math.max(0, (travel - i * 0.08) / 0.75));
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(dx + 16 * s, by + yOff);
      ctx.lineTo(dx - 16 * s, by + yOff - 5 * s);
      ctx.lineTo(dx - 10 * s, by + yOff);
      ctx.lineTo(dx - 16 * s, by + yOff + 5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    fireImpact(0.45, ['#ef4444', '#fecaca', '#7f1d1d'], 14);
    return;
  }

  if (skillId === 'f5_eight_arm_barrage') {
    // 6 phantom crimson-black fists flying in barrage + shockwave rings
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 6; i++) {
      const local = Math.min(1, Math.max(0, (t - i * 0.065) / 0.42));
      if (local <= 0) continue;
      const fx = px + 26 * s + (bx - px - 18 * s) * local;
      const fyOff = by + Math.sin(i * 2.1) * 18 * s;
      // Speed trail
      ctx.beginPath();
      ctx.moveTo(fx - 28 * s, fyOff);
      ctx.lineTo(fx, fyOff);
      strokeGlow(ctx, '#dc2626', 6 * s, 0.36, '#fecaca', 1.8 * s);
      // Fist
      ctx.fillStyle = 'rgba(185, 28, 28, 0.65)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(fx - 7 * s, fyOff - 6 * s, 14 * s, 12 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
    }
    if (t > 0.25) {
      const rw = (t - 0.25) / 0.75;
      ctx.beginPath();
      ctx.ellipse(bx - 10 * s, by, (10 + rw * 18) * s, (18 + rw * 24) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#ef4444', 6 * s, 0.55 * (1 - rw), '#fecaca', 2.0 * s);
    }
    ctx.restore();
    fireImpact(0.38, ['#ef4444', '#fca5a5', '#7f1d1d'], 18);
    return;
  }

  if (skillId === 'f5_blood_sea_tsunami') {
    // Surging dark-red blood tsunami curling across arena floor + red lightning bolts!
    const travel = Math.min(1, t / 0.58);
    const headX = px + 20 * s + (bx - px + 44 * s) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let layer = 0; layer < 2; layer++) {
      const h = (58 - layer * 16) * s;
      ctx.fillStyle = layer === 0 ? 'rgba(127, 29, 29, 0.85)' : 'rgba(239, 68, 68, 0.72)';
      ctx.beginPath();
      ctx.moveTo(px - 18 * s, fy);
      ctx.lineTo(headX - 30 * s, fy - h);
      ctx.quadraticCurveTo(headX + 20 * s, fy - h * 1.25, headX + 12 * s, fy);
      ctx.closePath();
      ctx.fill();
    }
    // Red jagged lightning crackles
    ctx.beginPath();
    ctx.moveTo(headX - 18 * s, fy - 76 * s);
    ctx.lineTo(headX - 4 * s, fy - 48 * s);
    ctx.lineTo(headX - 14 * s, fy - 28 * s);
    ctx.lineTo(headX, fy - 6 * s);
    strokeGlow(ctx, '#ef4444', 7 * s, 0.55, '#fef2f2', 2.2 * s);
    ctx.restore();
    fireImpact(0.42, ['#dc2626', '#ef4444', '#fef2f2'], 22);
    return;
  }

  // ==================== FORM 6 ====================
  if (skillId === 'f6_ant_swarm') {
    // Flowing golden wave carrying a winged swarm of Ant Gu charging Boss
    const travel = Math.min(1, t / 0.65);
    const endX = px + 18 * s + (bx - px + 24 * s) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(px + 12 * s, by);
    for (let k = 1; k <= 8; k++) {
      const f = k / 8;
      const sx = px + 12 * s + (endX - px - 12 * s) * f;
      ctx.lineTo(sx, by + Math.sin(f * 6.5 - elapsedSim * 10) * 14 * s);
    }
    strokeGlow(ctx, '#f59e0b', 18 * s, 0.25, '#fef08a', 4 * s);
    for (let i = 0; i < 11; i++) {
      const f = Math.max(0, Math.min(1, travel - i * 0.065));
      if (f <= 0) continue;
      const ax = px + 12 * s + (bx - px) * f;
      const ay = by + Math.sin(f * 6.5 - elapsedSim * 10) * 14 * s + ((i % 3) - 1) * 9 * s;
      drawAntGu(ctx, ax, ay, elapsedSim + i * 0.2, 0.95 * s, 0);
    }
    ctx.restore();
    fireImpact(0.48, ['#f59e0b', '#fef08a', '#ea580c'], 16);
    return;
  }

  if (skillId === 'f6_dream_smoke') {
    // Pastel swirling orange-pink-purple mist billowing around Boss
    const travel = Math.min(1, t / 0.56);
    const sx = px + 20 * s + (bx - px) * travel;
    const cols = ['#fb923c', '#f472b6', '#c084fc', '#fde68a'];
    ctx.save();
    ctx.globalAlpha = fade * 0.78;
    for (let i = 0; i < 7; i++) {
      const f = i / 6;
      const cx = px + 22 * s + (sx - px - 22 * s) * f;
      const cy = by + Math.sin(f * 6 + elapsedSim * 6) * 12 * s;
      const r = (12 + f * 16 + (t > 0.5 ? (t - 0.5) * 28 : 0)) * s;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    fireImpact(0.5, ['#fb923c', '#f472b6', '#c084fc'], 16);
    return;
  }

  if (skillId === 'f6_dragon_palace') {
    // Massive glowing golden Dragon Palace slamming down from sky onto Boss!
    const slam = Math.min(1, t / 0.32);
    const dropY = -50 * s + (fy - 30 * s + 50 * s) * (1 - Math.pow(1 - slam, 3));
    ctx.save();
    ctx.globalAlpha = fade;
    // Vertical golden descending shaft
    const beamG = ctx.createLinearGradient(bx - 42 * s, 0, bx + 42 * s, 0);
    beamG.addColorStop(0, 'rgba(245,158,11,0)');
    beamG.addColorStop(0.5, 'rgba(254,240,138,0.45)');
    beamG.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = beamG;
    ctx.fillRect(bx - 42 * s, 0, 84 * s, fy);

    drawDragonPalaceIcon(ctx, bx, dropY, 2.7 * s, elapsedSim);

    if (slam >= 0.85) {
      const sw = (t - 0.27) / 0.73;
      ctx.beginPath();
      ctx.ellipse(bx, fy - 4, (24 + sw * 78) * s, (8 + sw * 18) * s, 0, 0, Math.PI * 2);
      strokeGlow(ctx, '#f59e0b', 9 * s, 0.55 * (1 - sw), '#fef08a', 2.8 * s);
    }
    ctx.restore();
    fireImpact(0.3, ['#fbbf24', '#fef08a', '#f97316'], 22);
    return;
  }

  // ==================== FORM 7 ====================
  if (skillId === 'f7_dream_within_dream') {
    // 4 concentric tilted purple-cyan ellipse rings trapping Boss + floating bubbles
    ctx.save();
    ctx.globalAlpha = fade;
    const ringCols = ['#a855f7', '#38bdf8', '#f472b6', '#c084fc'];
    for (let i = 0; i < 4; i++) {
      const rx = (24 + i * 16 + Math.sin(elapsedSim * 4 + i) * 3) * s;
      const ry = (8 + i * 5) * s;
      ctx.beginPath();
      ctx.ellipse(bx, fy - 4 * s, rx, ry, 0, 0, Math.PI * 2);
      strokeGlow(ctx, ringCols[i], 5 * s, 0.5, '#f5d0fe', 1.8 * s);
    }
    for (let b = 0; b < 5; b++) {
      const ang = elapsedSim * 2.2 + (b * Math.PI * 2) / 5;
      drawDreamBubble(
        ctx,
        bx + Math.cos(ang) * 34 * s,
        by - 8 * s + Math.sin(ang * 1.4) * 18 * s,
        (6 + (b % 2) * 3) * s,
      );
    }
    ctx.restore();
    fireImpact(0.38, ['#c084fc', '#67e8f9', '#f472b6'], 16);
    return;
  }

  if (skillId === 'f7_pure_dream_orbs') {
    // 3 iridescent pastel dream orbs exploding into starry bursts
    const fly = Math.min(1, t / 0.52);
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const ox = px + 26 * s + (bx - px - 12 * s) * fly + (i - 1) * 26 * s * (fly * 0.7);
      const oy = by + (i === 1 ? -10 : 10) * s;
      const rad = (i === 1 ? 18 : 13) * s * (fly > 0.9 ? 1.35 : 1);
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, rad);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.35, '#fde047');
      og.addColorStop(0.62, '#67e8f9');
      og.addColorStop(0.84, '#c084fc');
      og.addColorStop(1, 'rgba(244,114,182,0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
      if (fly >= 0.85) {
        drawStarSpark(ctx, ox, oy, rad * 1.15, '#fdf4ff');
      }
    }
    ctx.restore();
    fireImpact(0.46, ['#f472b6', '#67e8f9', '#fde047'], 20);
    return;
  }

  if (skillId === 'f7_dream_rift_crystals') {
    // Jagged purple-gold spatial rift above Boss raining pastel crystal shards!
    const riftY = Math.max(24, by - 76 * s);
    ctx.save();
    ctx.globalAlpha = fade;
    // Spatial rift line
    ctx.beginPath();
    ctx.moveTo(bx - 56 * s, riftY + 4 * s);
    ctx.lineTo(bx - 18 * s, riftY - 6 * s);
    ctx.lineTo(bx + 12 * s, riftY + 6 * s);
    ctx.lineTo(bx + 56 * s, riftY - 3 * s);
    strokeGlow(ctx, '#a855f7', 12 * s, 0.55, '#fef08a', 3.4 * s);

    // 10 falling faceted crystal shards
    const cCols = ['#67e8f9', '#c084fc', '#f472b6', '#fde047'];
    for (let i = 0; i < 10; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.04) / 0.48));
      if (f <= 0) continue;
      const cx = bx + (i - 4.5) * 11 * s;
      const cy = riftY + (fy - riftY) * f;
      ctx.fillStyle = cCols[i % cCols.length];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8 * s);
      ctx.lineTo(cx + 4 * s, cy);
      ctx.lineTo(cx, cy + 10 * s);
      ctx.lineTo(cx - 4 * s, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    fireImpact(0.32, ['#c084fc', '#67e8f9', '#fef08a'], 22);
    return;
  }

  // ==================== FORM 8 ====================
  if (skillId === 'f8_eagle_claw') {
    // 3 blazing golden-orange eagle claw slashes tearing across Boss
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const yOff = (i - 1) * 16 * s;
      const p = Math.min(1, Math.max(0, (t - i * 0.08) / 0.34));
      if (p <= 0) continue;
      ctx.beginPath();
      ctx.moveTo(bx - 42 * s, by + yOff - 16 * s);
      ctx.quadraticCurveTo(bx, by + yOff + 2 * s, bx - 42 * s + 86 * s * p, by + yOff + 18 * s * p);
      strokeGlow(ctx, '#f97316', 10 * s, 0.5, '#fef08a', 3.0 * s);
    }
    ctx.restore();
    fireImpact(0.28, ['#f97316', '#fef08a', '#dc2626'], 16);
    return;
  }

  if (skillId === 'f8_fire_cape_vortex') {
    // Swirling golden-red flame vortex sweeping across Boss
    const travel = Math.min(1, t / 0.58);
    const vx = px + 26 * s + (bx - px) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const r = (22 + i * 11) * s;
      const a0 = elapsedSim * (8 + i * 2) + i * 1.4;
      ctx.beginPath();
      ctx.arc(vx, by, r, a0, a0 + Math.PI * 1.25);
      strokeGlow(ctx, i % 2 === 0 ? '#dc2626' : '#f97316', 9 * s, 0.48, '#fef08a', 2.8 * s);
    }
    ctx.restore();
    fireImpact(0.42, ['#f97316', '#ef4444', '#fef08a'], 20);
    return;
  }

  if (skillId === 'f8_sword_flood_dragon') {
    // Giant undulating golden-white Sword Flood Dragon (Kiếm Giao) piercing Boss!
    const travel = Math.min(1, t / 0.55);
    const headX = px + 18 * s + (bx - px + 46 * s) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(px - 10 * s, by + 6 * s);
    const steps = 10;
    let hx = headX;
    let hy = by;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps;
      const sx = px - 10 * s + (headX - (px - 10 * s)) * f;
      const sy = by + Math.sin(f * 7.5 - elapsedSim * 14) * 16 * s;
      ctx.lineTo(sx, sy);
      if (k === steps) {
        hx = sx;
        hy = sy;
      }
    }
    strokeGlow(ctx, '#f97316', 24 * s, 0.45, '#fef9c3', 10 * s);
    // Dragon Head silhouette at front
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(hx - 12 * s, hy - 12 * s);
    ctx.lineTo(hx + 22 * s, hy - 2 * s);
    ctx.lineTo(hx + 12 * s, hy + 10 * s);
    ctx.lineTo(hx - 14 * s, hy + 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Fierce dragon eye
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(hx + 4 * s, hy - 3 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    fireImpact(0.38, ['#fef08a', '#f97316', '#ffffff'], 24);
    return;
  }

  // ==================== FORM 9 ====================
  if (skillId === 'f9_wisdom_meteors') {
    // 8 diagonal purple-gold shooting thought-stars slamming down onto Boss
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 8; i++) {
      const f = Math.min(1, Math.max(0, (t - i * 0.055) / 0.42));
      if (f <= 0) continue;
      const tx = bx + (i - 3.5) * 14 * s;
      const sx = tx - 70 * s;
      const sy = -20 * s;
      const cx = sx + (tx - sx) * f;
      const cy = sy + (fy - 8 * s - sy) * f;
      // Glowing trail
      ctx.beginPath();
      ctx.moveTo(cx - 28 * s, cy - 36 * s);
      ctx.lineTo(cx, cy);
      strokeGlow(ctx, i % 2 === 0 ? '#a855f7' : '#f59e0b', 7 * s, 0.5, '#fef08a', 2.2 * s);
      drawStarSpark(ctx, cx, cy, 8.5 * s, '#fef9c3');
    }
    ctx.restore();
    fireImpact(0.36, ['#c084fc', '#fef08a', '#38bdf8'], 22);
    return;
  }

  if (skillId === 'f9_time_river_freeze') {
    // Silver-cyan River of Time coils to Boss, freezes into crystal ice-time cluster!
    const travel = Math.min(1, t / 0.44);
    const headX = px + 22 * s + (bx - px) * travel;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(px + 18 * s, by);
    for (let k = 1; k <= 8; k++) {
      const f = k / 8;
      ctx.lineTo(
        px + 18 * s + (headX - (px + 18 * s)) * f,
        by + Math.sin(f * 6.5 - elapsedSim * 12) * 14 * s,
      );
    }
    strokeGlow(ctx, '#38bdf8', 16 * s, 0.42, '#e0f2fe', 5 * s);
    // Ice-time crystal prism cluster erupting around Boss
    if (travel >= 0.72) {
      const kScale = Math.min(1, (t - 0.3) / 0.25);
      for (let c = 0; c < 5; c++) {
        ctx.save();
        ctx.translate(bx + (c - 2) * 12 * s, fy - 4 * s);
        ctx.rotate((c - 2) * 0.24);
        ctx.fillStyle = c % 2 === 0 ? 'rgba(186,230,253,0.78)' : 'rgba(56,189,248,0.68)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        const ch = (30 + (c % 2) * 18) * s * kScale;
        ctx.beginPath();
        ctx.moveTo(0, -ch);
        ctx.lineTo(8 * s, -ch * 0.25);
        ctx.lineTo(5 * s, 0);
        ctx.lineTo(-5 * s, 0);
        ctx.lineTo(-8 * s, -ch * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    fireImpact(0.42, ['#e0f2fe', '#38bdf8', '#c084fc'], 22);
    return;
  }

  // f9_supreme_rainbow_beam — Colossal 9-color Wisdom Halo + horizontal rainbow beam + shockwave rings!
  const beamFade = t < 0.72 ? Math.min(1, t / 0.1) : (1 - t) / 0.28;
  const beamY = by - 4 * s;
  const startX = px + 24 * s;
  const beamLen = (bx - startX) + 120 * s;
  const beamH = (44 + Math.sin(elapsedSim * 46) * 6) * s * beamFade;

  ctx.save();
  ctx.globalAlpha = beamFade;
  // Flared rainbow aura behind Phương Nguyên
  ctx.save();
  ctx.translate(px, by - 4 * s);
  ctx.rotate(elapsedSim * 2.8);
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = WISDOM_COLORS[i];
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 50 * s, (i * Math.PI * 2) / 9, ((i + 1) * Math.PI * 2) / 9);
    ctx.stroke();
  }
  ctx.restore();

  // Horizontal rainbow laser gradient beam
  const bg = ctx.createLinearGradient(0, beamY - beamH, 0, beamY + beamH);
  bg.addColorStop(0, 'rgba(244, 63, 94, 0)');
  bg.addColorStop(0.18, '#c084fc');
  bg.addColorStop(0.34, '#38bdf8');
  bg.addColorStop(0.5, '#ffffff');
  bg.addColorStop(0.66, '#fef08a');
  bg.addColorStop(0.82, '#fb923c');
  bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(startX, beamY - beamH, beamLen, beamH * 2);

  // Expanding elliptical shockwave rings along beam
  for (let r = 0; r < 4; r++) {
    const rx = startX + 34 * s + ((r * 62 + elapsedSim * 220) % Math.max(80, beamLen));
    ctx.beginPath();
    ctx.ellipse(rx, beamY, 10 * s, beamH * 1.15, 0, 0, Math.PI * 2);
    strokeGlow(ctx, WISDOM_COLORS[(r * 2) % 9], 5 * s, 0.72, '#ffffff', 1.8 * s);
  }
  ctx.restore();
  fireImpact(0.16, ['#fef08a', '#38bdf8', '#c084fc', '#fb923c', '#f43f5e'], 28);
}
