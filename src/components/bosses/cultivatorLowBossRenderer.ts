/**
 * Dedicated HTML5 Canvas 2D Renderer & 9-Skill VFX Engine for Pack 1 Bosses:
 * 1. outer_disciple  — Ngoại Môn Đệ Tử (Luyện Khí)
 * 2. steward         — Chấp Sự Đường (Trúc Cơ)
 * 3. core_disciple   — Nội Môn Chân Truyền (Kim Đan)
 *
 * Pure Canvas 2D (vectors, gradients, Bezier paths, particles) at 60fps.
 * All models face LEFT (-x) directly toward the player.
 */

export type CultivatorLowBossId = 'outer_disciple' | 'steward' | 'core_disciple';

export function isCultivatorLowBoss(bossId: string): bossId is CultivatorLowBossId {
  return (
    bossId === 'outer_disciple' ||
    bossId === 'steward' ||
    bossId === 'core_disciple'
  );
}

export interface CultivatorLowSkillMeta {
  index: 0 | 1 | 2;
  name: string;
  callout: string;
  color: string;
  glow: string;
}

export const CULTIVATOR_LOW_SKILLS: Record<
  CultivatorLowBossId,
  readonly [CultivatorLowSkillMeta, CultivatorLowSkillMeta, CultivatorLowSkillMeta]
> = {
  outer_disciple: [
    {
      index: 0,
      name: 'Thanh Phong Kiếm Khí',
      callout: 'THANH PHONG KIẾM KHÍ!',
      color: '#5eead4',
      glow: '#0f766e',
    },
    {
      index: 1,
      name: 'Lạc Diệp Liên Trảm',
      callout: 'LẠC DIỆP LIÊN TRẢM!',
      color: '#6ee7b7',
      glow: '#047857',
    },
    {
      index: 2,
      name: 'Tụ Khí Phá Địch',
      callout: 'TỤ KHÍ PHÁ ĐỊCH!',
      color: '#a5f3fc',
      glow: '#0891b2',
    },
  ],
  steward: [
    {
      index: 0,
      name: 'Hỏa Phù Phi Đạn',
      callout: 'HỎA PHÙ PHI ĐẠN!',
      color: '#fde047',
      glow: '#ea580c',
    },
    {
      index: 1,
      name: 'Bát Quái Trấn Áp',
      callout: 'BÁT QUÁI TRẤN ÁP!',
      color: '#7dd3fc',
      glow: '#ca8a04',
    },
    {
      index: 2,
      name: 'Ngũ Lôi Phù Chú',
      callout: 'NGŨ LÔI PHÙ CHÚ!',
      color: '#fef08a',
      glow: '#d97706',
    },
  ],
  core_disciple: [
    {
      index: 0,
      name: 'Ngự Kiếm Phi Hành',
      callout: 'NGỰ KIẾM PHI HÀNH!',
      color: '#fef08a',
      glow: '#ca8a04',
    },
    {
      index: 1,
      name: 'Kim Đan Linh Thuẫn',
      callout: 'KIM ĐAN LINH THUẪN!',
      color: '#fde68a',
      glow: '#b45309',
    },
    {
      index: 2,
      name: 'Vạn Kiếm Quy Tông',
      callout: 'VẠN KIẾM QUY TÔNG!',
      color: '#fef9c3',
      glow: '#d97706',
    },
  ],
};

/**
 * Picks skill 0 / 1 / 2 by HP milestone (>65%, 30-65%, <30%), cycling through all 3
 * across consecutive turns while at high HP so players can experience every skill.
 */
export function resolveCultivatorLowSkillIndex(
  botHp: number,
  maxBotHp: number,
  attackTurn: number,
): 0 | 1 | 2 {
  const ratio = maxBotHp > 0 ? botHp / maxBotHp : 1;
  if (ratio < 0.3) return 2;
  if (ratio <= 0.65) return attackTurn % 2 === 0 ? 1 : 2;
  return (attackTurn % 3) as 0 | 1 | 2;
}

// =========================================================================
// VFX STATE & POOLS (ISOLATED FROM GOKU & OTHER 8 BOSSES)
// =========================================================================

interface CrescentBladeFx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface LeafSpinFx {
  centerX: number;
  centerY: number;
  radius: number;
  life: number;
  maxLife: number;
  scale: number;
  leaves: Array<{ angle: number; dist: number; size: number; speed: number; tilt: number }>;
}

interface WindBeamFx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface FireTalismanFx {
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  life: number;
  maxLife: number;
  scale: number;
  talismans: Array<{ delay: number; yJitter: number; rot: number }>;
}

interface BaguaArrayFx {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface ThunderPillarFx {
  x: number;
  floorY: number;
  life: number;
  maxLife: number;
  scale: number;
  rocks: Array<{ vx: number; vy: number; size: number; rot: number }>;
}

interface GoldenSwordsLaunchFx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  maxLife: number;
  scale: number;
  offsets: number[];
}

interface GoldenCoreShieldFx {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface SwordRainFx {
  centerX: number;
  topY: number;
  floorY: number;
  spreadW: number;
  life: number;
  maxLife: number;
  scale: number;
  drops: Array<{ sx: number; dx: number; delay: number; len: number }>;
}

interface BossSkillCalloutFx {
  title: string;
  x: number;
  y: number;
  color: string;
  glow: string;
  life: number;
  maxLife: number;
}

export interface CultivatorLowBossVfxState {
  activeSkillIndex: 0 | 1 | 2;
  activePoseTimer: number;
  activeBossId: CultivatorLowBossId | null;
  crescents: CrescentBladeFx[];
  leafSpins: LeafSpinFx[];
  windBeams: WindBeamFx[];
  fireTalismans: FireTalismanFx[];
  baguaArrays: BaguaArrayFx[];
  thunderPillars: ThunderPillarFx[];
  swordLaunches: GoldenSwordsLaunchFx[];
  coreShields: GoldenCoreShieldFx[];
  swordRains: SwordRainFx[];
  callout: BossSkillCalloutFx | null;
}

export function createCultivatorLowBossVfxState(): CultivatorLowBossVfxState {
  return {
    activeSkillIndex: 0,
    activePoseTimer: 0,
    activeBossId: null,
    crescents: [],
    leafSpins: [],
    windBeams: [],
    fireTalismans: [],
    baguaArrays: [],
    thunderPillars: [],
    swordLaunches: [],
    coreShields: [],
    swordRains: [],
    callout: null,
  };
}

export function resetCultivatorLowBossVfxState(state: CultivatorLowBossVfxState): void {
  state.activeSkillIndex = 0;
  state.activePoseTimer = 0;
  state.activeBossId = null;
  state.crescents = [];
  state.leafSpins = [];
  state.windBeams = [];
  state.fireTalismans = [];
  state.baguaArrays = [];
  state.thunderPillars = [];
  state.swordLaunches = [];
  state.coreShields = [];
  state.swordRains = [];
  state.callout = null;
}

export interface TriggerCultivatorLowBossAttackOpts {
  bossId: CultivatorLowBossId;
  skillIndex: 0 | 1 | 2;
  botBaseX: number;
  playerBaseX: number;
  floorY: number;
  midY: number;
  charScale: number;
  canvasWidth: number;
}

export interface TriggerCultivatorLowBossAttackResult {
  skillMeta: CultivatorLowSkillMeta;
  isRanged: boolean;
  shakeTime: number;
  shakeMag: number;
  sparkColors: readonly string[];
}

export function triggerCultivatorLowBossAttack(
  state: CultivatorLowBossVfxState,
  opts: TriggerCultivatorLowBossAttackOpts,
): TriggerCultivatorLowBossAttackResult {
  const {
    bossId,
    skillIndex,
    botBaseX,
    playerBaseX,
    floorY,
    midY,
    charScale,
    canvasWidth,
  } = opts;

  const meta = CULTIVATOR_LOW_SKILLS[bossId][skillIndex];
  state.activeBossId = bossId;
  state.activeSkillIndex = skillIndex;
  state.activePoseTimer = 0.62;

  // Compact Boss skill callout badge floating cleanly above the Boss (~1s)
  state.callout = {
    title: meta.callout,
    x: Math.max(96, Math.min(canvasWidth - 96, botBaseX - 10 * charScale)),
    y: Math.max(46, floorY - 94 * charScale),
    color: meta.color,
    glow: meta.glow,
    life: 1.05,
    maxLife: 1.05,
  };

  // --- OUTER DISCIPLE ---
  if (bossId === 'outer_disciple') {
    if (skillIndex === 0) {
      // Skill 1: Thanh Phong Kiếm Khí — Crescent cyan-jade wind slash
      state.crescents.push({
        x0: botBaseX - 28 * charScale,
        y0: midY - 6 * charScale,
        x1: playerBaseX + 6 * charScale,
        y1: midY,
        life: 0.44,
        maxLife: 0.44,
        scale: charScale,
      });
      return {
        skillMeta: meta,
        isRanged: false,
        shakeTime: 0.24,
        shakeMag: 5.0,
        sparkColors: ['#5eead4', '#99f6e4', '#ecfdf5', '#ffffff'],
      };
    }
    if (skillIndex === 1) {
      // Skill 2: Lạc Diệp Liên Trảm — 3-beat swirling wind rings + bamboo leaves
      const leaves = Array.from({ length: 14 }, (_, i) => ({
        angle: (Math.PI * 2 * i) / 14 + Math.random() * 0.3,
        dist: 24 + (i % 4) * 14,
        size: 5 + (i % 3) * 2.2,
        speed: 3.6 + (i % 3) * 1.1,
        tilt: Math.random() * Math.PI,
      }));
      state.leafSpins.push({
        centerX: (botBaseX + playerBaseX) * 0.46,
        centerY: midY - 2 * charScale,
        radius: 46 * charScale,
        life: 0.56,
        maxLife: 0.56,
        scale: charScale,
        leaves,
      });
      return {
        skillMeta: meta,
        isRanged: false,
        shakeTime: 0.28,
        shakeMag: 5.8,
        sparkColors: ['#34d399', '#6ee7b7', '#fde047', '#ffffff'],
      };
    }
    // Skill 3: Tụ Khí Phá Địch — Straight cyan sword beam + 3 shockwave rings
    state.windBeams.push({
      x0: botBaseX - 30 * charScale,
      y0: midY - 4 * charScale,
      x1: Math.max(8, playerBaseX - 32 * charScale),
      y1: midY,
      life: 0.52,
      maxLife: 0.52,
      scale: charScale,
    });
    return {
      skillMeta: meta,
      isRanged: true,
      shakeTime: 0.32,
      shakeMag: 6.8,
      sparkColors: ['#67e8f9', '#22d3ee', '#ecfeff', '#ffffff'],
    };
  }

  // --- STEWARD ---
  if (bossId === 'steward') {
    if (skillIndex === 0) {
      // Skill 1: Hỏa Phù Phi Đạn — 5 burning yellow talismans in fire arc
      state.fireTalismans.push({
        p0x: botBaseX - 24 * charScale,
        p0y: midY - 8 * charScale,
        p1x: (botBaseX + playerBaseX) * 0.52,
        p1y: midY - 56 * charScale,
        p2x: playerBaseX + 6 * charScale,
        p2y: midY,
        life: 0.56,
        maxLife: 0.56,
        scale: charScale,
        talismans: [
          { delay: 0, yJitter: -8, rot: -0.35 },
          { delay: 0.055, yJitter: 6, rot: 0.25 },
          { delay: 0.11, yJitter: -14, rot: -0.15 },
          { delay: 0.165, yJitter: 10, rot: 0.4 },
          { delay: 0.22, yJitter: -2, rot: -0.22 },
        ],
      });
      return {
        skillMeta: meta,
        isRanged: true,
        shakeTime: 0.26,
        shakeMag: 5.5,
        sparkColors: ['#fde047', '#f97316', '#ef4444', '#ffffff'],
      };
    }
    if (skillIndex === 1) {
      // Skill 2: Bát Quái Trấn Áp — Rotating golden-cyan Bagua + Taijitu array
      state.baguaArrays.push({
        x: playerBaseX + 18 * charScale,
        y: floorY - 6 * charScale,
        radius: 62 * charScale,
        life: 0.72,
        maxLife: 0.72,
        scale: charScale,
      });
      return {
        skillMeta: meta,
        isRanged: true,
        shakeTime: 0.3,
        shakeMag: 6.2,
        sparkColors: ['#fde047', '#38bdf8', '#fef9c3', '#ffffff'],
      };
    }
    // Skill 3: Ngũ Lôi Phù Chú — Giant talisman + massive golden lightning pillar
    const rocks = Array.from({ length: 10 }, (_, i) => ({
      vx: (Math.random() - 0.5) * 180,
      vy: -(110 + Math.random() * 145),
      size: 4 + (i % 3) * 2.5,
      rot: Math.random() * Math.PI,
    }));
    state.thunderPillars.push({
      x: playerBaseX + 6 * charScale,
      floorY,
      life: 0.66,
      maxLife: 0.66,
      scale: charScale,
      rocks,
    });
    return {
      skillMeta: meta,
      isRanged: true,
      shakeTime: 0.4,
      shakeMag: 8.6,
      sparkColors: ['#fef08a', '#f59e0b', '#fbbf24', '#ffffff'],
    };
  }

  // --- CORE DISCIPLE ---
  if (skillIndex === 0) {
    // Skill 1: Ngự Kiếm Phi Hành — 5 golden flying swords launching straight
    state.swordLaunches.push({
      x0: botBaseX - 24 * charScale,
      y0: midY - 6 * charScale,
      x1: Math.max(8, playerBaseX - 24 * charScale),
      y1: midY,
      life: 0.52,
      maxLife: 0.52,
      scale: charScale,
      offsets: [-28, -14, 0, 14, 28],
    });
    return {
      skillMeta: meta,
      isRanged: true,
      shakeTime: 0.28,
      shakeMag: 6.2,
      sparkColors: ['#fef08a', '#f59e0b', '#fde68a', '#ffffff'],
    };
  }
  if (skillIndex === 1) {
    // Skill 2: Kim Đan Linh Thuẫn — Golden spherical shield + Bagua halo + shockwave
    state.coreShields.push({
      x: botBaseX,
      y: floorY - 38 * charScale,
      radius: 48 * charScale,
      life: 0.72,
      maxLife: 0.72,
      scale: charScale,
    });
    return {
      skillMeta: meta,
      isRanged: true,
      shakeTime: 0.3,
      shakeMag: 6.0,
      sparkColors: ['#fde047', '#fef9c3', '#f59e0b', '#ffffff'],
    };
  }
  // Skill 3: Vạn Kiếm Quy Tông — Golden sky vortex raining 16 golden flying swords
  const drops = Array.from({ length: 16 }, (_, i) => {
    const f = (i / 15 - 0.5) * 2;
    return {
      sx: f * 78 * charScale,
      dx: f * 124 * charScale - 24 * charScale,
      delay: (i % 6) * 0.045,
      len: 28 + (i % 3) * 6,
    };
  });
  state.swordRains.push({
    centerX: (botBaseX + playerBaseX) * 0.44,
    topY: Math.max(18, floorY - 122 * charScale),
    floorY,
    spreadW: Math.max(120, Math.abs(botBaseX - playerBaseX) * 0.85),
    life: 0.82,
    maxLife: 0.82,
    scale: charScale,
    drops,
  });
  return {
    skillMeta: meta,
    isRanged: true,
    shakeTime: 0.44,
    shakeMag: 9.0,
    sparkColors: ['#fef9c3', '#fde047', '#f59e0b', '#ffffff'],
  };
}

// =========================================================================
// REUSABLE VECTOR DRAWING HELPERS
// =========================================================================

function drawGoldenFlyingSword(
  ctx: CanvasRenderingContext2D,
  len: number,
  w: number,
  glowColor = '#f59e0b',
): void {
  ctx.save();
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10;

  // Tapered golden blade pointing RIGHT (+x)
  const bGrad = ctx.createLinearGradient(-len * 0.4, 0, len * 0.65, 0);
  bGrad.addColorStop(0, '#d97706');
  bGrad.addColorStop(0.55, '#fde047');
  bGrad.addColorStop(1, '#ffffff');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(len * 0.62, 0);
  ctx.lineTo(len * 0.25, -w * 0.48);
  ctx.lineTo(-len * 0.26, -w * 0.4);
  ctx.lineTo(-len * 0.26, w * 0.4);
  ctx.lineTo(len * 0.25, w * 0.48);
  ctx.closePath();
  ctx.fill();

  // Inner bright ridge
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.8, w * 0.16);
  ctx.beginPath();
  ctx.moveTo(-len * 0.22, 0);
  ctx.lineTo(len * 0.56, 0);
  ctx.stroke();

  // Ornate wing crossguard
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(-len * 0.26, -w * 1.15);
  ctx.lineTo(-len * 0.16, 0);
  ctx.lineTo(-len * 0.26, w * 1.15);
  ctx.lineTo(-len * 0.34, 0);
  ctx.closePath();
  ctx.fill();

  // Grip & pommel
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = Math.max(1.5, w * 0.4);
  ctx.beginPath();
  ctx.moveTo(-len * 0.32, 0);
  ctx.lineTo(-len * 0.56, 0);
  ctx.stroke();
  ctx.restore();
}

function drawTalismanPaper(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  glow = '#f59e0b',
): void {
  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 1.4);
  ctx.fill();
  ctx.stroke();

  // Crimson Taoist rune sigil strokes
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.34);
  ctx.lineTo(0, h * 0.34);
  ctx.moveTo(-w * 0.26, -h * 0.18);
  ctx.lineTo(w * 0.26, -h * 0.18);
  ctx.moveTo(-w * 0.22, h * 0.04);
  ctx.lineTo(w * 0.24, -h * 0.02);
  ctx.moveTo(-w * 0.2, h * 0.22);
  ctx.lineTo(w * 0.2, h * 0.22);
  ctx.stroke();
  ctx.restore();
}

function drawFourPointSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  const inner = r * 0.22;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = (Math.PI * i) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  color: string,
  width: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 12;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  const segs = 5;
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jx = Math.sin(seed * 17.3 + i * 9.1) * 11;
    const jy = Math.cos(seed * 11.7 + i * 6.3) * 6;
    ctx.lineTo(x0 + (x1 - x0) * t + jx, y0 + (y1 - y0) * t + jy);
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.9, width * 0.42);
  ctx.stroke();
  ctx.restore();
}

function drawTaijitu(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.save();
  // Golden outer circle
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Left bright half
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(0, -r * 0.5, r * 0.5, Math.PI * 1.5, Math.PI * 0.5, true);
  ctx.arc(0, r * 0.5, r * 0.5, Math.PI * 1.5, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();

  // Dots
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, -r * 0.5, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, r * 0.5, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// =========================================================================
// CHARACTER MODEL RENDERERS (FACING LEFT TOWARD PLAYER)
// =========================================================================

export interface DrawCultivatorLowBossOpts {
  bossId: CultivatorLowBossId;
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

export function drawCultivatorLowBoss(
  ctx: CanvasRenderingContext2D,
  opts: DrawCultivatorLowBossOpts,
): void {
  const {
    bossId,
    x,
    floorY,
    scale,
    time,
    lean,
    swing,
    flashAlpha,
    auraIntensity,
    attackProgress,
    defeatedProg,
    skillIndex,
  } = opts;

  const isCore = bossId === 'core_disciple';
  const isSteward = bossId === 'steward';
  const breathe = Math.sin(time * (isCore ? 2.8 : 3.8)) * 1.3;
  const hoverY = isCore && defeatedProg === 0 ? Math.sin(time * 2.5) * 3.0 - 4.5 : 0;

  ctx.save();
  ctx.translate(x, floorY + hoverY);
  ctx.scale(scale, scale);

  // Contact shadow
  ctx.save();
  ctx.fillStyle = isCore
    ? 'rgba(217, 119, 6, 0.28)'
    : isSteward
      ? 'rgba(30, 58, 138, 0.28)'
      : 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, -hoverY + 2, 23, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle ambient qi aura behind boss
  if (defeatedProg < 0.7) {
    const aBoost = 1 + auraIntensity * 0.45 + attackProgress * 0.28;
    const auraColor = isCore
      ? 'rgba(250, 204, 21, 0.34)'
      : isSteward
        ? 'rgba(56, 189, 248, 0.26)'
        : 'rgba(45, 212, 191, 0.24)';
    const aGrad = ctx.createRadialGradient(0, -36, 4, 0, -36, 42 * aBoost);
    aGrad.addColorStop(0, auraColor);
    aGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aGrad;
    ctx.beginPath();
    ctx.ellipse(0, -36, 30 * aBoost, 44 * aBoost, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Telegraph ring under feet when preparing attack
  if (attackProgress > 0.25 && defeatedProg === 0) {
    ctx.save();
    ctx.strokeStyle = isCore ? '#fde047' : isSteward ? '#f59e0b' : '#5eead4';
    ctx.globalAlpha = Math.min(0.85, (attackProgress - 0.2) * 1.1);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, -hoverY + 2, 26 + attackProgress * 12, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Defeat collapse or lean
  if (defeatedProg > 0) {
    ctx.translate(defeatedProg * 10, defeatedProg * 14);
    ctx.rotate(defeatedProg * 0.52);
  } else {
    ctx.rotate(lean * 0.55);
  }

  const outline = '#171717';
  const skin = '#fde6cd';
  const skinShade = '#ddb18a';

  if (bossId === 'outer_disciple') {
    // -------------------------------------------------------------------
    // 1. NGOẠI MÔN ĐỆ TỬ (LUYỆN KHÍ) — PDF Page 1
    // Light sage-green robe, bamboo conical hat, cyan-jade iron longsword
    // -------------------------------------------------------------------
    const isThrust = swing > 0.15 && skillIndex === 2;
    const isSpin = swing > 0.15 && skillIndex === 1;

    // Back fluttering cloth tail
    const flutter = Math.sin(time * 6.5) * 3.5;
    ctx.fillStyle = '#5c8b75';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(6, -24);
    ctx.quadraticCurveTo(18, -16 + flutter * 0.4, 24, -6 + flutter);
    ctx.lineTo(13, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Boots & wrapped leg cloths (xà cạp)
    const drawLeg = (hipX: number, footX: number, front: boolean) => {
      ctx.fillStyle = front ? '#c2b29b' : '#9c8c75';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(hipX - 4.5, -22);
      ctx.lineTo(footX - 4.2, -5);
      ctx.lineTo(footX + 4.2, -5);
      ctx.lineTo(hipX + 4.8, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Brown wrap bands
      ctx.strokeStyle = '#574132';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(footX - 4, -14);
      ctx.lineTo(footX + 4, -11);
      ctx.moveTo(footX - 4, -9);
      ctx.lineTo(footX + 4, -7);
      ctx.stroke();
      // Dark brown boot
      ctx.fillStyle = '#4a3525';
      ctx.beginPath();
      ctx.roundRect(footX - 5.5, -6, 10, 6.5, 2);
      ctx.fill();
      ctx.stroke();
    };
    drawLeg(5, isThrust ? 12 : 9, false);
    drawLeg(-4, isThrust ? -11 : -8, true);

    // Lower robe skirt
    ctx.fillStyle = '#79a892';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-10, -26);
    ctx.lineTo(11, -26);
    ctx.lineTo(14 + flutter * 0.3, -10);
    ctx.lineTo(-13, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Torso (sage-green outer robe + white inner shirt)
    ctx.save();
    ctx.translate(0, -26 + breathe * 0.4);
    ctx.fillStyle = '#e7ece8';
    ctx.beginPath();
    ctx.moveTo(-9, -20);
    ctx.lineTo(9, -20);
    ctx.lineTo(8, 0);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#89b8a1';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-11, -20);
    ctx.lineTo(-3, -20);
    ctx.lineTo(-1, -7);
    ctx.lineTo(4, -20);
    ctx.lineTo(11, -20);
    ctx.lineTo(9, 1);
    ctx.lineTo(-9, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brown waist sash + knot
    ctx.fillStyle = '#6b4c35';
    ctx.fillRect(-9.5, -2.5, 19, 5);
    ctx.strokeRect(-9.5, -2.5, 19, 5);

    // Head + dark messy hair
    ctx.save();
    ctx.translate(-1, -26 + breathe * 0.25);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -4, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair bangs peaking under bamboo hat
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(-8, -1);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2, -3);
    ctx.lineTo(1, -6);
    ctx.lineTo(4, -2);
    ctx.lineTo(7, -6);
    ctx.lineTo(8, 0);
    ctx.lineTo(6, -9);
    ctx.closePath();
    ctx.fill();

    // Fierce dark eye facing left
    ctx.fillStyle = '#111827';
    ctx.fillRect(-5.2, -4.5, 2.6, 1.9);
    ctx.fillRect(-0.8, -4.5, 2.4, 1.9);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, -6.4);
    ctx.lineTo(-2.2, -5.4);
    ctx.moveTo(2.4, -6.4);
    ctx.lineTo(-0.8, -5.4);
    ctx.stroke();

    // Conical Woven Bamboo Hat (Nón lá trúc)!
    const hatGrad = ctx.createLinearGradient(-19, -9, 19, -9);
    hatGrad.addColorStop(0, '#9c7847');
    hatGrad.addColorStop(0.45, '#d6b37d');
    hatGrad.addColorStop(0.7, '#c69d63');
    hatGrad.addColorStop(1, '#7c5c34');
    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = '#3f2e1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-21, -7.2);
    ctx.lineTo(0, -19.5);
    ctx.lineTo(21, -7.2);
    ctx.quadraticCurveTo(0, -3.5, -21, -7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Radial bamboo weave lines
    ctx.strokeStyle = 'rgba(63, 46, 29, 0.45)';
    ctx.lineWidth = 0.85;
    for (let r = -3; r <= 3; r++) {
      ctx.beginPath();
      ctx.moveTo(0, -19.2);
      ctx.lineTo(r * 5.8, -6.4);
      ctx.stroke();
    }
    ctx.restore(); // end head

    // Sword arm + glowing cyan-jade iron longsword
    const swordAngle = isThrust
      ? Math.PI // straight forward left!
      : isSpin
        ? Math.PI + Math.sin(time * 28) * 1.15
        : swing > 0.15
          ? Math.PI - 0.55
          : -2.45;
    const handX = isThrust ? -19 : -12;
    const handY = isThrust ? -12 : -10;

    // Front sleeve & forearm
    ctx.strokeStyle = '#89b8a1';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -17);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(handX, handY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iron Longsword with cyan-jade spiritual glow
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(swordAngle);
    ctx.shadowColor = '#2dd4bf';
    ctx.shadowBlur = 12;
    const bladeGrad = ctx.createLinearGradient(0, 0, 38, 0);
    bladeGrad.addColorStop(0, '#cbd5e1');
    bladeGrad.addColorStop(0.5, '#5eead4');
    bladeGrad.addColorStop(1, '#ecfeff');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(2, -2.4);
    ctx.lineTo(35, -1.6);
    ctx.lineTo(42, 0);
    ctx.lineTo(35, 1.6);
    ctx.lineTo(2, 2.4);
    ctx.closePath();
    ctx.fill();
    // Guard & hilt
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#334155';
    ctx.fillRect(-1, -5.2, 3.2, 10.4);
    ctx.strokeStyle = '#574132';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(-10, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end torso
  } else if (bossId === 'steward') {
    // -------------------------------------------------------------------
    // 2. CHẤP SỰ ĐƯỜNG (TRÚC CƠ) — PDF Page 2
    // Black Taoist magistrate cap, dark navy robe + white trims, glowing yellow talismans
    // -------------------------------------------------------------------
    const flutter = Math.sin(time * 5.2) * 2.8;
    const isRaising = swing > 0.15 && skillIndex === 2;

    // Dark boots
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-12, -6.5, 9.5, 7, 2);
    ctx.roundRect(3, -6.5, 9.5, 7, 2);
    ctx.fill();
    ctx.stroke();

    // Long flowing dark navy robe skirt with white border trim
    ctx.fillStyle = '#1e3a5f';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-11, -28);
    ctx.lineTo(11, -28);
    ctx.lineTo(16 + flutter * 0.4, -3);
    ctx.lineTo(-15, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp white front vertical panel trim
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2.5, -26);
    ctx.lineTo(-4.5, -4);
    ctx.stroke();

    // Torso
    ctx.save();
    ctx.translate(0, -28 + breathe * 0.35);

    ctx.fillStyle = '#1e3a5f';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-12.5, -20);
    ctx.lineTo(12.5, -20);
    ctx.lineTo(10.5, 0);
    ctx.lineTo(-10.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp white crossed Taoist V-lapels
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-5.5, -20);
    ctx.lineTo(3, -5);
    ctx.moveTo(5.5, -20);
    ctx.lineTo(-1, -11);
    ctx.stroke();

    // Black waist sash + leather satchel + jade ring pendant
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-11, -2, 22, 4.8);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(4, 2, 7.5, 7, 1.5);
    ctx.fill();
    ctx.stroke();
    // Green jade ring pendant hanging at front hip
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(-5, 7, 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Head (stern magistrate face with goatee + black Taoist cap + jade pin)
    ctx.save();
    ctx.translate(-0.5, -26 + breathe * 0.2);
    ctx.fillStyle = skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-6.5, -10, 13, 13.5, 4);
    ctx.fill();
    ctx.stroke();

    // Stern brows & eyes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-4.8, -5.2, 2.5, 1.6);
    ctx.fillRect(0.6, -5.2, 2.5, 1.6);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5.8, -7.2);
    ctx.lineTo(-1.4, -6.1);
    ctx.moveTo(4.2, -7.2);
    ctx.lineTo(0.2, -6.1);
    ctx.stroke();

    // Mustache & goatee beard
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.moveTo(-3.2, -1);
    ctx.quadraticCurveTo(-0.5, -2.5, 2.2, -1);
    ctx.lineTo(0.5, 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2, 2.2);
    ctx.lineTo(0.8, 2.2);
    ctx.lineTo(-0.6, 6.2);
    ctx.closePath();
    ctx.fill();

    // Black Taoist Magistrate Cap (Mũ quan đạo sĩ đen)
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-7.5, -16.5, 15, 7.8, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5.5, -21, 11, 5);
    ctx.strokeRect(-5.5, -21, 11, 5);
    // Jade side pin
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(7.5, -14, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore(); // end head

    // Right arm fanning 3 glowing yellow talismans (or raised high for Thunder Pillar!)
    const tArmX = isRaising ? -12 : -18;
    const tArmY = isRaising ? -32 : -14;
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -17);
    ctx.lineTo(tArmX, tArmY);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(tArmX, tArmY, 2.9, 0, Math.PI * 2);
    ctx.fill();

    // Glowing yellow talismans in hand
    if (isRaising) {
      ctx.save();
      ctx.translate(tArmX - 2, tArmY - 12);
      drawTalismanPaper(ctx, 10, 17, '#fef08a');
      ctx.restore();
    } else {
      for (let t = 0; t < 3; t++) {
        ctx.save();
        ctx.translate(tArmX - 3, tArmY - 4);
        ctx.rotate(-0.45 + t * 0.35 + Math.sin(time * 4 + t) * 0.04);
        drawTalismanPaper(ctx, 6.8, 12, '#f97316');
        ctx.restore();
      }
    }

    // Left arm in Taoist sword-seal gesture (kiếm chỉ)
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(10, -17);
    ctx.lineTo(isRaising ? 15 : 6, isRaising ? -8 : -11);
    ctx.stroke();

    ctx.restore(); // end torso
  } else {
    // -------------------------------------------------------------------
    // 3. NỘI MÔN CHÂN TRUYỀN (KIM ĐAN) — PDF Page 3
    // Topknot jade hairpin, white-gold cloud robe, glowing Golden Core, 5 flying swords
    // -------------------------------------------------------------------
    const isShield = swing > 0.15 && skillIndex === 1;
    const isRain = swing > 0.15 && skillIndex === 2;
    const isLaunch = swing > 0.15 && skillIndex === 0;
    const flutter = Math.sin(time * 4.5) * 4.2;

    // 5 Golden Flying Spirit Swords hovering behind back (hide during launch/rain VFX)
    if (!isLaunch && !isRain) {
      const fanAngles = [-2.25, -1.78, -1.52, -1.18, -0.78];
      fanAngles.forEach((ang, idx) => {
        const bob = Math.sin(time * 3.6 + idx * 1.1) * 3.5;
        const sx = Math.cos(ang) * 28 + 3;
        const sy = -42 + Math.sin(ang) * 22 + bob;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang - 0.1);
        drawGoldenFlyingSword(ctx, 26, 4.4);
        ctx.restore();
      });
    }

    // Flowing long dark hair behind shoulders
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(4, -52);
    ctx.quadraticCurveTo(18 + flutter * 0.6, -40, 14 + flutter, -22);
    ctx.lineTo(2, -26);
    ctx.closePath();
    ctx.fill();

    // Brown-gold ornate cultivation boots
    ctx.fillStyle = '#5c3d28';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-11, -7.5, 9, 7.5, 2);
    ctx.roundRect(3, -7.5, 9, 7.5, 2);
    ctx.fill();
    ctx.stroke();

    // Ornate white-and-gold robe skirt
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11, -28);
    ctx.lineTo(11, -28);
    ctx.lineTo(17 + flutter * 0.4, -5);
    ctx.lineTo(0, -3);
    ctx.lineTo(-16, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle golden cloud swirl accent on skirt hem
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.quadraticCurveTo(-4, -15, 2, -10);
    ctx.quadraticCurveTo(8, -14, 14, -10);
    ctx.stroke();

    // Torso
    ctx.save();
    ctx.translate(0, -28 + breathe * 0.35);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-12, -20);
    ctx.lineTo(12, -20);
    ctx.lineTo(10, 0);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold embroidered collar V-trim
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-5.5, -20);
    ctx.lineTo(2, -4);
    ctx.moveTo(5.5, -20);
    ctx.lineTo(-0.5, -10);
    ctx.stroke();

    // Twin jade pendants hanging from gold sash
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-10.5, -2.5, 21, 4.8);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(-5, 6.5, 3, 0, Math.PI * 2);
    ctx.arc(4, 7.5, 2.6, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing GOLDEN CORE (KIM ĐAN) vortex swirling over chest!
    const corePulse = 1 + Math.sin(time * 7) * 0.14;
    const cGrad = ctx.createRadialGradient(-1, -11, 1, -1, -11, 12 * corePulse);
    cGrad.addColorStop(0, '#ffffff');
    cGrad.addColorStop(0.4, '#fde047');
    cGrad.addColorStop(0.75, 'rgba(245, 158, 11, 0.55)');
    cGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(-1, -11, 12 * corePulse, 0, Math.PI * 2);
    ctx.fill();

    // Rotating delicate golden core ring
    ctx.save();
    ctx.translate(-1, -11);
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();

    // Noble head + topknot + teal-jade crown hairpin
    ctx.save();
    ctx.translate(-0.5, -26 + breathe * 0.2);
    ctx.fillStyle = skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-6.2, -9.8, 12.4, 13.2, 4.5);
    ctx.fill();
    ctx.stroke();

    // Graceful dark hair bangs
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-6.8, -6);
    ctx.lineTo(-6.2, -10.8);
    ctx.lineTo(6.2, -10.8);
    ctx.lineTo(6.8, -4);
    ctx.lineTo(3, -8.5);
    ctx.lineTo(-1, -7.2);
    ctx.lineTo(-4, -9);
    ctx.closePath();
    ctx.fill();

    // Topknot & teal-jade hairpin crown
    ctx.beginPath();
    ctx.arc(0.5, -13, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-3.5, -18.5, 8, 6.2, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-9, -14.5);
    ctx.lineTo(9.5, -14.5);
    ctx.stroke();

    // Calm noble eyes facing left
    ctx.fillStyle = '#111827';
    ctx.fillRect(-4.6, -5.0, 2.4, 1.5);
    ctx.fillRect(0.6, -5.0, 2.2, 1.5);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-5.4, -6.8);
    ctx.lineTo(-1.4, -6.1);
    ctx.moveTo(3.6, -6.8);
    ctx.lineTo(0.2, -6.1);
    ctx.stroke();
    ctx.restore(); // end head

    // Arms per skill pose
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    if (isRain) {
      // One hand raised high opening the golden sky vortex! (PDF p.3 bottom)
      ctx.beginPath();
      ctx.moveTo(-10, -17);
      ctx.lineTo(-4, -39);
      ctx.moveTo(10, -17);
      ctx.lineTo(15, -7);
      ctx.stroke();
    } else if (isShield) {
      // Hands pressed together calmly activating Kim Đan Linh Thuẫn! (PDF p.3 mid)
      ctx.beginPath();
      ctx.moveTo(-10, -17);
      ctx.lineTo(-2, -11);
      ctx.moveTo(10, -17);
      ctx.lineTo(2, -11);
      ctx.stroke();
    } else if (isLaunch) {
      // Forward palm thrust directing 5 flying swords! (PDF p.3 top)
      ctx.beginPath();
      ctx.moveTo(-10, -17);
      ctx.lineTo(-21, -14);
      ctx.moveTo(10, -17);
      ctx.lineTo(12, -9);
      ctx.stroke();
    } else {
      // Regal idle pose: sword-seal hand near chest core, other hand outstretched
      ctx.beginPath();
      ctx.moveTo(-10, -17);
      ctx.lineTo(-16, -9);
      ctx.moveTo(10, -17);
      ctx.lineTo(16, -12);
      ctx.stroke();
    }

    ctx.restore(); // end torso
  }

  // Hit flash white-red stun highlight
  if (flashAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.62, flashAlpha * 1.6);
    ctx.fillStyle = skinShade;
    ctx.beginPath();
    ctx.ellipse(0, -34, 18, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// =========================================================================
// 9-SKILL VFX UPDATE & RENDER PASS
// =========================================================================

export function updateAndDrawCultivatorLowBossVfx(
  ctx: CanvasRenderingContext2D,
  state: CultivatorLowBossVfxState,
  opts: { dt: number; rawDt: number; elapsedSim: number; width: number; height: number },
): void {
  const { dt, rawDt, elapsedSim, width, height } = opts;

  if (state.activePoseTimer > 0) {
    state.activePoseTimer = Math.max(0, state.activePoseTimer - dt);
  }

  // 1. Ngoại Môn Skill 1: Thanh Phong Kiếm Khí — Crescent cyan-jade wind blade
  for (let i = state.crescents.length - 1; i >= 0; i--) {
    const cr = state.crescents[i];
    cr.life -= dt;
    if (cr.life <= 0) {
      state.crescents.splice(i, 1);
      continue;
    }
    const prog = 1 - cr.life / cr.maxLife;
    const sc = cr.scale;
    const fade = prog < 0.15 ? prog / 0.15 : Math.max(0, cr.life / (cr.maxLife * 0.85));
    const cx = cr.x0 + (cr.x1 - cr.x0) * prog;
    const cy = cr.y0 + (cr.y1 - cr.y0) * prog;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = fade;
    ctx.shadowColor = '#14b8a6';
    ctx.shadowBlur = 16;

    // Sweeping crescent blade facing left
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = (12 * fade + 3) * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(18 * sc, 0, 42 * sc, Math.PI - 0.98, Math.PI + 0.98);
    ctx.stroke();

    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = (4.8 * fade + 1.2) * sc;
    ctx.beginPath();
    ctx.arc(16 * sc, 0, 43 * sc, Math.PI - 0.88, Math.PI + 0.88);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Ngoại Môn Skill 2: Lạc Diệp Liên Trảm — Wind vortex rings + bamboo leaves
  for (let i = state.leafSpins.length - 1; i >= 0; i--) {
    const ls = state.leafSpins[i];
    ls.life -= dt;
    if (ls.life <= 0) {
      state.leafSpins.splice(i, 1);
      continue;
    }
    const prog = 1 - ls.life / ls.maxLife;
    const fade = prog < 0.14 ? prog / 0.14 : Math.max(0, ls.life / (ls.maxLife * 0.86));
    const sc = ls.scale;

    ctx.save();
    ctx.translate(ls.centerX, ls.centerY);
    ctx.globalAlpha = fade;

    // 2 tilted spinning cyan wind rings
    for (let r = 0; r < 2; r++) {
      ctx.save();
      ctx.rotate(elapsedSim * (r === 0 ? 7 : -6) + r);
      ctx.strokeStyle = r === 0 ? '#5eead4' : '#a7f3d0';
      ctx.shadowColor = '#0d9488';
      ctx.shadowBlur = 14;
      ctx.lineWidth = (5.5 - r * 1.5) * fade * sc;
      ctx.beginPath();
      ctx.ellipse(0, 0, ls.radius * (1 + r * 0.18), ls.radius * 0.42, 0.25, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();
    }

    // 3 bright slash cross sparks
    drawFourPointSpark(ctx, -ls.radius * 0.65, -8 * sc, 11 * sc, '#ffffff');
    drawFourPointSpark(ctx, ls.radius * 0.35, -14 * sc, 9 * sc, '#fde047');
    drawFourPointSpark(ctx, -10 * sc, 14 * sc, 10 * sc, '#99f6e4');

    // Swirling green bamboo leaves
    for (const lf of ls.leaves) {
      const a = lf.angle + elapsedSim * lf.speed;
      const lx = Math.cos(a) * (lf.dist + prog * 18) * sc;
      const ly = Math.sin(a) * (lf.dist * 0.48) * sc;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(lf.tilt + elapsedSim * 4);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(-lf.size, 0);
      ctx.quadraticCurveTo(0, -lf.size * 0.48, lf.size, 0);
      ctx.quadraticCurveTo(0, lf.size * 0.48, -lf.size, 0);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // 3. Ngoại Môn Skill 3: Tụ Khí Phá Địch — Cyan-jade straight beam + 3 shockwave rings
  for (let i = state.windBeams.length - 1; i >= 0; i--) {
    const wb = state.windBeams[i];
    wb.life -= dt;
    if (wb.life <= 0) {
      state.windBeams.splice(i, 1);
      continue;
    }
    const prog = 1 - wb.life / wb.maxLife;
    const extend = Math.min(1, prog / 0.16);
    const fade = prog < 0.14 ? prog / 0.14 : Math.max(0, wb.life / (wb.maxLife * 0.86));
    const sc = wb.scale;
    const dx = wb.x1 - wb.x0;
    const dy = wb.y1 - wb.y0;
    const len = Math.max(1, Math.hypot(dx, dy)) * extend;
    const ang = Math.atan2(dy, dx);
    const bh = 16 * sc * fade + 4;

    ctx.save();
    ctx.translate(wb.x0, wb.y0);
    ctx.rotate(ang);
    ctx.globalAlpha = fade;
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 18;

    const grad = ctx.createLinearGradient(0, -bh, 0, bh);
    grad.addColorStop(0, 'rgba(6,182,212,0)');
    grad.addColorStop(0.25, '#14b8a6');
    grad.addColorStop(0.5, '#ecfeff');
    grad.addColorStop(0.75, '#14b8a6');
    grad.addColorStop(1, 'rgba(6,182,212,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, -bh, len, bh * 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -bh * 0.34, len, bh * 0.68);

    // 3 concentric shockwave rings along beam
    for (let r = 0; r < 3; r++) {
      const rx = ((prog * 2.2 + r * 0.33) % 1) * len;
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 2.4 * fade + 0.8;
      ctx.beginPath();
      ctx.ellipse(rx, 0, 5.5 * sc, bh * 1.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Chấp Sự Đường Skill 1: Hỏa Phù Phi Đạn — 5 burning yellow talismans in fire arc
  for (let i = state.fireTalismans.length - 1; i >= 0; i--) {
    const ft = state.fireTalismans[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      state.fireTalismans.splice(i, 1);
      continue;
    }
    const prog = 1 - ft.life / ft.maxLife;
    const sc = ft.scale;

    ctx.save();
    // Glowing sweeping fire ribbon arc behind talismans
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
    ctx.shadowColor = '#ea580c';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 8.5 * sc * Math.max(0.2, 1 - prog);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ft.p0x, ft.p0y);
    ctx.quadraticCurveTo(ft.p1x, ft.p1y, ft.p2x, ft.p2y);
    ctx.stroke();

    for (const tl of ft.talismans) {
      const localP = Math.max(0, Math.min(1, (prog - tl.delay) / 0.72));
      if (localP <= 0 || localP >= 1) continue;
      const omt = 1 - localP;
      const tx = omt * omt * ft.p0x + 2 * omt * localP * ft.p1x + localP * localP * ft.p2x;
      const ty =
        omt * omt * ft.p0y +
        2 * omt * localP * ft.p1y +
        localP * localP * ft.p2y +
        tl.yJitter * sc;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(tl.rot + Math.sin(elapsedSim * 18 + tl.delay * 10) * 0.25);
      // Orange flame aura around burning talisman
      const fGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 14 * sc);
      fGrad.addColorStop(0, '#fef08a');
      fGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.75)');
      fGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 14 * sc, 0, Math.PI * 2);
      ctx.fill();
      drawTalismanPaper(ctx, 10 * sc, 16 * sc, '#ef4444');
      ctx.restore();
    }
    ctx.restore();
  }

  // 5. Chấp Sự Đường Skill 2: Bát Quái Trấn Áp — Rotating Bagua + Taijitu array + 8 talismans
  for (let i = state.baguaArrays.length - 1; i >= 0; i--) {
    const ba = state.baguaArrays[i];
    ba.life -= dt;
    if (ba.life <= 0) {
      state.baguaArrays.splice(i, 1);
      continue;
    }
    const prog = 1 - ba.life / ba.maxLife;
    const fade = prog < 0.14 ? prog / 0.14 : Math.max(0, ba.life / (ba.maxLife * 0.86));
    const sc = ba.scale;

    ctx.save();
    ctx.translate(ba.x, ba.y);
    ctx.scale(1, 0.36);
    ctx.globalAlpha = fade * 0.94;
    ctx.rotate(elapsedSim * 1.9);

    ctx.strokeStyle = '#fde047';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, ba.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, ba.radius * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    drawTaijitu(ctx, ba.radius * 0.32);

    // 8 Trigram bars around ring
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.6;
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI * 2 * k) / 8;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-8 * sc, -ba.radius * 0.56);
      ctx.lineTo(8 * sc, -ba.radius * 0.56);
      ctx.moveTo(-8 * sc, -ba.radius * 0.65);
      ctx.lineTo(8 * sc, -ba.radius * 0.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Orbiting upright golden talismans around the Bagua ring
    for (let t = 0; t < 6; t++) {
      const a = elapsedSim * 2.4 + (Math.PI * 2 * t) / 6;
      const tx = ba.x + Math.cos(a) * ba.radius * 0.92;
      const ty = ba.y - 22 * sc + Math.sin(a) * ba.radius * 0.24;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(tx, ty);
      drawTalismanPaper(ctx, 8 * sc, 13 * sc, '#fde047');
      ctx.restore();
    }
  }

  // 6. Chấp Sự Đường Skill 3: Ngũ Lôi Phù Chú — Giant talisman + golden lightning pillar
  for (let i = state.thunderPillars.length - 1; i >= 0; i--) {
    const tp = state.thunderPillars[i];
    tp.life -= dt;
    if (tp.life <= 0) {
      state.thunderPillars.splice(i, 1);
      continue;
    }
    const prog = 1 - tp.life / tp.maxLife;
    const fade = prog < 0.12 ? prog / 0.12 : Math.max(0, tp.life / (tp.maxLife * 0.88));
    const sc = tp.scale;
    const pillarW = (42 + Math.sin(prog * Math.PI) * 26) * sc;

    ctx.save();
    ctx.globalAlpha = fade;

    // Towering golden lightning pillar crashing straight down from top of canvas
    const pGrad = ctx.createLinearGradient(tp.x - pillarW / 2, 0, tp.x + pillarW / 2, 0);
    pGrad.addColorStop(0, 'rgba(245,158,11,0)');
    pGrad.addColorStop(0.24, 'rgba(250, 204, 21, 0.72)');
    pGrad.addColorStop(0.5, '#ffffff');
    pGrad.addColorStop(0.76, 'rgba(250, 204, 21, 0.72)');
    pGrad.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = pGrad;
    ctx.fillRect(tp.x - pillarW / 2, 0, pillarW, tp.floorY + 6);

    // Jagged crackling golden lightning bolts around pillar
    const step = Math.floor(elapsedSim * 24);
    drawJaggedBolt(ctx, tp.x - 18 * sc, 0, tp.x - 28 * sc, tp.floorY, step + 3, '#fde047', 2.4 * sc);
    drawJaggedBolt(ctx, tp.x + 18 * sc, 0, tp.x + 28 * sc, tp.floorY, step + 9, '#fef08a', 2.4 * sc);

    // Ground explosion glow & flying rocks
    const gGrad = ctx.createRadialGradient(tp.x, tp.floorY, 2, tp.x, tp.floorY, 54 * sc);
    gGrad.addColorStop(0, '#ffffff');
    gGrad.addColorStop(0.4, 'rgba(253, 224, 71, 0.8)');
    gGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.arc(tp.x, tp.floorY - 4 * sc, 54 * sc, 0, Math.PI * 2);
    ctx.fill();

    for (const rk of tp.rocks) {
      const rx = tp.x + rk.vx * prog;
      const ry = tp.floorY + rk.vy * prog + 240 * prog * prog;
      ctx.fillStyle = '#57534e';
      ctx.fillRect(rx, ry, rk.size, rk.size * 0.8);
    }

    ctx.restore();
  }

  // 7. Nội Môn Skill 1: Ngự Kiếm Phi Hành — 5 golden flying swords streaking left
  for (let i = state.swordLaunches.length - 1; i >= 0; i--) {
    const sl = state.swordLaunches[i];
    sl.life -= dt;
    if (sl.life <= 0) {
      state.swordLaunches.splice(i, 1);
      continue;
    }
    const prog = 1 - sl.life / sl.maxLife;
    const fade = prog > 0.82 ? (1 - prog) / 0.18 : 1;
    const sc = sl.scale;

    ctx.save();
    ctx.globalAlpha = fade;

    // Concentric golden launch ring near Boss's palm
    ctx.strokeStyle = '#fde047';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2.6 * fade;
    ctx.beginPath();
    ctx.ellipse(sl.x0 - 12 * sc, sl.y0, 10 * sc, (16 + prog * 28) * sc, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 5 golden flying swords launching straight LEFT toward player
    sl.offsets.forEach((yOff, idx) => {
      const delay = idx * 0.04;
      const localP = Math.max(0, Math.min(1, (prog - delay) / 0.72));
      if (localP <= 0) return;
      const sx = sl.x0 + (sl.x1 - sl.x0) * localP;
      const sy = sl.y0 + yOff * sc * (1 - localP * 0.45);
      // Speed trail behind sword
      const tGrad = ctx.createLinearGradient(sx + 56 * sc, sy, sx, sy);
      tGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      tGrad.addColorStop(1, '#fef08a');
      ctx.strokeStyle = tGrad;
      ctx.lineWidth = 3.2 * sc;
      ctx.beginPath();
      ctx.moveTo(sx + 56 * sc, sy);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI); // pointing left!
      drawGoldenFlyingSword(ctx, 36 * sc, 5.8 * sc);
      ctx.restore();
    });
    ctx.restore();
  }

  // 8. Nội Môn Skill 2: Kim Đan Linh Thuẫn — Golden spherical dome + Bagua halo + ring
  for (let i = state.coreShields.length - 1; i >= 0; i--) {
    const cs = state.coreShields[i];
    cs.life -= dt;
    if (cs.life <= 0) {
      state.coreShields.splice(i, 1);
      continue;
    }
    const prog = 1 - cs.life / cs.maxLife;
    const fade = prog < 0.14 ? prog / 0.14 : Math.max(0, cs.life / (cs.maxLife * 0.86));
    const sc = cs.scale;

    ctx.save();
    ctx.translate(cs.x, cs.y);
    ctx.globalAlpha = fade;

    // Spinning golden Bagua halo behind shield
    ctx.save();
    ctx.rotate(elapsedSim * 1.4);
    ctx.strokeStyle = '#fef08a';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, cs.radius * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Golden spherical barrier dome
    const dGrad = ctx.createRadialGradient(0, 0, cs.radius * 0.2, 0, 0, cs.radius);
    dGrad.addColorStop(0, 'rgba(254, 249, 195, 0.18)');
    dGrad.addColorStop(0.7, 'rgba(250, 204, 21, 0.42)');
    dGrad.addColorStop(1, 'rgba(254, 240, 138, 0.92)');
    ctx.fillStyle = dGrad;
    ctx.beginPath();
    ctx.arc(0, 0, cs.radius, 0, Math.PI * 2);
    ctx.fill();

    // Expanding horizontal deflection shockwave ring
    const ringR = cs.radius * (0.9 + prog * 1.35);
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 3.2 * fade + 0.8;
    ctx.beginPath();
    ctx.ellipse(0, 4 * sc, ringR, ringR * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  // 9. Nội Môn Skill 3: Vạn Kiếm Quy Tông — Golden sky vortex raining 16 golden swords
  for (let i = state.swordRains.length - 1; i >= 0; i--) {
    const sr = state.swordRains[i];
    sr.life -= dt;
    if (sr.life <= 0) {
      state.swordRains.splice(i, 1);
      continue;
    }
    const prog = 1 - sr.life / sr.maxLife;
    const fade = prog < 0.14 ? prog / 0.14 : Math.max(0, sr.life / (sr.maxLife * 0.86));
    const sc = sr.scale;

    ctx.save();
    ctx.globalAlpha = fade;

    // Swirling golden sky vortex portal
    ctx.save();
    ctx.translate(sr.centerX, sr.topY);
    ctx.scale(1, 0.28);
    const vGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 96 * sc);
    vGrad.addColorStop(0, '#ffffff');
    vGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.82)');
    vGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 96 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(elapsedSim * 3.8);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 68 * sc, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();

    // Dozens of golden flying swords raining diagonally into arena floor!
    for (const dp of sr.drops) {
      const localP = Math.max(0, Math.min(1, (prog - dp.delay) / 0.56));
      if (localP <= 0) continue;
      const sx = sr.centerX + dp.sx + (dp.dx - dp.sx) * localP;
      const sy = sr.topY + (sr.floorY - sr.topY) * localP;
      const ang = Math.atan2(sr.floorY - sr.topY, dp.dx - dp.sx);

      // Golden streak
      const stGrad = ctx.createLinearGradient(
        sx - Math.cos(ang) * 32 * sc,
        sy - Math.sin(ang) * 32 * sc,
        sx,
        sy,
      );
      stGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      stGrad.addColorStop(1, '#fef9c3');
      ctx.strokeStyle = stGrad;
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.moveTo(sx - Math.cos(ang) * 32 * sc, sy - Math.sin(ang) * 32 * sc);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      drawGoldenFlyingSword(ctx, dp.len * sc, 4.6 * sc);
      ctx.restore();

      if (localP >= 0.96) {
        drawFourPointSpark(ctx, sx, sr.floorY - 2, 7.5 * sc, '#fef08a');
      }
    }
    ctx.restore();
  }

  // Boss Skill Callout Badge (~1s fade)
  if (state.callout) {
    const co = state.callout;
    co.life -= rawDt;
    if (co.life <= 0) {
      state.callout = null;
      return;
    }
    const prog = 1 - co.life / co.maxLife;
    const alpha =
      prog < 0.14
        ? prog / 0.14
        : prog > 0.72
          ? Math.max(0, (1 - prog) / 0.28)
          : 1;
    const slideY = prog < 0.14 ? (1 - prog / 0.14) * 7 : -prog * 6;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = `900 ${Math.max(10, Math.min(12.5, Math.round(width * 0.021)))}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.font = font;
    const tw = ctx.measureText(co.title).width;
    const pillW = Math.max(96, tw + 18);
    const pillH = 22;
    const cx = Math.max(pillW / 2 + 8, Math.min(width - pillW / 2 - 8, co.x));
    const cy = Math.max(pillH / 2 + 28, Math.min(height * 0.42, co.y + slideY));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeStyle = co.color;
    ctx.shadowColor = co.glow;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH, 7);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = co.color;
    ctx.fillText(co.title, cx, cy + 0.5);
    ctx.restore();
  }
}
