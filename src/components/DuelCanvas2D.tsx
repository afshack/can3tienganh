import { useEffect, useRef } from 'react';
import type { XianxiaBossId } from '../engine/xianxiaBosses';
import {
  createGokuVfxState,
  drawGokuCosmicBackdrop,
  drawGokuHudExtras,
  drawGokuOverlayEffects,
  drawSonGoku,
  getGokuForm,
  getGokuFormRank,
  GOKU_FORM_META,
  resetGokuVfxState,
  triggerGokuAttack,
  triggerGokuTransform,
  updateAndDrawGokuAfterimages,
  updateAndDrawGokuVfx,
  type DuelHeroId,
  type GokuForm,
  type GokuSkillId,
} from './gokuCanvasRenderer';
import {
  createCultivatorLowBossVfxState,
  drawCultivatorLowBoss,
  isCultivatorLowBoss,
  resetCultivatorLowBossVfxState,
  resolveCultivatorLowSkillIndex,
  triggerCultivatorLowBossAttack,
  updateAndDrawCultivatorLowBossVfx,
} from './bosses/cultivatorLowBossRenderer';
import {
  createCultivatorHighBossVfxState,
  drawCultivatorHighBoss,
  isCultivatorHighBoss,
  resetCultivatorHighBossVfxState,
  resolveCultivatorHighSkillIndex,
  triggerCultivatorHighBossAttack,
  updateAndDrawCultivatorHighBossVfx,
} from './bosses/cultivatorHighBossRenderer';
import {
  createMythicBeastBossVfxState,
  drawMythicBeastBoss,
  isMythicBeastBoss,
  resetMythicBeastBossVfxState,
  resolveMythicBeastSkillIndex,
  triggerMythicBeastBossAttack,
  updateAndDrawMythicBeastBossVfx,
} from './bosses/mythicBeastBossRenderer';
import {
  createLegendaryBossVfxState,
  drawLegendaryBoss,
  isLegendaryBoss,
  resetLegendaryBossVfxState,
  resolveLegendarySkillIndex,
  triggerLegendaryBossAttack,
  updateAndDrawLegendaryBossVfx,
} from './bosses/legendaryBossRenderer';
import { drawCachedArenaBackground } from './arenaBackgroundRenderer';
import { playDuelBossSkill } from '../engine/duelAudio';
import {
  createFangYuanVfxState,
  drawFangYuan,
  resetFangYuanVfxState,
  triggerFangYuanAttack,
  updateAndDrawFangYuanVfx,
} from './fangYuanCanvasRenderer';
import {
  VfxSpriteEngine,
  type VfxPaletteId,
} from '../engine/vfxSpriteEngine';
import type { VfxKey } from '../engine/vfxManifest';

export type { DuelHeroId, GokuForm, XianxiaBossId };

export interface DuelCanvasProps {
  heroId?: DuelHeroId;
  bossId: XianxiaBossId;
  bossName: string;
  bossRealm: string;
  playerHp: number;
  maxHp: number;
  botHp: number;
  maxBotHp: number;
  combo: number;
  questionIndex: number;
  totalQuestions: number;
  bossAttackProgress: number; // 0..1 for Boss telegraph / gathering-qi warning ring
  status: 'playing' | 'victory' | 'defeat';
  lastAction: {
    id: number;
    type: 'player_hit' | 'fast_kill' | 'combo_skill' | 'bot_hit' | 'player_miss';
    damage: number;
    comboAtHit?: number;
    responseTimeMs?: number;
  } | null;
  soundEnabled: boolean;
}

// =========================================================================
// INTERNAL PARTICLE & VFX STATE TYPES
// =========================================================================

interface QiMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  tint: number; // 0..1 selector
}

interface CelestialCloud {
  x: number;
  yFrac: number;
  w: number;
  h: number;
  speed: number;
  layer: 0 | 1; // 0 = far sky, 1 = mid peaks
  seed: number;
}

interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  glowColor: string;
  life: number;
  maxLife: number;
  scale: number;
  isCalligraphy?: boolean;
}

interface QiSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  isStreak: boolean;
}

interface InkSlashArc {
  cx: number;
  cy: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  outerInk: string;
  qiGlow: string;
  coreColor: string;
  thickness: number;
  life: number;
  maxLife: number;
  vertical?: boolean;
}

interface CrossSlashX {
  x: number;
  y: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FastKillScreenSlash {
  y: number;
  angle: number;
  life: number;
  maxLife: number;
}

interface FlyingSwordRibbon {
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  color: string;
  coreColor: string;
  delay: number;
  elapsed: number;
  duration: number;
  trail: Array<{ x: number; y: number }>;
  hitTriggered: boolean;
}

interface BossFlyingSwordProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

interface LightningBranch {
  points: Array<{ x: number; y: number }>;
  subBranches: Array<Array<{ x: number; y: number }>>;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
}

interface GrandFormationEffect {
  x: number;
  y: number;
  radius: number;
  pillarTopY: number;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface AfterimageTrail {
  x: number;
  y: number;
  lean: number;
  swing: number;
  jumpY: number;
  color: string;
  life: number;
  maxLife: number;
}

interface JadeShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  life: number;
  maxLife: number;
}

interface SeismicWaveEffect {
  startX: number;
  endX: number;
  floorY: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RockDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FoxFireOrb {
  p0x: number;
  p0y: number;
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  delay: number;
  elapsed: number;
  duration: number;
  trail: Array<{ x: number; y: number }>;
  color: string;
}

interface EnergyBeamEffect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  outerColor: string;
  midColor: string;
  coreColor: string;
  life: number;
  maxLife: number;
  isAtomic: boolean;
}

interface GiantStaffSlamEffect {
  x: number;
  floorY: number;
  topY: number;
  width: number;
  life: number;
  maxLife: number;
}

interface BossVisualPalette {
  name: string;
  realm: string;
  insignia: string;
  primary: string;
  secondary: string;
  accent: string;
  qiGlow: string;
  hpStart: string;
  hpEnd: string;
}

const BOSS_PALETTES: Record<XianxiaBossId, BossVisualPalette> = {
  outer_disciple: {
    name: 'Ngoại Môn Đệ Tử',
    realm: 'Luyện Khí',
    insignia: 'I',
    primary: '#15803d',
    secondary: '#4ade80',
    accent: '#bae6fd',
    qiGlow: '#34d399',
    hpStart: '#059669',
    hpEnd: '#34d399',
  },
  steward: {
    name: 'Chấp Sự Đường',
    realm: 'Trúc Cơ',
    insignia: 'II',
    primary: '#0369a1',
    secondary: '#38bdf8',
    accent: '#e0f2fe',
    qiGlow: '#38bdf8',
    hpStart: '#0284c7',
    hpEnd: '#7dd3fc',
  },
  core_disciple: {
    name: 'Nội Môn Chân Truyền',
    realm: 'Kim Đan',
    insignia: 'III',
    primary: '#f8fafc',
    secondary: '#f59e0b',
    accent: '#fef08a',
    qiGlow: '#fbbf24',
    hpStart: '#d97706',
    hpEnd: '#fde047',
  },
  elder: {
    name: 'Hộ Pháp Trưởng Lão',
    realm: 'Nguyên Anh',
    insignia: 'IV',
    primary: '#581c87',
    secondary: '#a855f7',
    accent: '#fde047',
    qiGlow: '#c084fc',
    hpStart: '#7c3aed',
    hpEnd: '#c084fc',
  },
  demon_lord: {
    name: 'Ma Tôn Tâm Ma',
    realm: 'Hóa Thần',
    insignia: 'V',
    primary: '#18070d',
    secondary: '#e11d48',
    accent: '#fda4af',
    qiGlow: '#f43f5e',
    hpStart: '#9f1239',
    hpEnd: '#fb7185',
  },
  heavenly_tribulation: {
    name: 'Cửu Trọng Thiên Lôi',
    realm: 'Độ Kiếp',
    insignia: 'IX',
    primary: '#3b0764',
    secondary: '#c084fc',
    accent: '#fef08a',
    qiGlow: '#d8b4fe',
    hpStart: '#7e22ce',
    hpEnd: '#e879f9',
  },
  giant_ape: {
    name: 'Thái Cổ Cự Viên',
    realm: 'Yêu Vương',
    insignia: 'VIÊN',
    primary: '#291c14',
    secondary: '#d97706',
    accent: '#fed7aa',
    qiGlow: '#f59e0b',
    hpStart: '#b45309',
    hpEnd: '#fbbf24',
  },
  nine_tailed_fox: {
    name: 'Cửu Vĩ Yêu Hồ',
    realm: 'Thiên Hồ',
    insignia: 'HỒ',
    primary: '#fff1f2',
    secondary: '#ec4899',
    accent: '#f5d0fe',
    qiGlow: '#f472b6',
    hpStart: '#be185d',
    hpEnd: '#f472b6',
  },
  azure_dragon: {
    name: 'Thanh Long Cổ Thần',
    realm: 'Thần Thú',
    insignia: 'LONG',
    primary: '#0e7490',
    secondary: '#06b6d4',
    accent: '#fde047',
    qiGlow: '#22d3ee',
    hpStart: '#0891b2',
    hpEnd: '#67e8f9',
  },
  sun_wukong: {
    name: 'Tề Thiên Đại Thánh',
    realm: 'Đấu Chiến Thắng Phật',
    insignia: 'THÁNH',
    primary: '#b91c1c',
    secondary: '#f59e0b',
    accent: '#fef08a',
    qiGlow: '#fbbf24',
    hpStart: '#d97706',
    hpEnd: '#fde047',
  },
  atomic_kaiju: {
    name: 'Cự Thú Nguyên Tử (Godzilla)',
    realm: 'Hủy Diệt Cự Thú',
    insignia: 'KAIJU',
    primary: '#0f172a',
    secondary: '#3b82f6',
    accent: '#e0f2fe',
    qiGlow: '#38bdf8',
    hpStart: '#1d4ed8',
    hpEnd: '#38bdf8',
  },
};

// Audio SFX are handled synchronously by the singleton Web Audio engine in src/engine/duelAudio.ts.

// =========================================================================
// GEOMETRY & PROCEDURAL HELPER FUNCTIONS
// =========================================================================

function computeArenaLayout(w: number, h: number) {
  const centerX = w / 2;
  const horizonY = h * 0.64;
  const floorY = h * 0.855;
  const fighterSpan = Math.min(w * 0.58, Math.max(h * 2.05, w * 0.44));
  const playerBaseX = centerX - fighterSpan / 2;
  const botBaseX = centerX + fighterSpan / 2;
  const charScale = Math.min(
    1.42,
    Math.max(0.66, Math.min(w / 460, h / 186)),
  );
  return { centerX, horizonY, floorY, playerBaseX, botBaseX, charScale };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Octagonal beveled Jade Plaque path for Xianxia HUD bars */
function drawBeveledPlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
) {
  const c = Math.min(cut, w * 0.25, h * 0.45);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function buildBranchingLightning(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number = 8,
  jitterScale: number = 22,
): { main: Array<{ x: number; y: number }>; subs: Array<Array<{ x: number; y: number }>> } {
  const main: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  const subs: Array<Array<{ x: number; y: number }>> = [];

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jx = (Math.random() - 0.5) * jitterScale * 2;
    const jy = (Math.random() - 0.5) * (jitterScale * 0.45);
    const pt = {
      x: x1 + (x2 - x1) * t + jx,
      y: y1 + (y2 - y1) * t + jy,
    };
    main.push(pt);

    // Spawn 2-3 forked lightning branches
    if (i >= 2 && i <= segments - 2 && Math.random() < 0.52) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const b1 = {
        x: pt.x + dir * (12 + Math.random() * 18),
        y: pt.y + (10 + Math.random() * 16),
      };
      const b2 = {
        x: b1.x + dir * (8 + Math.random() * 16),
        y: b1.y + (10 + Math.random() * 15),
      };
      subs.push([pt, b1, b2]);
    }
  }
  main.push({ x: x2, y: y2 });
  return { main, subs };
}

function evalQuadBezier(
  t: number,
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x,
    y: mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y,
  };
}

// =========================================================================
// PIXELFX SPRITE DISPATCH HELPERS (60fps mobile cap & safe fallback)
// =========================================================================

const PRIORITY_VFX_PRELOAD: readonly VfxKey[] = [
  'slash_sword',
  'slash_double',
  'impact_hit_spark',
  'impact_crit',
  'impact_blunt',
  'shield_block',
  'dust_heavy_landing',
  'dash_haste',
  'aura_charge',
  'exp_small',
];

const BOSS_VFX_PALETTES: Record<XianxiaBossId, VfxPaletteId> = {
  outer_disciple: 'phuong_nguyen_jade',
  steward: 'boss_ice',
  core_disciple: 'boss_fire',
  elder: 'boss_thunder',
  demon_lord: 'phuong_nguyen_blood',
  heavenly_tribulation: 'boss_thunder',
  giant_ape: 'boss_earth',
  nine_tailed_fox: 'boss_fire',
  azure_dragon: 'boss_ice',
  sun_wukong: 'goku_ssj',
  atomic_kaiju: 'boss_beast',
};

function spawnGokuPixelVfx(
  engine: VfxSpriteEngine,
  params: {
    skillId: GokuSkillId;
    combo: number;
    totalQuestions: number;
    isFastKill: boolean;
    playerX: number;
    botX: number;
    midY: number;
    floorY: number;
    charScale: number;
    canvasWidth: number;
    followPlayer: () => { x: number; y: number };
  },
): { flashAlpha: number; flashColor: string; extraShake: number; usedSprite: boolean } {
  const {
    skillId,
    combo,
    totalQuestions,
    isFastKill,
    playerX,
    botX,
    midY,
    floorY,
    charScale,
    canvasWidth,
    followPlayer,
  } = params;
  const form = getGokuForm(combo, totalQuestions);
  const scale = charScale * 1.12;
  const isMui = form === 'mui';
  const formPalette: VfxPaletteId =
    isMui
      ? 'goku_ui'
      : form === 'ssbkk'
        ? 'goku_kame'
        : form === 'ssj4' || form === 'ssg'
          ? 'boss_fire'
          : 'goku_ssj';

  // ---- 1. KAMEHAMEHA ONLY (strictly for Kamehameha moves; never loop, compact 0.55s) ----
  const isKamehameha =
    skillId === 'f2_angry_kame' ||
    skillId === 'f5_kame_x10' ||
    skillId === 'mui_supreme_kame';

  if (isKamehameha) {
    const beamPalette: VfxPaletteId =
      skillId === 'f5_kame_x10'
        ? 'boss_fire'
        : skillId === 'mui_supreme_kame'
          ? 'goku_ui'
          : 'goku_kame';
    const beamDist = Math.max(120, botX - playerX);
    const beamScaleX = Math.max(0.75, Math.min(2.35, beamDist / 215));
    const beamReady = engine.isReady('beam_arcane');
    engine.spawn({
      key: 'beam_arcane',
      x: playerX + 18 * charScale,
      y: midY + 12 * charScale,
      scaleX: beamScaleX,
      scaleY: skillId === 'mui_supreme_kame' ? scale * 1.3 : scale * 1.08,
      palette: beamPalette,
      layer: 'front',
      loop: false,
      duration: 0.55,
      fadeOutSeconds: 0.16,
    });
    engine.spawn({
      key: skillId === 'mui_supreme_kame' ? 'exp_big' : 'exp_plasma',
      x: botX,
      y: skillId === 'mui_supreme_kame' ? floorY - 2 * charScale : midY,
      scale: skillId === 'mui_supreme_kame' ? charScale * 0.8 : charScale * 1.1,
      palette: beamPalette,
      layer: 'front',
    });
    engine.spawn({
      key: 'impact_anime_frame',
      x: canvasWidth * 0.5,
      y: midY,
      scale: Math.max(1.2, canvasWidth / 290),
      palette: beamPalette,
      layer: 'front',
      alpha: 0.52,
    });
    return {
      flashAlpha: skillId === 'mui_supreme_kame' ? 0.52 : 0.38,
      flashColor:
        skillId === 'f5_kame_x10'
          ? '#fecaca'
          : skillId === 'mui_supreme_kame'
            ? '#e0f2fe'
            : '#bae6fd',
      extraShake: skillId === 'mui_supreme_kame' ? 4.2 : 2.8,
      usedSprite: beamReady,
    };
  }

  // ---- 2. ENERGY BALL / KI BLAST / SPIRIT BOMB / METEOR / HAKAI (NO beam) ----
  const isEnergyOrb =
    skillId === 'f3_spirit_bomb' ||
    skillId === 'f3_thunder_barrage' ||
    skillId === 'f6_solar_meteor' ||
    skillId === 'f7_hakai_sphere';

  if (isEnergyOrb) {
    const orbPalette: VfxPaletteId =
      skillId === 'f6_solar_meteor'
        ? 'boss_fire'
        : skillId === 'f7_hakai_sphere'
          ? 'phuong_nguyen_void'
          : skillId === 'f3_thunder_barrage'
            ? 'goku_ssj'
            : 'goku_kame';
    const projKey: VfxKey =
      skillId === 'f3_thunder_barrage' ? 'proj_energy_disc' : 'proj_plasma';
    const primaryReady = engine.isReady(projKey) || engine.isReady('exp_plasma');

    engine.spawn({
      key: projKey,
      x: (playerX + botX) * 0.54,
      y: skillId === 'f3_spirit_bomb' ? midY - 12 * charScale : midY,
      scale: skillId === 'f3_spirit_bomb' ? scale * 1.25 : scale * 1.02,
      palette: orbPalette,
      layer: 'front',
      loop: false,
      duration: 0.38,
    });
    engine.spawn({
      key: skillId === 'f3_spirit_bomb' || skillId === 'f6_solar_meteor' ? 'exp_big' : 'exp_plasma',
      x: botX,
      y: skillId === 'f3_spirit_bomb' ? floorY - 4 * charScale : midY,
      scale: skillId === 'f3_spirit_bomb' ? charScale * 0.8 : charScale * 0.96,
      palette: orbPalette,
      layer: 'front',
    });
    return {
      flashAlpha: isFastKill ? 0.32 : 0.2,
      flashColor: skillId === 'f6_solar_meteor' ? '#fed7aa' : '#bae6fd',
      extraShake: isFastKill ? 2.4 : 1.2,
      usedSprite: primaryReady,
    };
  }

  // ---- 3. INSTANT TRANSMISSION / SHOCKWAVE / BIND / SOLAR FLARE / ROAR (NO beam) ----
  const isTeleportOrWave =
    skillId === 'f1_solar_flare' ||
    skillId === 'f3_instant_kick' ||
    skillId === 'f4_dragon_roar' ||
    skillId === 'f6_god_bind' ||
    skillId === 'f8_instinct_counter';

  if (isTeleportOrWave) {
    const wavePalette: VfxPaletteId =
      skillId === 'f6_god_bind' ? 'boss_fire' : formPalette;
    const primaryReady =
      engine.isReady('dash_blink_in') || engine.isReady('lightning_thunderclap');

    engine.spawn({
      key: 'dash_blink_out',
      x: playerX,
      y: floorY - 2 * charScale,
      scale: charScale * 0.96,
      palette: wavePalette,
      layer: 'behind',
    });
    engine.spawn({
      key: 'dash_blink_in',
      x: botX - 42 * charScale,
      y: floorY - 2 * charScale,
      scale: charScale * 0.94,
      palette: wavePalette,
      layer: 'front',
    });
    engine.spawn({
      key:
        skillId === 'f4_dragon_roar' || skillId === 'f1_solar_flare'
          ? 'aura_mana_burst'
          : 'lightning_thunderclap',
      x: botX,
      y: floorY - 4 * charScale,
      scale: charScale * 0.9,
      palette: wavePalette,
      layer: 'front',
      alpha: 0.92,
    });
    return {
      flashAlpha: skillId === 'f1_solar_flare' ? 0.34 : 0.2,
      flashColor: skillId === 'f1_solar_flare' ? '#fef9c3' : '#e0f2fe',
      extraShake: 1.5,
      usedSprite: primaryReady,
    };
  }

  // ---- 4. MELEE / RUSH / PUNCH / SLASH / DRAGON FIST (NO beam — dash + gold/white impact) ----
  const isHeavyMelee =
    skillId === 'f4_dragon_fist' ||
    skillId === 'f5_dragon_impact' ||
    skillId === 'f7_blue_red_strike' ||
    skillId === 'f8_shockwave_barrage' ||
    skillId === 'f1_kaioken_x4';
  const meleePalette: VfxPaletteId =
    skillId === 'f1_kaioken_x4' || skillId === 'f5_red_claw' || skillId === 'f5_dragon_impact'
      ? 'boss_fire'
      : skillId === 'f7_ice_blue_x_slash'
        ? 'boss_ice'
        : isMui
          ? 'goku_ui'
          : 'goku_ssj';
  const impactKey: VfxKey =
    skillId === 'f2_destructo_disc' || skillId === 'f7_ice_blue_x_slash'
      ? 'slash_thrust'
      : isHeavyMelee || isFastKill
        ? 'impact_crit'
        : 'impact_hit_spark';
  const primaryReady = engine.isReady(impactKey);

  engine.spawn({
    key: 'dash_haste',
    x: playerX,
    y: floorY - 4 * charScale,
    scale: scale * 1.0,
    palette: meleePalette,
    layer: 'behind',
    loop: false,
    duration: 0.32,
    fadeOutSeconds: 0.12,
    followTarget: followPlayer,
    offsetY: 30 * charScale,
  });
  engine.spawn({
    key: 'dust_heavy_landing',
    x: playerX - 6 * charScale,
    y: floorY,
    scale: charScale * 0.85,
    palette: 'boss_earth',
    layer: 'behind',
    alpha: 0.68,
  });
  engine.spawn({
    key: impactKey,
    x: impactKey === 'slash_thrust' ? playerX + 36 * charScale : botX,
    y: midY,
    scale: isHeavyMelee ? charScale * 1.22 : charScale * 1.08,
    palette: meleePalette,
    layer: 'front',
  });
  if (isHeavyMelee || isFastKill) {
    engine.spawn({
      key: 'exp_small',
      x: botX,
      y: floorY - 4 * charScale,
      scale: charScale * 0.72,
      palette: meleePalette,
      layer: 'front',
    });
    return {
      flashAlpha: 0.26,
      flashColor: meleePalette === 'boss_fire' ? '#fed7aa' : '#fef9c3',
      extraShake: isHeavyMelee ? 2.4 : 1.6,
      usedSprite: primaryReady,
    };
  }
  return { flashAlpha: 0, flashColor: '#fef9c3', extraShake: 0, usedSprite: primaryReady };
}

function spawnFangYuanPixelVfx(
  engine: VfxSpriteEngine,
  params: {
    combo: number;
    isFastKill: boolean;
    playerX: number;
    botX: number;
    midY: number;
    floorY: number;
    charScale: number;
    canvasWidth: number;
  },
): { flashAlpha: number; flashColor: string; extraShake: number } {
  const { combo, isFastKill, playerX, botX, midY, floorY, charScale, canvasWidth } = params;
  const bladePalette: VfxPaletteId =
    combo >= 5 ? 'phuong_nguyen_blood' : combo % 2 === 0 ? 'phuong_nguyen_jade' : 'phuong_nguyen_blood';

  if (combo >= 8) {
    // 8+ Combo: Void Demon Sovereign combo + Scythe + Spin + Formation Blast
    engine.spawn({
      key: 'slash_scythe',
      x: botX - 24 * charScale,
      y: floorY - 2 * charScale,
      scale: charScale * 1.2,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    engine.spawn({
      key: 'slash_spin',
      x: botX,
      y: floorY - 4 * charScale,
      scale: charScale * 1.05,
      palette: 'phuong_nguyen_void',
      layer: 'front',
    });
    engine.spawn({
      key: 'aura_rune_circle',
      x: botX,
      y: floorY - 2 * charScale,
      scale: charScale * 1.32,
      palette: 'phuong_nguyen_void',
      layer: 'behind',
      loop: false,
      duration: 0.95,
      fadeOutSeconds: 0.3,
    });
    engine.spawn({
      key: 'exp_dark',
      x: botX,
      y: floorY - 4 * charScale,
      scale: charScale * 0.85,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    engine.spawn({
      key: 'impact_anime_frame',
      x: canvasWidth * 0.5,
      y: midY,
      scale: Math.max(1.2, canvasWidth / 280),
      palette: 'phuong_nguyen_void',
      layer: 'front',
      alpha: 0.52,
    });
    return { flashAlpha: 0.45, flashColor: '#fda4af', extraShake: 4.0 };
  }

  if (combo >= 5) {
    // 5+ Combo: Crossed Slashes + Purple-Crimson Formation Burst under Boss
    engine.spawn({
      key: 'slash_double',
      x: botX - 26 * charScale,
      y: floorY - 2 * charScale,
      scale: charScale * 1.22,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    engine.spawn({
      key: 'slash_heavy',
      x: botX - 18 * charScale,
      y: floorY,
      scale: charScale * 1.05,
      palette: 'phuong_nguyen_void',
      layer: 'front',
    });
    engine.spawn({
      key: 'aura_rune_circle',
      x: botX,
      y: floorY - 2 * charScale,
      scale: charScale * 1.18,
      palette: 'phuong_nguyen_void',
      layer: 'behind',
      loop: false,
      duration: 0.85,
      fadeOutSeconds: 0.28,
    });
    engine.spawn({
      key: 'aura_mana_burst',
      x: botX,
      y: floorY - 6 * charScale,
      scale: charScale * 0.92,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    return { flashAlpha: 0.32, flashColor: '#f5d0fe', extraShake: 2.6 };
  }

  if (combo >= 3) {
    // 3+ Combo: Cross Slash + Flying Blood Disc + Crit Spark
    engine.spawn({
      key: 'slash_double',
      x: botX - 24 * charScale,
      y: floorY - 2 * charScale,
      scale: charScale * 1.12,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    engine.spawn({
      key: 'proj_energy_disc',
      x: (playerX + botX) * 0.56,
      y: midY,
      scale: charScale * 1.0,
      palette: 'phuong_nguyen_jade',
      layer: 'front',
      loop: false,
      duration: 0.32,
    });
    engine.spawn({
      key: 'impact_crit',
      x: botX,
      y: midY,
      scale: charScale * 1.0,
      palette: 'phuong_nguyen_blood',
      layer: 'front',
    });
    return { flashAlpha: 0.2, flashColor: '#fecdd3', extraShake: 1.5 };
  }

  // Normal Hit: Blood Sea or Spring-Autumn Jade sword qi slash + spark
  engine.spawn({
    key: isFastKill ? 'slash_thrust' : 'slash_sword',
    x: isFastKill ? playerX + 34 * charScale : botX - 26 * charScale,
    y: isFastKill ? midY : floorY - 2 * charScale,
    scale: isFastKill ? charScale * 1.18 : charScale * 1.24,
    palette: bladePalette,
    layer: 'front',
  });
  engine.spawn({
    key: isFastKill ? 'impact_crit' : 'impact_hit_spark',
    x: botX,
    y: midY,
    scale: isFastKill ? charScale * 1.08 : charScale * 1.18,
    palette: bladePalette,
    layer: 'front',
  });
  if (isFastKill) {
    engine.spawn({
      key: 'impact_anime_frame',
      x: canvasWidth * 0.5,
      y: midY,
      scale: Math.max(1.15, canvasWidth / 290),
      palette: bladePalette,
      layer: 'front',
      alpha: 0.42,
    });
    return { flashAlpha: 0.28, flashColor: '#fef08a', extraShake: 2.0 };
  }
  return { flashAlpha: 0, flashColor: '#fecdd3', extraShake: 0 };
}

function spawnBossCounterPixelVfx(
  engine: VfxSpriteEngine,
  params: {
    bossId: XianxiaBossId;
    heroId?: DuelHeroId;
    botX: number;
    playerX: number;
    midY: number;
    floorY: number;
    charScale: number;
    canvasWidth: number;
  },
): { flashAlpha: number; flashColor: string; extraShake: number } {
  const { bossId, heroId, botX, playerX, midY, floorY, charScale, canvasWidth } = params;
  const bossPalette = BOSS_VFX_PALETTES[bossId];

  // Player defensive shield shatter & knockback dust
  engine.spawn({
    key: heroId === 'goku' ? 'shield_divine' : 'shield_block',
    x: playerX + (heroId === 'goku' ? 0 : 12 * charScale),
    y: heroId === 'goku' ? floorY - 2 * charScale : midY + 12 * charScale,
    scale: charScale * 1.0,
    palette: heroId === 'goku' ? 'goku_kame' : 'phuong_nguyen_jade',
    layer: 'front',
    loop: false,
    duration: 0.42,
    fadeOutSeconds: 0.16,
  });
  engine.spawn({
    key: 'dust_heavy_landing',
    x: playerX - 6 * charScale,
    y: floorY,
    scale: charScale * 0.92,
    palette: bossId === 'giant_ape' || bossId === 'atomic_kaiju' ? 'boss_earth' : bossPalette,
    layer: 'behind',
    alpha: 0.8,
  });

  // All 11 Bosses — scaled from low-tier blades to Heavenly Tribulation & Kaiju Destruction
  switch (bossId) {
    // --- BRANCH 1: CULTIVATORS & HEAVENLY TRIBULATION (6 Bosses) ---
    case 'outer_disciple':
      engine.spawn({
        key: 'proj_laser_bolt',
        x: (botX + playerX) * 0.5,
        y: midY,
        flipX: true,
        scale: charScale * 1.12,
        palette: 'phuong_nguyen_jade',
        layer: 'front',
        loop: false,
        duration: 0.28,
      });
      engine.spawn({
        key: 'slash_sword',
        x: playerX + 24 * charScale,
        y: floorY - 2 * charScale,
        flipX: true,
        scale: charScale * 1.08,
        palette: 'phuong_nguyen_jade',
        layer: 'front',
      });
      return { flashAlpha: 0, flashColor: '#fca5a5', extraShake: 0 };

    case 'steward':
      engine.spawn({
        key: 'proj_ice_lance',
        x: (botX + playerX) * 0.46,
        y: midY,
        flipX: true,
        scale: charScale * 1.05,
        palette: 'boss_ice',
        layer: 'front',
        loop: false,
        duration: 0.34,
      });
      engine.spawn({
        key: 'slash_double',
        x: playerX + 22 * charScale,
        y: floorY - 2 * charScale,
        flipX: true,
        scale: charScale * 1.08,
        palette: 'boss_ice',
        layer: 'front',
      });
      engine.spawn({
        key: 'impact_parry',
        x: playerX + 8 * charScale,
        y: floorY - 4 * charScale,
        scale: charScale * 0.9,
        palette: 'boss_ice',
        layer: 'front',
      });
      return { flashAlpha: 0.14, flashColor: '#cffafe', extraShake: 0.6 };

    case 'core_disciple':
      engine.spawn({
        key: 'aura_rune_circle',
        x: botX,
        y: floorY - 2 * charScale,
        scale: charScale * 1.05,
        palette: 'boss_fire',
        layer: 'behind',
        loop: false,
        duration: 0.72,
        fadeOutSeconds: 0.25,
      });
      engine.spawn({
        key: 'proj_energy_disc',
        x: (botX + playerX) * 0.48,
        y: midY,
        flipX: true,
        scale: charScale * 1.08,
        palette: 'goku_ssj',
        layer: 'front',
        loop: false,
        duration: 0.34,
      });
      engine.spawn({
        key: 'slash_heavy',
        x: playerX + 20 * charScale,
        y: floorY,
        flipX: true,
        scale: charScale * 1.02,
        palette: 'boss_fire',
        layer: 'front',
      });
      return { flashAlpha: 0.18, flashColor: '#fef08a', extraShake: 1.2 };

    case 'elder':
      engine.spawn({
        key: 'aura_rune_circle',
        x: playerX,
        y: floorY - 2 * charScale,
        scale: charScale * 1.22,
        palette: 'boss_thunder',
        layer: 'behind',
        loop: false,
        duration: 0.85,
        fadeOutSeconds: 0.28,
      });
      engine.spawn({
        key: 'proj_plasma',
        x: (botX + playerX) * 0.5,
        y: midY - 6 * charScale,
        flipX: true,
        scale: charScale * 1.05,
        palette: 'boss_thunder',
        layer: 'front',
        loop: false,
        duration: 0.36,
      });
      engine.spawn({
        key: 'aura_mana_burst',
        x: playerX,
        y: floorY - 4 * charScale,
        scale: charScale * 0.96,
        palette: 'boss_thunder',
        layer: 'front',
      });
      return { flashAlpha: 0.22, flashColor: '#e9d5ff', extraShake: 1.8 };

    case 'demon_lord':
      engine.spawn({
        key: 'aura_rune_circle',
        x: botX,
        y: floorY - 2 * charScale,
        scale: charScale * 1.25,
        palette: 'phuong_nguyen_blood',
        layer: 'behind',
        loop: false,
        duration: 0.88,
        fadeOutSeconds: 0.26,
      });
      engine.spawn({
        key: 'slash_scythe',
        x: playerX + 26 * charScale,
        y: floorY - 2 * charScale,
        flipX: true,
        scale: charScale * 1.15,
        palette: 'boss_beast',
        layer: 'front',
      });
      engine.spawn({
        key: 'lightning_chain',
        x: botX - 18 * charScale,
        y: floorY - 8 * charScale,
        flipX: true,
        scale: charScale * 0.95,
        palette: 'boss_thunder',
        layer: 'front',
      });
      engine.spawn({
        key: 'exp_dark',
        x: playerX,
        y: floorY - 4 * charScale,
        scale: charScale * 0.72,
        palette: 'phuong_nguyen_blood',
        layer: 'front',
      });
      return { flashAlpha: 0.26, flashColor: '#fda4af', extraShake: 2.2 };

    case 'heavenly_tribulation':
      // Nine-Heavens Tribulation Lightning smashing down from sky onto player!
      engine.spawn({
        key: 'lightning_strike',
        x: playerX,
        y: floorY - 2 * charScale,
        scaleX: charScale * 1.05,
        scaleY: Math.max(1.1, charScale * 1.25),
        palette: 'boss_thunder',
        layer: 'front',
      });
      engine.spawn({
        key: 'lightning_thunderclap',
        x: playerX,
        y: floorY - 2 * charScale,
        scale: charScale * 0.98,
        palette: 'boss_thunder',
        layer: 'front',
      });
      engine.spawn({
        key: 'exp_plasma',
        x: playerX,
        y: midY,
        scale: charScale * 0.85,
        palette: 'boss_thunder',
        layer: 'front',
      });
      engine.spawn({
        key: 'impact_anime_frame',
        x: canvasWidth * 0.5,
        y: midY,
        scale: Math.max(1.2, canvasWidth / 280),
        palette: 'boss_thunder',
        layer: 'front',
        alpha: 0.55,
      });
      return { flashAlpha: 0.42, flashColor: '#e9d5ff', extraShake: 3.4 };

    // --- BRANCH 2: MYTHIC BEASTS & KAIJU (5 Bosses) ---
    case 'giant_ape':
      engine.spawn({
        key: 'slash_claw',
        x: playerX + 20 * charScale,
        y: floorY - 2 * charScale,
        flipX: true,
        scale: charScale * 1.15,
        palette: 'boss_earth',
        layer: 'front',
      });
      engine.spawn({
        key: 'impact_ground_slam',
        x: playerX + 8 * charScale,
        y: floorY,
        scale: charScale * 0.82,
        palette: 'boss_earth',
        layer: 'front',
      });
      return { flashAlpha: 0.18, flashColor: '#fed7aa', extraShake: 2.0 };

    case 'nine_tailed_fox':
      engine.spawn({
        key: 'proj_fireball',
        x: (botX + playerX) * 0.46,
        y: midY - 12 * charScale,
        flipX: true,
        scale: charScale * 1.08,
        palette: 'boss_fire',
        layer: 'front',
        loop: false,
        duration: 0.42,
      });
      engine.spawn({
        key: 'beam_fire_breath',
        x: botX - 24 * charScale,
        y: midY + 4 * charScale,
        flipX: true,
        scaleX: Math.max(0.85, (botX - playerX) / 170),
        scaleY: charScale * 0.92,
        palette: 'phuong_nguyen_void',
        layer: 'front',
        loop: false,
        duration: 0.48,
        fadeOutSeconds: 0.16,
      });
      engine.spawn({
        key: 'dust_poof',
        x: playerX,
        y: floorY - 2 * charScale,
        scale: charScale * 0.95,
        palette: 'boss_fire',
        layer: 'front',
      });
      return { flashAlpha: 0.2, flashColor: '#fbcfe8', extraShake: 1.5 };

    case 'azure_dragon':
      engine.spawn({
        key: 'slash_claw',
        x: playerX + 24 * charScale,
        y: floorY - 4 * charScale,
        flipX: true,
        scale: charScale * 1.12,
        palette: 'boss_ice',
        layer: 'front',
      });
      engine.spawn({
        key: 'beam_arcane',
        x: botX - 28 * charScale,
        y: midY + 6 * charScale,
        flipX: true,
        scaleX: Math.max(0.85, Math.min(2.2, (botX - playerX) / 215)),
        scaleY: charScale * 1.05,
        palette: 'boss_ice',
        layer: 'front',
        loop: false,
        duration: 0.5,
        fadeOutSeconds: 0.16,
      });
      engine.spawn({
        key: 'lightning_zap',
        x: playerX,
        y: midY,
        scale: charScale * 0.95,
        palette: 'boss_ice',
        layer: 'front',
      });
      return { flashAlpha: 0.26, flashColor: '#cffafe', extraShake: 2.2 };

    case 'sun_wukong':
      engine.spawn({
        key: 'dash_blink_in',
        x: playerX + 34 * charScale,
        y: floorY - 2 * charScale,
        scale: charScale * 0.96,
        palette: 'goku_ssj',
        layer: 'behind',
      });
      engine.spawn({
        key: 'slash_heavy',
        x: playerX + 24 * charScale,
        y: floorY,
        flipX: true,
        scale: charScale * 1.15,
        palette: 'boss_fire',
        layer: 'front',
      });
      engine.spawn({
        key: 'impact_ground_slam',
        x: playerX,
        y: floorY,
        scale: charScale * 0.88,
        palette: 'goku_ssj',
        layer: 'front',
      });
      engine.spawn({
        key: 'lightning_thunderclap',
        x: playerX,
        y: floorY - 2 * charScale,
        scale: charScale * 0.9,
        palette: 'boss_fire',
        layer: 'front',
      });
      return { flashAlpha: 0.3, flashColor: '#fef08a', extraShake: 2.8 };

    case 'atomic_kaiju':
      engine.spawn({
        key: 'beam_arcane',
        x: botX - 24 * charScale,
        y: midY + 4 * charScale,
        flipX: true,
        scaleX: Math.max(1.0, Math.min(2.5, (botX - playerX + 30) / 215)),
        scaleY: charScale * 1.42,
        palette: 'goku_kame',
        layer: 'front',
        loop: false,
        duration: 0.62,
        fadeOutSeconds: 0.18,
      });
      engine.spawn({
        key: 'exp_implosion',
        x: playerX + 6 * charScale,
        y: midY,
        scale: charScale * 0.9,
        palette: 'goku_kame',
        layer: 'front',
      });
      engine.spawn({
        key: 'exp_big',
        x: playerX,
        y: floorY - 2 * charScale,
        scale: charScale * 0.72,
        palette: 'boss_beast',
        layer: 'front',
      });
      engine.spawn({
        key: 'impact_ground_slam',
        x: playerX,
        y: floorY,
        scale: charScale * 0.95,
        palette: 'boss_earth',
        layer: 'behind',
      });
      return { flashAlpha: 0.44, flashColor: '#bae6fd', extraShake: 3.8 };
  }
}

// =========================================================================
// MAIN COMPONENT
// =========================================================================

export function DuelCanvas2D(props: DuelCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef<DuelCanvasProps>(props);
  const isDarkRef = useRef<boolean>(false);
  const vfxEngineRef = useRef<VfxSpriteEngine | null>(null);
  const victoryTimersRef = useRef<number[]>([]);
  const playerAuraIdRef = useRef<number | null>(null);
  const playerRuneIdRef = useRef<number | null>(null);
  const playerAuraTierRef = useRef<string>('none');
  const bossAuraIdRef = useRef<number | null>(null);
  const bossAuraBossIdRef = useRef<XianxiaBossId | null>(null);

  propsRef.current = props;

  const animRef = useRef({
    displayPlayerHp: props.playerHp,
    displayBotHp: props.botHp,
    trailPlayerHp: props.playerHp,
    trailBotHp: props.botHp,
    playerTrailHold: 0,
    botTrailHold: 0,

    // Character kinetic offsets
    playerOffsetX: 0,
    playerJumpY: 0,
    playerLean: 0,
    playerSwing: 0,
    playerFlash: 0,
    playerAuraBurst: 0,

    botOffsetX: 0,
    botLean: 0,
    botSwing: 0,
    botFlash: 0,
    botAuraBurst: 0,

    // Screen-level game feel
    hitstopTimer: 0,
    koSlowmoTimer: 0,
    koElapsed: 0,
    shakeTime: 0,
    shakeMaxTime: 0.2,
    shakeMag: 0,
    fastKillDimTimer: 0,
    critFlashTimer: 0,
    critFlashMaxTime: 0.18,
    critFlashAlpha: 0,
    critFlashColor: '#fef08a',
    redVignetteFlash: 0,
    distantLightningFlash: 0,
    nextDistantFlash: 1.8,

    // Live fighter anchor coordinates updated each frame for followTarget VFX
    livePlayerX: 140,
    livePlayerY: 165,
    liveBotX: 480,
    liveBotY: 165,
    liveFloorY: 170,
    liveCharScale: 1,

    // Shield break
    shieldCrackLife: 0,
    comboBadgeScale: 1,
    lastCombo: props.combo,
    lastGokuForm: getGokuForm(props.combo, props.totalQuestions) as GokuForm,
    lastActionId: -1,
    lastStatus: props.status,

    // Isolated Son Goku & Cổ Nguyệt Phương Nguyên VFX pools
    gokuVfx: createGokuVfxState(),
    fangYuanVfx: createFangYuanVfxState(),

    // Isolated Pack 1, Pack 2, Pack 3 & Pack 4 Bosses VFX pools & turn counter
    cultivatorLowVfx: createCultivatorLowBossVfxState(),
    cultivatorHighVfx: createCultivatorHighBossVfxState(),
    mythicBeastVfx: createMythicBeastBossVfxState(),
    legendaryVfx: createLegendaryBossVfxState(),
    bossAttackTurn: 0,

    // Active VFX pools
    qiMotes: [] as QiMote[],
    clouds: [] as CelestialCloud[],
    callouts: [] as FloatingCallout[],
    sparks: [] as QiSpark[],
    inkSlashes: [] as InkSlashArc[],
    crossSlashes: [] as CrossSlashX[],
    fastKillSlashes: [] as FastKillScreenSlash[],
    flyingSwords: [] as FlyingSwordRibbon[],
    bossProjectiles: [] as BossFlyingSwordProjectile[],
    lightnings: [] as LightningBranch[],
    grandFormations: [] as GrandFormationEffect[],
    shockwaves: [] as ShockwaveRing[],
    afterimages: [] as AfterimageTrail[],
    jadeShards: [] as JadeShard[],
    seismicWaves: [] as SeismicWaveEffect[],
    rockDebris: [] as RockDebris[],
    foxFireOrbs: [] as FoxFireOrb[],
    energyBeams: [] as EnergyBeamEffect[],
    giantStaffSlams: [] as GiantStaffSlamEffect[],
  });

  // Sync Dark / Light mode cleanly
  useEffect(() => {
    const syncTheme = () => {
      isDarkRef.current = document.documentElement.classList.contains('dark');
    };
    syncTheme();
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => mo.disconnect();
  }, []);

  // Initialize VfxSpriteEngine (capped at 14 live instances for 60fps mobile) & clean up on unmount
  useEffect(() => {
    const engine = new VfxSpriteEngine({
      maxActiveInstances: 14,
      maxCacheEntries: 24,
      maxCacheBytes: 24 * 1024 * 1024,
    });
    vfxEngineRef.current = engine;
    // Priority preload first for snappy first-hit visuals, then remaining sheets asynchronously
    engine.preload(PRIORITY_VFX_PRELOAD);
    const idleTimer = window.setTimeout(() => {
      engine.preload();
    }, 180);

    return () => {
      window.clearTimeout(idleTimer);
      for (const tid of victoryTimersRef.current) {
        window.clearTimeout(tid);
      }
      victoryTimersRef.current = [];
      playerAuraIdRef.current = null;
      playerRuneIdRef.current = null;
      playerAuraTierRef.current = 'none';
      bossAuraIdRef.current = null;
      bossAuraBossIdRef.current = null;
      engine.dispose();
      vfxEngineRef.current = null;
    };
  }, []);

  // Clean active VFX when switching Boss & attach menacing aura to Supreme Boss (atomic_kaiju)
  useEffect(() => {
    const engine = vfxEngineRef.current;
    for (const tid of victoryTimersRef.current) {
      window.clearTimeout(tid);
    }
    victoryTimersRef.current = [];
    if (!engine) return;

    if (bossAuraBossIdRef.current !== props.bossId) {
      engine.clear();
      playerAuraIdRef.current = null;
      playerRuneIdRef.current = null;
      playerAuraTierRef.current = 'none';
      bossAuraIdRef.current = null;
      bossAuraBossIdRef.current = props.bossId;
    }

    if (props.status === 'playing' && props.bossId === 'atomic_kaiju' && bossAuraIdRef.current === null) {
      const s = animRef.current;
      bossAuraIdRef.current = engine.spawn({
        key: 'aura_charge',
        x: s.liveBotX,
        y: s.liveFloorY,
        scale: Math.max(0.9, s.liveCharScale * 1.45),
        palette: 'boss_beast',
        layer: 'behind',
        loop: true,
        alpha: 0.56,
        followTarget: () => ({
          x: animRef.current.liveBotX,
          y: animRef.current.liveFloorY - 2 * animRef.current.liveCharScale,
        }),
      });
    } else if (props.status !== 'playing' && bossAuraIdRef.current !== null) {
      engine.stop(bossAuraIdRef.current);
      bossAuraIdRef.current = null;
    }
  }, [props.bossId, props.status]);

  // Reset internal VFX cleanly on fresh match
  useEffect(() => {
    if (
      props.lastAction === null &&
      props.playerHp === props.maxHp &&
      props.botHp === props.maxBotHp &&
      props.status === 'playing'
    ) {
      const s = animRef.current;
      s.displayPlayerHp = props.playerHp;
      s.displayBotHp = props.botHp;
      s.trailPlayerHp = props.playerHp;
      s.trailBotHp = props.botHp;
      s.playerTrailHold = 0;
      s.botTrailHold = 0;
      s.playerOffsetX = 0;
      s.playerJumpY = 0;
      s.playerLean = 0;
      s.playerSwing = 0;
      s.playerFlash = 0;
      s.playerAuraBurst = 0;
      s.botOffsetX = 0;
      s.botLean = 0;
      s.botSwing = 0;
      s.botFlash = 0;
      s.botAuraBurst = 0;
      s.hitstopTimer = 0;
      s.koSlowmoTimer = 0;
      s.koElapsed = 0;
      s.shakeTime = 0;
      s.fastKillDimTimer = 0;
      s.critFlashTimer = 0;
      s.critFlashAlpha = 0;
      s.redVignetteFlash = 0;
      s.shieldCrackLife = 0;
      s.comboBadgeScale = 1;
      s.lastCombo = props.combo;
      s.lastGokuForm = getGokuForm(props.combo, props.totalQuestions);
      s.lastActionId = -1;
      s.lastStatus = 'playing';
      resetGokuVfxState(s.gokuVfx);
      resetFangYuanVfxState(s.fangYuanVfx);
      resetCultivatorLowBossVfxState(s.cultivatorLowVfx);
      resetCultivatorHighBossVfxState(s.cultivatorHighVfx);
      resetMythicBeastBossVfxState(s.mythicBeastVfx);
      resetLegendaryBossVfxState(s.legendaryVfx);
      for (const tid of victoryTimersRef.current) {
        window.clearTimeout(tid);
      }
      victoryTimersRef.current = [];
      if (vfxEngineRef.current) {
        vfxEngineRef.current.clear();
      }
      playerAuraIdRef.current = null;
      playerRuneIdRef.current = null;
      playerAuraTierRef.current = 'none';
      bossAuraIdRef.current = null;
      if (props.bossId === 'atomic_kaiju' && vfxEngineRef.current) {
        bossAuraIdRef.current = vfxEngineRef.current.spawn({
          key: 'aura_charge',
          x: s.liveBotX,
          y: s.liveFloorY,
          scale: Math.max(0.9, s.liveCharScale * 1.45),
          palette: 'boss_beast',
          layer: 'behind',
          loop: true,
          alpha: 0.56,
          followTarget: () => ({
            x: animRef.current.liveBotX,
            y: animRef.current.liveFloorY - 2 * animRef.current.liveCharScale,
          }),
        });
      }
      s.bossAttackTurn = 0;
      s.callouts = [];
      s.sparks = [];
      s.inkSlashes = [];
      s.crossSlashes = [];
      s.fastKillSlashes = [];
      s.flyingSwords = [];
      s.bossProjectiles = [];
      s.lightnings = [];
      s.grandFormations = [];
      s.shockwaves = [];
      s.afterimages = [];
      s.jadeShards = [];
      s.seismicWaves = [];
      s.rockDebris = [];
      s.foxFireOrbs = [];
      s.energyBeams = [];
      s.giantStaffSlams = [];
    }
  }, [
    props.lastAction,
    props.playerHp,
    props.botHp,
    props.maxHp,
    props.maxBotHp,
    props.status,
    props.combo,
    props.bossId,
    props.heroId,
  ]);

  // Combo seal pop bounce, Son Goku Transformation Burst & persistent PixelFX behind-layer auras
  useEffect(() => {
    const s = animRef.current;
    if (props.combo > s.lastCombo && props.combo >= 2) {
      s.comboBadgeScale = 1.55;
    }
    s.lastCombo = props.combo;

    const engine = vfxEngineRef.current;
    const isGoku = props.heroId === 'goku';
    const nextForm = getGokuForm(props.combo, props.totalQuestions);
    const nextFormRank = getGokuFormRank(nextForm);

    if (engine) {
      let desiredTier = 'none';
      if (props.status === 'playing') {
        if (isGoku) {
          if (nextForm === 'mui') desiredTier = 'goku_mui';
          else if (nextFormRank >= 3) desiredTier = 'goku_high';
          else if (nextFormRank >= 1) desiredTier = 'goku_mid';
        } else {
          if (props.combo >= 8) desiredTier = 'fy_8';
          else if (props.combo >= 5) desiredTier = 'fy_5';
          else if (props.combo >= 3) desiredTier = 'fy_3';
        }
      }

      if (desiredTier !== playerAuraTierRef.current) {
        if (playerAuraIdRef.current !== null) {
          engine.stop(playerAuraIdRef.current);
          playerAuraIdRef.current = null;
        }
        if (playerRuneIdRef.current !== null) {
          engine.stop(playerRuneIdRef.current);
          playerRuneIdRef.current = null;
        }
        playerAuraTierRef.current = desiredTier;

        const followPlayerFeet = () => ({
          x: animRef.current.livePlayerX,
          y: animRef.current.liveFloorY - 2 * animRef.current.liveCharScale,
        });
        const auraScale = Math.max(0.85, s.liveCharScale * 1.15);

        if (desiredTier === 'goku_mui') {
          playerAuraIdRef.current = engine.spawn({
            key: 'aura_charge',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 1.18,
            palette: 'goku_ui',
            layer: 'behind',
            loop: true,
            alpha: 0.78,
            followTarget: followPlayerFeet,
          });
        } else if (desiredTier === 'goku_high') {
          playerAuraIdRef.current = engine.spawn({
            key: 'aura_charge',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 1.12,
            palette: 'goku_ssj',
            layer: 'behind',
            loop: true,
            alpha: 0.74,
            followTarget: followPlayerFeet,
          });
        } else if (desiredTier === 'goku_mid') {
          playerAuraIdRef.current = engine.spawn({
            key: 'aura_charge',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 0.95,
            palette: 'goku_ssj',
            layer: 'behind',
            loop: true,
            alpha: 0.54,
            followTarget: followPlayerFeet,
          });
        } else if (desiredTier === 'fy_8') {
          playerAuraIdRef.current = engine.spawn({
            key: 'aura_charge',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 1.14,
            palette: 'phuong_nguyen_void',
            layer: 'behind',
            loop: true,
            alpha: 0.76,
            followTarget: followPlayerFeet,
          });
        } else if (desiredTier === 'fy_5') {
          playerRuneIdRef.current = engine.spawn({
            key: 'aura_rune_circle',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 0.92,
            palette: 'phuong_nguyen_void',
            layer: 'behind',
            loop: true,
            alpha: 0.62,
            followTarget: followPlayerFeet,
          });
        } else if (desiredTier === 'fy_3') {
          playerAuraIdRef.current = engine.spawn({
            key: 'aura_charge',
            x: s.livePlayerX,
            y: s.liveFloorY,
            scale: auraScale * 0.94,
            palette: 'phuong_nguyen_jade',
            layer: 'behind',
            loop: true,
            alpha: 0.52,
            followTarget: followPlayerFeet,
          });
        }
      }
    }

    if (isGoku) {
      if (
        getGokuFormRank(nextForm) > getGokuFormRank(s.lastGokuForm) &&
        nextForm !== 'base'
      ) {
        const canvas = canvasRef.current;
        const w = canvas ? canvas.clientWidth || 640 : 640;
        const h = canvas ? canvas.clientHeight || 200 : 200;
        const layout = computeArenaLayout(w, h);
        triggerGokuTransform(s.gokuVfx, {
          x: layout.playerBaseX,
          floorY: layout.floorY,
          form: nextForm,
        });
        if (engine) {
          engine.spawn({
            key: 'aura_mana_burst',
            x: layout.playerBaseX,
            y: layout.floorY - 4 * layout.charScale,
            scale: layout.charScale * 1.05,
            palette: nextForm === 'mui' ? 'goku_ui' : nextForm === 'ssbkk' ? 'goku_kame' : 'goku_ssj',
            layer: 'front',
          });
        }
        s.playerAuraBurst = 1.0;
        s.shakeTime = Math.max(s.shakeTime, 0.28);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, 0.28);
        s.shakeMag = Math.max(
          s.shakeMag,
          nextForm === 'ssj3' ? 7.2 : nextForm === 'ssj2' ? 5.8 : 4.8,
        );
      }
      s.lastGokuForm = nextForm;
    } else {
      s.lastGokuForm = 'base';
    }
  }, [props.combo, props.heroId, props.status, props.totalQuestions]);

  // K.O. climax slow-mo, staggered PixelFX Boss explosions & celebratory qi bursts
  useEffect(() => {
    const s = animRef.current;
    if (props.status !== 'playing' && s.lastStatus === 'playing') {
      s.lastStatus = props.status;
      s.koSlowmoTimer = 0.65;
      s.koElapsed = 0;
      s.shakeTime = 0.42;
      s.shakeMaxTime = 0.42;
      s.shakeMag = 9.0;

      const canvas = canvasRef.current;
      const w = canvas ? canvas.clientWidth || 640 : 640;
      const h = canvas ? canvas.clientHeight || 200 : 200;
      const layout = computeArenaLayout(w, h);
      const isWin = props.status === 'victory';
      const targetX = isWin ? layout.botBaseX : layout.playerBaseX;
      const targetY =
        isWin && props.bossId === 'heavenly_tribulation'
          ? h * 0.34
          : layout.floorY - 34 * layout.charScale;

      // Brief bright impact flash on K.O.
      s.critFlashTimer = 0.22;
      s.critFlashMaxTime = 0.22;
      s.critFlashAlpha = isWin ? 0.52 : 0.36;
      s.critFlashColor = isWin ? '#fef08a' : '#fda4af';

      const engine = vfxEngineRef.current;
      if (engine) {
        for (const tid of victoryTimersRef.current) {
          window.clearTimeout(tid);
        }
        victoryTimersRef.current = [];

        if (isWin) {
          const finPalette: VfxPaletteId =
            props.heroId === 'goku' ? 'goku_ssj' : 'phuong_nguyen_blood';
          // Wave 1 (immediate): flash + side explosion
          engine.spawn({
            key: 'impact_anime_frame',
            x: w * 0.5,
            y: targetY,
            scale: Math.max(1.25, w / 270),
            palette: finPalette,
            layer: 'front',
            alpha: 0.62,
          });
          engine.spawn({
            key: 'exp_plasma',
            x: targetX - 18 * layout.charScale,
            y: targetY - 10 * layout.charScale,
            scale: layout.charScale * 0.92,
            palette: finPalette,
            layer: 'front',
          });

          // Wave 2 (210ms): offset secondary blast
          const t1 = window.setTimeout(() => {
            const eng = vfxEngineRef.current;
            if (!eng) return;
            eng.spawn({
              key: 'exp_dark',
              x: targetX + 20 * layout.charScale,
              y: targetY + 14 * layout.charScale,
              scale: layout.charScale * 0.85,
              palette: props.heroId === 'goku' ? 'goku_kame' : 'phuong_nguyen_void',
              layer: 'front',
            });
            animRef.current.shakeTime = Math.max(animRef.current.shakeTime, 0.26);
            animRef.current.shakeMaxTime = Math.max(animRef.current.shakeMaxTime, 0.26);
            animRef.current.shakeMag = Math.max(animRef.current.shakeMag, 7.5);
          }, 210);

          // Wave 3 (420ms): grand centerpiece explosion + mana burst
          const t2 = window.setTimeout(() => {
            const eng = vfxEngineRef.current;
            if (!eng) return;
            eng.spawn({
              key: 'exp_big',
              x: targetX,
              y: layout.floorY - 4 * layout.charScale,
              scale: layout.charScale * 0.95,
              palette: 'boss_fire',
              layer: 'front',
            });
            eng.spawn({
              key: 'aura_mana_burst',
              x: targetX,
              y: layout.floorY - 8 * layout.charScale,
              scale: layout.charScale * 1.15,
              palette: 'goku_ssj',
              layer: 'front',
            });
            animRef.current.critFlashTimer = 0.16;
            animRef.current.critFlashMaxTime = 0.16;
            animRef.current.critFlashAlpha = 0.42;
            animRef.current.critFlashColor = '#fef9c3';
            animRef.current.shakeTime = Math.max(animRef.current.shakeTime, 0.34);
            animRef.current.shakeMaxTime = Math.max(animRef.current.shakeMaxTime, 0.34);
            animRef.current.shakeMag = Math.max(animRef.current.shakeMag, 10.0);
          }, 420);

          victoryTimersRef.current.push(t1, t2);
        } else {
          // Defeat burst on player
          engine.spawn({
            key: 'exp_dark',
            x: targetX,
            y: layout.floorY - 4 * layout.charScale,
            scale: layout.charScale * 0.85,
            palette: 'boss_beast',
            layer: 'front',
          });
          engine.spawn({
            key: 'dust_poof',
            x: targetX,
            y: layout.floorY - 2 * layout.charScale,
            scale: layout.charScale * 1.1,
            palette: 'boss_beast',
            layer: 'front',
          });
        }
      }

      s.shockwaves.push({
        x: targetX,
        y: targetY,
        maxRadius: 105 * layout.charScale,
        color: isWin ? '#fde047' : '#f43f5e',
        life: 0.62,
        maxLife: 0.62,
      });

      for (let i = 0; i < 32; i++) {
        const ang = (Math.PI * 2 * i) / 32 + Math.random() * 0.2;
        const spd = 65 + Math.random() * 145;
        s.sparks.push({
          x: targetX,
          y: targetY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          radius: 2 + Math.random() * 2.6,
          color: isWin
            ? i % 2 === 0
              ? '#fde047'
              : '#5eead4'
            : i % 2 === 0
              ? '#fb7185'
              : '#c084fc',
          life: 0.8 + Math.random() * 0.35,
          maxLife: 1.15,
          gravity: 130,
          isStreak: true,
        });
      }
    } else if (props.status === 'playing') {
      s.lastStatus = 'playing';
    }
  }, [props.status, props.bossId, props.heroId]);

  // Trigger combat VFX strictly once per lastAction.id
  useEffect(() => {
    const action = props.lastAction;
    if (!action) return;
    const s = animRef.current;
    if (action.id === s.lastActionId) return;
    s.lastActionId = action.id;

    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth || 640 : 640;
    const h = canvas ? canvas.clientHeight || 200 : 200;
    const { floorY, playerBaseX, botBaseX, charScale } = computeArenaLayout(w, h);
    const midY = floorY - 34 * charScale;
    const isTribulation = props.bossId === 'heavenly_tribulation';
    const bossHitX = botBaseX;
    const bossHitY = isTribulation ? h * 0.36 : midY;
    const palette = BOSS_PALETTES[props.bossId];

    const spawnQiSparks = (
      x: number,
      y: number,
      colors: readonly string[],
      count: number,
      speed: number,
    ) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const mag = speed * (0.45 + Math.random() * 0.8);
        s.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag - 42,
          radius: (1.7 + Math.random() * 2.2) * Math.min(1.2, charScale),
          color: colors[i % colors.length],
          life: 0.36 + Math.random() * 0.28,
          maxLife: 0.64,
          gravity: 260,
          isStreak: true,
        });
      }
    };

    if (
      action.type === 'player_hit' ||
      action.type === 'fast_kill' ||
      action.type === 'combo_skill'
    ) {
      const comboCount = action.comboAtHit ?? props.combo;
      const isFastKill = action.type === 'fast_kill';
      const isComboSkill = action.type === 'combo_skill';

      if (props.heroId === 'goku') {
        const gokuForm = getGokuForm(comboCount, props.totalQuestions);
        const res = triggerGokuAttack(s.gokuVfx, {
          form: gokuForm,
          isFastKill,
          responseTimeMs: action.responseTimeMs,
          combo: comboCount,
          damage: action.damage,
          playerBaseX,
          botHitX: bossHitX,
          botHitY: bossHitY,
          floorY,
          charScale,
          canvasWidth: w,
          isTribulation,
        });

        s.playerOffsetX = res.playerOffsetX;
        s.playerJumpY = res.playerJumpY;
        s.playerLean = res.playerLean;
        s.playerSwing = res.playerSwing;
        s.playerAuraBurst = Math.max(s.playerAuraBurst, res.playerAuraBurst);
        s.botOffsetX = res.botOffsetX;
        s.botLean = res.botLean;
        s.botFlash = res.botFlash;
        s.botTrailHold = 0.26;
        s.hitstopTimer = res.hitstopTimer;
        s.shakeTime = Math.max(s.shakeTime, res.shakeTime);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, res.shakeTime);
        s.shakeMag = Math.max(s.shakeMag, res.shakeMag);
        if (isFastKill && res.skillId !== 'mui_supreme_kame') {
          s.fastKillDimTimer = 0.08;
        }

        const gokuPfx = vfxEngineRef.current
          ? spawnGokuPixelVfx(vfxEngineRef.current, {
              skillId: res.skillId,
              combo: comboCount,
              totalQuestions: props.totalQuestions,
              isFastKill: isFastKill || isComboSkill,
              playerX: playerBaseX,
              botX: bossHitX,
              midY: bossHitY,
              floorY,
              charScale,
              canvasWidth: w,
              followPlayer: () => ({
                x: animRef.current.livePlayerX,
                y: animRef.current.liveFloorY - 34 * animRef.current.liveCharScale,
              }),
            })
          : null;
        if (gokuPfx && gokuPfx.flashAlpha > 0) {
          s.critFlashTimer = 0.14;
          s.critFlashMaxTime = 0.14;
          s.critFlashAlpha = Math.max(s.critFlashAlpha, gokuPfx.flashAlpha);
          s.critFlashColor = gokuPfx.flashColor;
          s.shakeMag = Math.max(s.shakeMag, res.shakeMag + gokuPfx.extraShake);
        }

        // Skip heavy legacy sparks when PixelFX sprite is already loaded (no double rendering)
        if (!gokuPfx?.usedSprite) {
          spawnQiSparks(
            bossHitX,
            bossHitY,
            res.sparkColors,
            res.sparkCount,
            res.sparkSpeed,
          );
        }

        s.callouts.push({
          x: bossHitX - 6,
          y: Math.max(58, bossHitY - 40 * charScale),
          vy: -34,
          text: res.calloutText,
          subtext: res.calloutSubtext,
          color: res.calloutColor,
          glowColor: res.calloutGlow,
          life: 1.08,
          maxLife: 1.08,
          scale: res.calloutScale,
          isCalligraphy: res.isCalligraphy,
        });
        return;
      }

      // Cổ Nguyệt Phương Nguyên (replaces sword_cultivator visual; keeps internal ID 'sword_cultivator')
      const fyRes = triggerFangYuanAttack(s.fangYuanVfx, {
        combo: comboCount,
        responseTimeMs: action.responseTimeMs,
        isFastKill,
        playerBaseX,
        botHitX: bossHitX,
        botHitY: bossHitY,
        floorY,
        charScale,
      });
      const fyPfx = vfxEngineRef.current
        ? spawnFangYuanPixelVfx(vfxEngineRef.current, {
            combo: comboCount,
            isFastKill: fyRes.isFastKill || isComboSkill,
            playerX: playerBaseX,
            botX: bossHitX,
            midY: bossHitY,
            floorY,
            charScale,
            canvasWidth: w,
          })
        : null;
      s.playerOffsetX = Math.min(w * 0.14, 38 * charScale);
      s.playerLean = 0.24;
      s.playerSwing = 1.0;
      s.playerAuraBurst = fyRes.isFastKill ? 0.95 : 0.65;
      s.botOffsetX = (fyRes.isFastKill ? 28 : 16) * charScale;
      s.botLean = 0.24;
      s.botFlash = 1.0;
      s.botTrailHold = 0.26;
      s.hitstopTimer = fyRes.isFastKill ? 0.055 : 0.032;
      s.shakeTime = Math.max(s.shakeTime, fyRes.shakeTime);
      s.shakeMaxTime = Math.max(s.shakeMaxTime, fyRes.shakeTime);
      s.shakeMag = Math.max(s.shakeMag, fyRes.shakeMag + (fyPfx?.extraShake ?? 0));
      if (fyPfx && fyPfx.flashAlpha > 0) {
        s.critFlashTimer = 0.14;
        s.critFlashMaxTime = 0.14;
        s.critFlashAlpha = Math.max(s.critFlashAlpha, fyPfx.flashAlpha);
        s.critFlashColor = fyPfx.flashColor;
      }
      s.callouts.push({
        x: bossHitX - 6,
        y: Math.max(58, bossHitY - 40 * charScale),
        vy: -34,
        text: fyRes.calloutText,
        subtext: fyRes.calloutSubtext,
        color: fyRes.calloutColor,
        glowColor: fyRes.calloutGlow,
        life: 1.08,
        maxLife: 1.08,
        scale: fyRes.isFastKill ? 1.12 : 1.0,
        isCalligraphy: fyRes.isFastKill,
      });
      return;
    } else if (action.type === 'bot_hit' || action.type === 'player_miss') {
      // Boss signature counterattack + Player's Jade Shield shatter!
      s.playerOffsetX = -20 * charScale;
      s.playerLean = -0.24;
      s.playerFlash = 0.32;
      s.playerTrailHold = 0.26;
      s.redVignetteFlash = 0.48;
      s.hitstopTimer = 0.045;
      s.shakeTime =
        props.bossId === 'atomic_kaiju'
          ? 0.44
          : props.bossId === 'giant_ape' || props.bossId === 'sun_wukong'
            ? 0.34
            : 0.26;
      s.shakeMaxTime = s.shakeTime;
      s.shakeMag =
        props.bossId === 'atomic_kaiju'
          ? 11.5
          : props.bossId === 'giant_ape' || props.bossId === 'sun_wukong'
            ? 8.8
            : isTribulation || props.bossId === 'demon_lord' || props.bossId === 'azure_dragon'
              ? 7.2
              : 5.4;

      const isLowCultivator = isCultivatorLowBoss(props.bossId);
      let lowCultivatorResult: ReturnType<typeof triggerCultivatorLowBossAttack> | null = null;
      if (isCultivatorLowBoss(props.bossId)) {
        const skillIndex = resolveCultivatorLowSkillIndex(
          props.botHp,
          props.maxBotHp,
          s.bossAttackTurn,
        );
        s.bossAttackTurn += 1;
        lowCultivatorResult = triggerCultivatorLowBossAttack(s.cultivatorLowVfx, {
          bossId: props.bossId,
          skillIndex,
          botBaseX,
          playerBaseX,
          floorY,
          midY,
          charScale,
          canvasWidth: w,
        });
        if (props.soundEnabled) {
          playDuelBossSkill(props.bossId, skillIndex, true);
        }
        s.shakeTime = Math.max(s.shakeTime, lowCultivatorResult.shakeTime);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, lowCultivatorResult.shakeTime);
        s.shakeMag = Math.max(s.shakeMag, lowCultivatorResult.shakeMag);
      }

      const isHighCultivator = isCultivatorHighBoss(props.bossId);
      let highCultivatorResult: ReturnType<typeof triggerCultivatorHighBossAttack> | null = null;
      if (isCultivatorHighBoss(props.bossId)) {
        const skillIndex = resolveCultivatorHighSkillIndex(
          props.botHp,
          props.maxBotHp,
          s.bossAttackTurn,
        );
        s.bossAttackTurn += 1;
        highCultivatorResult = triggerCultivatorHighBossAttack(s.cultivatorHighVfx, {
          bossId: props.bossId,
          skillIndex,
          botBaseX,
          playerBaseX,
          floorY,
          midY,
          bossY: props.bossId === 'heavenly_tribulation' ? h * 0.36 : undefined,
          charScale,
          canvasWidth: w,
        });
        if (props.soundEnabled) {
          playDuelBossSkill(props.bossId, skillIndex, true);
        }
        s.shakeTime = Math.max(s.shakeTime, highCultivatorResult.shakeTime);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, highCultivatorResult.shakeTime);
        s.shakeMag = Math.max(s.shakeMag, highCultivatorResult.shakeMag);
      }

      const isMythicBeast = isMythicBeastBoss(props.bossId);
      let mythicBeastResult: ReturnType<typeof triggerMythicBeastBossAttack> | null = null;
      if (isMythicBeastBoss(props.bossId)) {
        const skillIndex = resolveMythicBeastSkillIndex(
          props.botHp,
          props.maxBotHp,
          s.bossAttackTurn,
        );
        s.bossAttackTurn += 1;
        mythicBeastResult = triggerMythicBeastBossAttack(s.mythicBeastVfx, {
          bossId: props.bossId,
          skillIndex,
          botBaseX,
          playerBaseX,
          floorY,
          midY,
          charScale,
          canvasWidth: w,
        });
        if (props.soundEnabled) {
          playDuelBossSkill(props.bossId, skillIndex, true);
        }
        s.shakeTime = Math.max(s.shakeTime, mythicBeastResult.shakeTime);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, mythicBeastResult.shakeTime);
        s.shakeMag = Math.max(s.shakeMag, mythicBeastResult.shakeMag);
      }

      const isLegendary = isLegendaryBoss(props.bossId);
      let legendaryResult: ReturnType<typeof triggerLegendaryBossAttack> | null = null;
      if (isLegendaryBoss(props.bossId)) {
        const skillIndex = resolveLegendarySkillIndex(
          props.botHp,
          props.maxBotHp,
          s.bossAttackTurn,
        );
        s.bossAttackTurn += 1;
        legendaryResult = triggerLegendaryBossAttack(s.legendaryVfx, {
          bossId: props.bossId,
          skillIndex,
          botBaseX,
          playerBaseX,
          floorY,
          midY,
          charScale,
          canvasWidth: w,
          canvasHeight: h,
        });
        if (props.soundEnabled) {
          playDuelBossSkill(props.bossId, skillIndex, true);
        }
        s.shakeTime = Math.max(s.shakeTime, legendaryResult.shakeTime);
        s.shakeMaxTime = Math.max(s.shakeMaxTime, legendaryResult.shakeTime);
        s.shakeMag = Math.max(s.shakeMag, legendaryResult.shakeMag);
      }

      const isRangedOrStationaryBoss =
        isTribulation ||
        (lowCultivatorResult ? lowCultivatorResult.isRanged : false) ||
        (highCultivatorResult ? highCultivatorResult.isRanged : false) ||
        (mythicBeastResult ? mythicBeastResult.isRanged : false) ||
        (legendaryResult ? legendaryResult.isRanged : false) ||
        props.bossId === 'elder' ||
        props.bossId === 'giant_ape' ||
        props.bossId === 'nine_tailed_fox' ||
        props.bossId === 'azure_dragon' ||
        props.bossId === 'sun_wukong' ||
        props.bossId === 'atomic_kaiju';

      if (!isTribulation) {
        const bossDash = Math.min(
          w * 0.38,
          Math.max(78 * charScale, botBaseX - playerBaseX - 54 * charScale),
        );
        s.botOffsetX = isRangedOrStationaryBoss ? -18 * charScale : -bossDash;
        s.botLean =
          props.bossId === 'atomic_kaiju' ? 0.14 : -0.26;
        s.botSwing = 1.0;
      }
      s.botAuraBurst = 0.52;

      if (vfxEngineRef.current) {
        const bossPfx = spawnBossCounterPixelVfx(vfxEngineRef.current, {
          bossId: props.bossId,
          heroId: props.heroId,
          botX: botBaseX,
          playerX: playerBaseX,
          midY,
          floorY,
          charScale,
          canvasWidth: w,
        });
        if (bossPfx.flashAlpha > 0) {
          s.critFlashTimer = 0.14;
          s.critFlashMaxTime = 0.14;
          s.critFlashAlpha = Math.max(s.critFlashAlpha, bossPfx.flashAlpha);
          s.critFlashColor = bossPfx.flashColor;
        }
        if (bossPfx.extraShake > 0) {
          s.shakeMag = Math.min(16, s.shakeMag + bossPfx.extraShake * 0.6);
        }
      }

      // Jade Qi Barrier crack + flying crystal shards
      const shieldX = playerBaseX + 20 * charScale;
      const shieldY = midY;
      s.shieldCrackLife = 0.28;
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
        const spd = 72 + Math.random() * 130;
        s.jadeShards.push({
          x: shieldX + Math.cos(ang) * 12 * charScale,
          y: shieldY + Math.sin(ang) * 14 * charScale,
          vx: Math.cos(ang) * spd - 30,
          vy: Math.sin(ang) * spd - 52,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
          size: (4.8 + Math.random() * 4.5) * Math.min(1.2, charScale),
          life: 0.55 + Math.random() * 0.25,
          maxLife: 0.8,
        });
      }

      // Boss-Specific Signature Attack VFX
      if (isMythicBeast) {
        // Dedicated 9-skill VFX already triggered via triggerMythicBeastBossAttack
      } else if (props.bossId === 'giant_ape') {
        // Seismic ground shockwave sweeping from Ape fists across the arena + jagged rocks
        s.seismicWaves.push({
          startX: botBaseX - 24 * charScale,
          endX: playerBaseX - 26 * charScale,
          floorY,
          life: 0.52,
          maxLife: 0.52,
          color: '#f59e0b',
        });
        s.shockwaves.push({
          x: botBaseX - 20 * charScale,
          y: floorY - 4 * charScale,
          maxRadius: 68 * charScale,
          color: '#fb923c',
          life: 0.38,
          maxLife: 0.38,
        });
        for (let r = 0; r < 14; r++) {
          const frac = r / 13;
          const rx = botBaseX - 18 * charScale - frac * (botBaseX - playerBaseX);
          s.rockDebris.push({
            x: rx + (Math.random() - 0.5) * 18,
            y: floorY - 2,
            vx: (Math.random() - 0.65) * 130,
            vy: -(110 + Math.random() * 165),
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 14,
            size: (4.2 + Math.random() * 5.2) * Math.min(1.25, charScale),
            life: 0.58 + Math.random() * 0.28,
            maxLife: 0.86,
            color: r % 3 === 0 ? '#f59e0b' : r % 2 === 0 ? '#57534e' : '#78716c',
          });
        }
      } else if (props.bossId === 'nine_tailed_fox') {
        // 4 arching pink-violet Fox-Fire Orbs streaking from the 9 tails into the player
        const arcOffsets = [-46, -24, 18, -36];
        for (let f = 0; f < 4; f++) {
          const startX = botBaseX + (f % 2 === 0 ? 12 : -10) * charScale;
          const startY = floorY - (42 + f * 7) * charScale;
          s.foxFireOrbs.push({
            p0x: startX,
            p0y: startY,
            p1x: (startX + playerBaseX) * 0.52,
            p1y: midY + arcOffsets[f] * charScale,
            p2x: playerBaseX + 6 * charScale,
            p2y: midY + (f - 1.5) * 7 * charScale,
            delay: f * 0.055,
            elapsed: 0,
            duration: 0.34,
            trail: [],
            color: f % 2 === 0 ? '#ec4899' : '#c084fc',
          });
        }
      } else if (props.bossId === 'azure_dragon') {
        // Piercing Jade-Cyan Dragon Breath (Long Tức) beam with bright white core
        s.energyBeams.push({
          x0: botBaseX - 38 * charScale,
          y0: floorY - 56 * charScale,
          x1: Math.max(8, playerBaseX - 42 * charScale),
          y1: midY,
          width: 24 * charScale,
          outerColor: '#06b6d4',
          midColor: '#5eead4',
          coreColor: '#ffffff',
          life: 0.5,
          maxLife: 0.5,
          isAtomic: false,
        });
        s.shockwaves.push({
          x: playerBaseX + 6 * charScale,
          y: midY,
          maxRadius: 56 * charScale,
          color: '#22d3ee',
          life: 0.34,
          maxLife: 0.34,
        });
      } else if (isLegendary) {
        // Dedicated 6-skill VFX already triggered via triggerLegendaryBossAttack
      } else if (props.bossId === 'sun_wukong') {
        // Colossal enlarged Ruyi Jingu Bang slamming straight down from the sky!
        s.giantStaffSlams.push({
          x: playerBaseX + 6 * charScale,
          floorY,
          topY: -24,
          width: 26 * charScale,
          life: 0.56,
          maxLife: 0.56,
        });
        s.shockwaves.push({
          x: playerBaseX + 6 * charScale,
          y: floorY - 6 * charScale,
          maxRadius: 78 * charScale,
          color: '#fbbf24',
          life: 0.42,
          maxLife: 0.42,
        });
        s.shockwaves.push({
          x: playerBaseX + 6 * charScale,
          y: midY,
          maxRadius: 54 * charScale,
          color: '#fef08a',
          life: 0.34,
          maxLife: 0.34,
        });
      } else if (props.bossId === 'atomic_kaiju') {
        // Colossal Electric-Blue Atomic Breath tearing across the arena with plasma rings!
        s.energyBeams.push({
          x0: botBaseX - 36 * charScale,
          y0: floorY - 64 * charScale,
          x1: -20,
          y1: midY + 4 * charScale,
          width: 34 * charScale,
          outerColor: '#2563eb',
          midColor: '#38bdf8',
          coreColor: '#ffffff',
          life: 0.62,
          maxLife: 0.62,
          isAtomic: true,
        });
        s.shockwaves.push({
          x: playerBaseX + 4 * charScale,
          y: midY,
          maxRadius: 84 * charScale,
          color: '#38bdf8',
          life: 0.46,
          maxLife: 0.46,
        });
      } else if (isHighCultivator) {
        // Dedicated 9-skill VFX already triggered via triggerCultivatorHighBossAttack
      } else if (props.bossId === 'heavenly_tribulation') {
        // Jagged branching Heavenly Lightning Pillar straight down onto player's head
        const bolt = buildBranchingLightning(
          botBaseX - 8 * charScale,
          h * 0.22,
          playerBaseX,
          floorY - 8 * charScale,
          10,
          24,
        );
        s.lightnings.push({
          points: bolt.main,
          subBranches: bolt.subs,
          color: '#c084fc',
          coreColor: '#fef08a',
          width: 6.8,
          life: 0.46,
          maxLife: 0.46,
        });
      } else if (isLowCultivator) {
        // Dedicated 9-skill VFX already triggered via triggerCultivatorLowBossAttack
      } else if (props.bossId === 'steward') {
        // Dual-blade frost-blue X-Cross Slash
        s.crossSlashes.push({
          x: playerBaseX + 8 * charScale,
          y: midY,
          size: 40 * charScale,
          color: '#38bdf8',
          life: 0.34,
          maxLife: 0.34,
        });
      } else if (props.bossId === 'elder') {
        // 3 purple-gold flying swords streaking straight from Elder to Player
        for (let k = 0; k < 3; k++) {
          const sy = midY - 22 * charScale + k * 18 * charScale;
          const dx = playerBaseX - botBaseX;
          const dy = midY - sy;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const spd = 720;
          s.bossProjectiles.push({
            x: botBaseX - 18 * charScale - k * 12,
            y: sy,
            vx: (dx / dist) * spd,
            vy: (dy / dist) * spd,
            angle: Math.atan2(dy, dx),
            color: k === 1 ? '#fde047' : '#c084fc',
            life: 0.36,
            maxLife: 0.36,
          });
        }
      } else if (props.bossId === 'demon_lord') {
        // Huge crimson-black crescent demon slash
        s.inkSlashes.push({
          cx: playerBaseX + 16 * charScale,
          cy: midY,
          radius: 54 * charScale,
          startAngle: Math.PI - 1.45,
          endAngle: Math.PI + 1.25,
          outerInk: '#1c030a',
          qiGlow: '#e11d48',
          coreColor: '#fecdd3',
          thickness: 15,
          life: 0.34,
          maxLife: 0.34,
        });
      } else if (props.bossId === 'core_disciple') {
        // Blazing Golden Core Sword Qi arc
        s.inkSlashes.push({
          cx: playerBaseX + 14 * charScale,
          cy: midY,
          radius: 46 * charScale,
          startAngle: Math.PI - 1.35,
          endAngle: Math.PI + 1.15,
          outerInk: '#451a03',
          qiGlow: '#f59e0b',
          coreColor: '#fef9c3',
          thickness: 12,
          life: 0.3,
          maxLife: 0.3,
        });
      } else {
        // Outer Disciple basic pale-cyan slash
        s.inkSlashes.push({
          cx: playerBaseX + 14 * charScale,
          cy: midY,
          radius: 38 * charScale,
          startAngle: Math.PI - 1.2,
          endAngle: Math.PI + 1.0,
          outerInk: '#064e3b',
          qiGlow: '#34d399',
          coreColor: '#ecfdf5',
          thickness: 9,
          life: 0.25,
          maxLife: 0.25,
        });
      }

      spawnQiSparks(
        playerBaseX + 10 * charScale,
        midY,
        lowCultivatorResult
          ? [...lowCultivatorResult.sparkColors]
          : [palette.qiGlow, '#fca5a5', '#99f6e4', '#ffffff'],
        18,
        155,
      );

      s.callouts.push({
        x: playerBaseX + 4,
        y: midY - 38 * charScale,
        vy: -36,
        text:
          action.type === 'player_miss'
            ? `PHÁ HỘ THỂ -${action.damage}`
            : `-${action.damage}`,
        color: '#fca5a5',
        glowColor: '#be123c',
        life: 0.94,
        maxLife: 0.94,
        scale: 1.06,
      });
    }
  }, [props.lastAction, props.combo, props.bossId, props.heroId]);

  // =========================================================================
  // 60FPS PURE HTML5 2D CANVAS RENDER LOOP
  // =========================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 640;
    let height = 200;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Pre-rendered radial glow stamp cache (created once — zero runtime shadowBlur cost)
    const glowStamps = new Map<string, HTMLCanvasElement>();
    const getGlowStamp = (color: string): HTMLCanvasElement => {
      const cached = glowStamps.get(color);
      if (cached) return cached;
      const size = 64;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (octx) {
        const g = octx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, color);
        g.addColorStop(0.32, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        octx.fillStyle = g;
        octx.fillRect(0, 0, size, size);
      }
      glowStamps.set(color, off);
      return off;
    };

    const stampGlow = (x: number, y: number, radius: number, color: string, alpha = 0.55) => {
      if (radius <= 0.5 || alpha <= 0.01) return;
      const stamp = getGlowStamp(color);
      const prevAlpha = ctx.globalAlpha;
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * alpha;
      ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2);
      ctx.globalCompositeOperation = prevComp;
      ctx.globalAlpha = prevAlpha;
    };

    const strokeGlowPath = (glowColor: string, glowWidth: number, glowAlpha = 0.42) => {
      const prevAlpha = ctx.globalAlpha;
      const prevComp = ctx.globalCompositeOperation;
      const prevStroke = ctx.strokeStyle;
      const prevWidth = ctx.lineWidth;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * glowAlpha;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = glowWidth;
      ctx.stroke();
      ctx.globalCompositeOperation = prevComp;
      ctx.globalAlpha = prevAlpha;
      ctx.strokeStyle = prevStroke;
      ctx.lineWidth = prevWidth;
    };

    const strokeTextWithHalo = (
      text: string,
      x: number,
      y: number,
      glowColor: string,
      coreOutlineWidth: number,
      haloAlpha = 0.45,
    ) => {
      const prevAlpha = ctx.globalAlpha;
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * haloAlpha;
      ctx.lineWidth = coreOutlineWidth + 5;
      ctx.strokeStyle = glowColor;
      ctx.strokeText(text, x, y);
      ctx.globalCompositeOperation = prevComp;
      ctx.globalAlpha = prevAlpha;
      ctx.lineWidth = coreOutlineWidth;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.strokeText(text, x, y);
    };

    const seedEnvironment = (w: number, h: number) => {
      const s = animRef.current;
      s.qiMotes = Array.from({ length: 14 }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 9,
        vy: -(8 + Math.random() * 18),
        radius: 1.1 + Math.random() * 2.1,
        alpha: 0.25 + Math.random() * 0.55,
        phase: i * 0.7,
        tint: Math.random(),
      }));
      s.clouds = Array.from({ length: 5 }, (_, i) => ({
        x: (i / 5) * (w + 180) - 90,
        yFrac: i % 2 === 0 ? 0.34 + (i % 3) * 0.08 : 0.62 + (i % 2) * 0.08,
        w: 95 + (i % 3) * 48,
        h: 16 + (i % 2) * 10,
        speed: (i % 2 === 0 ? 7 : 13) + (i % 3) * 3,
        layer: (i % 2) as 0 | 1,
        seed: i * 1.37,
      }));
    };

    const syncSize = () => {
      const rawW = container.clientWidth;
      const rawH = container.clientHeight;
      if (rawW < 10 || rawH < 10) return;
      const nextW = Math.round(rawW);
      const nextH = Math.round(rawH);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

      if (
        nextW === width &&
        nextH === height &&
        nextDpr === dpr &&
        canvas.width === Math.round(nextW * nextDpr) &&
        canvas.height === Math.round(nextH * nextDpr)
      ) {
        return;
      }

      width = nextW;
      height = nextH;
      dpr = nextDpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Smooth anti-aliasing for vector chibi characters, bosses & text;
      // PixelFX sprites keep nearest-neighbor strictly scoped inside vfxSpriteEngine.
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (animRef.current.qiMotes.length === 0) {
        seedEnvironment(width, height);
      }
    };

    syncSize();
    const ro = new ResizeObserver(() => syncSize());
    ro.observe(container);
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', syncSize);

    // -----------------------------------------------------------------------
    // 1. PARALLAX INK-WASH XIANXIA STAGE
    // -----------------------------------------------------------------------
    const drawInkMountains = (
      yBase: number,
      amp: number,
      freq: number,
      phase: number,
      topColor: string,
      bottomColor: string,
    ) => {
      const grad = ctx.createLinearGradient(0, yBase - amp * 1.4, 0, height);
      grad.addColorStop(0, topColor);
      grad.addColorStop(0.75, bottomColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, height);
      const steps = 44;
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * width;
        const t = (px / width) * freq + phase;
        const ridge =
          Math.sin(t * 2.1) * amp * 0.55 +
          Math.sin(t * 4.7 + 1.4) * amp * 0.28 +
          Math.cos(t * 8.3 + 0.6) * amp * 0.14;
        ctx.lineTo(px, yBase - Math.abs(ridge) - amp * 0.12);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    };

    const drawCelestialCloud = (
      cx: number,
      cy: number,
      cw: number,
      ch: number,
      color: string,
      rimColor: string,
    ) => {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, ch * 0.48, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.28, cy + ch * 0.14, cw * 0.34, ch * 0.38, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.3, cy + ch * 0.1, cw * 0.36, ch * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Delicate upper silk cloud rim
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy - ch * 0.08, cw * 0.32, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    };

    const drawStageBackground = (
      bossId: XianxiaBossId,
      isDark: boolean,
      time: number,
      horizonY: number,
      floorY: number,
      centerX: number,
      playerBaseX: number,
      charScale: number,
      combo: number,
      distantFlash: number,
    ) => {
      const isBloodMoon = bossId === 'demon_lord';
      const isStorm = bossId === 'heavenly_tribulation';
      const isKaijuStorm = bossId === 'atomic_kaiju';

      // A. Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      if (isKaijuStorm) {
        if (isDark) {
          sky.addColorStop(0, '#070b12');
          sky.addColorStop(0.5, '#131d2d');
          sky.addColorStop(1, '#1c2633');
        } else {
          sky.addColorStop(0, '#8d99a8');
          sky.addColorStop(0.55, '#b4becb');
          sky.addColorStop(1, '#d3dae2');
        }
      } else if (isBloodMoon) {
        if (isDark) {
          sky.addColorStop(0, '#0f0206');
          sky.addColorStop(0.55, '#2b0612');
          sky.addColorStop(1, '#120309');
        } else {
          sky.addColorStop(0, '#d8b4be');
          sky.addColorStop(0.55, '#ebd5db');
          sky.addColorStop(1, '#f7ecef');
        }
      } else if (isStorm) {
        if (isDark) {
          sky.addColorStop(0, '#060312');
          sky.addColorStop(0.55, '#190c36');
          sky.addColorStop(1, '#0d0720');
        } else {
          sky.addColorStop(0, '#c6bfe0');
          sky.addColorStop(0.55, '#dcd7ef');
          sky.addColorStop(1, '#eeebf8');
        }
      } else {
        if (isDark) {
          sky.addColorStop(0, '#030816');
          sky.addColorStop(0.52, '#0b1e34');
          sky.addColorStop(1, '#0c2438');
        } else {
          sky.addColorStop(0, '#cfe4f2');
          sky.addColorStop(0.54, '#e6f1f8');
          sky.addColorStop(1, '#f4f8fb');
        }
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Distant lightning illumination in Tribulation or Godzilla Atomic Ash-Storm sky
      if ((isStorm || isKaijuStorm) && distantFlash > 0.01) {
        ctx.save();
        ctx.fillStyle = isKaijuStorm
          ? `rgba(56, 189, 248, ${distantFlash * 0.28})`
          : `rgba(216, 180, 254, ${distantFlash * 0.28})`;
        ctx.fillRect(0, 0, width, horizonY);
        ctx.strokeStyle = isKaijuStorm
          ? `rgba(224, 242, 254, ${distantFlash * 0.88})`
          : `rgba(245, 208, 254, ${distantFlash * 0.75})`;
        ctx.lineWidth = isKaijuStorm ? 2.1 : 1.4;
        ctx.beginPath();
        const fx = isKaijuStorm ? width * 0.34 : width * 0.24;
        ctx.moveTo(fx, 0);
        ctx.lineTo(fx - 14, height * 0.14);
        ctx.lineTo(fx + 8, height * 0.27);
        ctx.lineTo(fx - 10, height * 0.44);
        if (isKaijuStorm) {
          ctx.moveTo(fx + 8, height * 0.27);
          ctx.lineTo(fx + 26, height * 0.39);
        }
        strokeGlowPath(isKaijuStorm ? '#38bdf8' : '#c084fc', isKaijuStorm ? 9 : 6, 0.48);
        ctx.stroke();
        ctx.restore();
      }

      // B. Celestial Moon / Blood Moon (hidden during Tribulation & Godzilla Ash-Storm)
      if (!isStorm && !isKaijuStorm) {
        const moonX = width * 0.56;
        const moonY = height * 0.3;
        const moonR = Math.min(width, height) * 0.19;

        const halo = ctx.createRadialGradient(
          moonX,
          moonY,
          moonR * 0.6,
          moonX,
          moonY,
          moonR * 3.1,
        );
        if (isBloodMoon) {
          halo.addColorStop(0, isDark ? 'rgba(225, 29, 72, 0.52)' : 'rgba(190, 18, 60, 0.34)');
          halo.addColorStop(0.45, isDark ? 'rgba(159, 18, 57, 0.2)' : 'rgba(225, 29, 72, 0.12)');
          halo.addColorStop(1, 'rgba(0,0,0,0)');
        } else {
          halo.addColorStop(0, isDark ? 'rgba(186, 230, 253, 0.36)' : 'rgba(255, 255, 255, 0.68)');
          halo.addColorStop(0.5, isDark ? 'rgba(45, 212, 191, 0.12)' : 'rgba(125, 211, 252, 0.18)');
          halo.addColorStop(1, 'rgba(0,0,0,0)');
        }
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR * 3.1, 0, Math.PI * 2);
        ctx.fill();

        const discGrad = ctx.createRadialGradient(
          moonX - moonR * 0.2,
          moonY - moonR * 0.2,
          2,
          moonX,
          moonY,
          moonR,
        );
        if (isBloodMoon) {
          discGrad.addColorStop(0, '#fda4af');
          discGrad.addColorStop(0.55, '#be123c');
          discGrad.addColorStop(1, '#4c0519');
        } else if (isDark) {
          discGrad.addColorStop(0, '#ffffff');
          discGrad.addColorStop(0.65, '#e0f2fe');
          discGrad.addColorStop(1, '#94a3b8');
        } else {
          discGrad.addColorStop(0, '#ffffff');
          discGrad.addColorStop(0.7, '#f0f9ff');
          discGrad.addColorStop(1, '#bae6fd');
        }
        ctx.fillStyle = discGrad;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
        ctx.fill();
      }

      // C. Parallax Ink-Wash Mountains (3 Depth Layers)
      const drift = reducedMotion ? 0 : time * 0.012;
      if (isKaijuStorm) {
        drawInkMountains(
          horizonY - 12,
          height * 0.26,
          2.2,
          0.6 + drift * 0.35,
          isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(71, 85, 105, 0.3)',
          isDark ? 'rgba(15, 23, 42, 0.2)' : 'rgba(71, 85, 105, 0.06)',
        );
        drawInkMountains(
          horizonY + 4,
          height * 0.18,
          3.4,
          2.3 + drift * 0.75,
          isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(51, 65, 85, 0.42)',
          isDark ? 'rgba(2, 6, 23, 0.3)' : 'rgba(51, 65, 85, 0.1)',
        );
      } else if (isBloodMoon) {
        drawInkMountains(
          horizonY - 12,
          height * 0.24,
          2.2,
          0.4 + drift * 0.4,
          isDark ? 'rgba(76, 5, 25, 0.55)' : 'rgba(136, 19, 55, 0.2)',
          isDark ? 'rgba(24, 3, 10, 0.15)' : 'rgba(136, 19, 55, 0.03)',
        );
        drawInkMountains(
          horizonY + 2,
          height * 0.18,
          3.1,
          2.1 + drift * 0.8,
          isDark ? 'rgba(42, 4, 16, 0.8)' : 'rgba(100, 22, 46, 0.3)',
          isDark ? 'rgba(15, 2, 7, 0.25)' : 'rgba(100, 22, 46, 0.06)',
        );
      } else if (isStorm) {
        drawInkMountains(
          horizonY - 12,
          height * 0.24,
          2.3,
          0.7 + drift * 0.4,
          isDark ? 'rgba(59, 7, 100, 0.55)' : 'rgba(88, 28, 135, 0.2)',
          isDark ? 'rgba(15, 5, 32, 0.15)' : 'rgba(88, 28, 135, 0.04)',
        );
        drawInkMountains(
          horizonY + 2,
          height * 0.17,
          3.3,
          2.5 + drift * 0.8,
          isDark ? 'rgba(30, 12, 62, 0.82)' : 'rgba(76, 29, 149, 0.3)',
          isDark ? 'rgba(10, 5, 24, 0.25)' : 'rgba(76, 29, 149, 0.06)',
        );
      } else {
        drawInkMountains(
          horizonY - 16,
          height * 0.26,
          2.1,
          0.3 + drift * 0.35,
          isDark ? 'rgba(30, 58, 90, 0.48)' : 'rgba(71, 108, 136, 0.22)',
          isDark ? 'rgba(12, 30, 52, 0.1)' : 'rgba(71, 108, 136, 0.02)',
        );
        drawInkMountains(
          horizonY - 2,
          height * 0.19,
          2.9,
          1.9 + drift * 0.7,
          isDark ? 'rgba(15, 39, 64, 0.74)' : 'rgba(51, 86, 114, 0.32)',
          isDark ? 'rgba(8, 22, 40, 0.18)' : 'rgba(51, 86, 114, 0.05)',
        );
        drawInkMountains(
          horizonY + 12,
          height * 0.12,
          4.1,
          4.2 + drift,
          isDark ? 'rgba(9, 25, 44, 0.86)' : 'rgba(30, 58, 84, 0.36)',
          isDark ? 'rgba(4, 12, 24, 0.25)' : 'rgba(30, 58, 84, 0.08)',
        );
      }

      // D. Drifting Celestial Clouds (between peaks and platform)
      const s = animRef.current;
      const cloudFillFar = isBloodMoon
        ? isDark
          ? 'rgba(136, 19, 55, 0.22)'
          : 'rgba(255, 241, 242, 0.55)'
        : isStorm
          ? isDark
            ? 'rgba(88, 28, 135, 0.24)'
            : 'rgba(243, 232, 255, 0.52)'
          : isDark
            ? 'rgba(148, 196, 224, 0.13)'
            : 'rgba(255, 255, 255, 0.65)';
      const cloudRim = isDark
        ? 'rgba(226, 242, 255, 0.18)'
        : 'rgba(255, 255, 255, 0.85)';

      for (const c of s.clouds) {
        drawCelestialCloud(
          c.x,
          c.yFrac * height,
          c.w,
          c.h,
          cloudFillFar,
          cloudRim,
        );
      }

      // E. Floating Ancient Stone Lôi Đài (Carved Jade-Stone Bagua Platform)
      const platRx = Math.min(width * 0.48, Math.max(width * 0.43, 210));
      const platRy = Math.max(22, height * 0.145);
      const platCy = floorY + 2;

      // Cloud bed mist beneath platform
      const mistGrad = ctx.createRadialGradient(
        centerX,
        platCy + platRy * 0.4,
        platRx * 0.15,
        centerX,
        platCy + platRy * 0.4,
        platRx * 1.18,
      );
      mistGrad.addColorStop(
        0,
        isDark ? 'rgba(45, 212, 191, 0.18)' : 'rgba(255, 255, 255, 0.78)',
      );
      mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mistGrad;
      ctx.beginPath();
      ctx.ellipse(centerX, platCy + platRy * 0.45, platRx * 1.18, platRy * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone slab underside cliff/bevel
      ctx.save();
      const sideGrad = ctx.createLinearGradient(0, platCy, 0, platCy + platRy + 16);
      sideGrad.addColorStop(0, isDark ? '#1e293b' : '#94a3b8');
      sideGrad.addColorStop(1, isDark ? '#020617' : '#475569');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.ellipse(centerX, platCy + 8, platRx, platRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Top jade-stone arena surface
      const topGrad = ctx.createRadialGradient(
        centerX,
        platCy - platRy * 0.2,
        10,
        centerX,
        platCy,
        platRx,
      );
      if (isBloodMoon) {
        topGrad.addColorStop(0, isDark ? '#2a1624' : '#e2d5dc');
        topGrad.addColorStop(1, isDark ? '#110812' : '#b8a5b0');
      } else if (isStorm) {
        topGrad.addColorStop(0, isDark ? '#1f1938' : '#dcd8ec');
        topGrad.addColorStop(1, isDark ? '#0e0b22' : '#b5afd0');
      } else {
        topGrad.addColorStop(0, isDark ? '#162c3f' : '#e2eff5');
        topGrad.addColorStop(1, isDark ? '#0b1829' : '#b8cfdc');
      }
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.ellipse(centerX, platCy, platRx, platRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous carved rim
      const runeColor = isBloodMoon
        ? 'rgba(244, 63, 94, 0.42)'
        : isStorm
          ? 'rgba(192, 132, 252, 0.45)'
          : isDark
            ? 'rgba(45, 212, 191, 0.44)'
            : 'rgba(14, 116, 144, 0.38)';
      ctx.strokeStyle = runeColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Perspective Bagua Octagon & Radial Carved Lines on Stone Surface
      ctx.save();
      ctx.translate(centerX, platCy);
      ctx.scale(1, platRy / platRx);
      ctx.strokeStyle = runeColor;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.2;

      // Outer & inner carved circles
      ctx.beginPath();
      ctx.arc(0, 0, platRx * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, platRx * 0.56, 0, Math.PI * 2);
      ctx.stroke();

      // Octagonal Bagua frame & 8 spoke lines
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8 + Math.PI / 8;
        const ox = Math.cos(ang) * platRx * 0.86;
        const oy = Math.sin(ang) * platRx * 0.86;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      ctx.closePath();
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * platRx * 0.56, Math.sin(ang) * platRx * 0.56);
        ctx.lineTo(Math.cos(ang) * platRx * 0.86, Math.sin(ang) * platRx * 0.86);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // F. Rotating √3 Formation Seal beneath the Player's feet
      ctx.save();
      ctx.translate(playerBaseX, floorY + 2);
      ctx.scale(1, 0.28);
      const sealRadius = 38 * charScale;
      const sealAlpha = Math.min(0.85, 0.34 + combo * 0.08);
      const sealStroke = combo >= 5 ? '#fde047' : '#2dd4bf';
      ctx.strokeStyle = sealStroke;
      ctx.globalAlpha = sealAlpha;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = sealStroke;
      ctx.shadowBlur = 0;

      ctx.save();
      ctx.rotate(reducedMotion ? 0 : time * 0.75);
      ctx.beginPath();
      ctx.arc(0, 0, sealRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, sealRadius * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 6 formation points
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sealRadius * 0.78, Math.sin(a) * sealRadius * 0.78);
        ctx.lineTo(Math.cos(a) * sealRadius, Math.sin(a) * sealRadius);
        ctx.stroke();
      }
      ctx.restore();

      // Inscribed √3 emblem
      ctx.font = `900 ${Math.round(18 * charScale)}px ui-serif, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = sealStroke;
      ctx.fillText('√3', 0, 1);
      ctx.restore();
    };

    // -----------------------------------------------------------------------
    // 2. PLAYER CHARACTER — KIẾM TU CĂN 3 (CHIBI-ANIME CULTIVATOR)
    // -----------------------------------------------------------------------
    const drawPlayerCultivator = (opts: {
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
      ghostAlpha?: number;
      ghostColor?: string;
    }) => {
      const {
        x,
        floorY,
        jumpY,
        scale,
        time,
        lean,
        swing,
        flashAlpha,
        auraIntensity,
        combo,
        defeatedProg,
        ghostAlpha,
        ghostColor,
      } = opts;
      const isGhost = ghostAlpha !== undefined;
      const breath = reducedMotion ? 0 : Math.sin(time * 3.8);
      const bobY = breath * 2.2 * scale;
      const windWave = reducedMotion ? 0 : Math.sin(time * 5.6);

      ctx.save();
      ctx.translate(x, floorY + jumpY);

      // Soft contact shadow stays on floor
      if (!isGhost) {
        ctx.save();
        ctx.translate(0, -jumpY);
        const shScale = Math.max(0.45, 1 + jumpY / 110);
        const shGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * scale * shScale);
        shGrad.addColorStop(0, isDarkRef.current ? 'rgba(2, 6, 23, 0.72)' : 'rgba(15, 23, 42, 0.28)');
        shGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(0, 1, 26 * scale * shScale, 6 * scale * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (isGhost) {
        ctx.globalAlpha = ghostAlpha;
      }

      ctx.scale(scale, scale);

      if (defeatedProg > 0) {
        ctx.translate(-defeatedProg * 14, defeatedProg * 12);
        ctx.rotate(-defeatedProg * 1.15);
        ctx.globalAlpha *= Math.max(0.28, 1 - defeatedProg * 0.6);
      }

      // Spirit Qi Aura glow around cultivator
      if (!isGhost && (auraIntensity > 0.05 || combo >= 3)) {
        const aRad = 44 + auraIntensity * 14;
        const aGrad = ctx.createRadialGradient(0, -32, 6, 0, -32, aRad);
        const col = combo >= 5 ? 'rgba(253, 224, 71,' : 'rgba(45, 212, 191,';
        aGrad.addColorStop(0, `${col}${0.32 + auraIntensity * 0.3})`);
        aGrad.addColorStop(1, `${col}0)`);
        ctx.fillStyle = aGrad;
        ctx.beginPath();
        ctx.arc(0, -32, aRad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hovering Spirit Flying Sword behind shoulder when combo >= 2
      if (!isGhost && combo >= 2 && defeatedProg < 0.4) {
        const drawHoverSword = (ox: number, oy: number, phaseOff: number, gold: boolean) => {
          const hy = oy + Math.sin(time * 4.8 + phaseOff) * 4.5;
          ctx.save();
          ctx.translate(ox, hy);
          ctx.rotate(-0.42 + Math.sin(time * 3.2 + phaseOff) * 0.09);
          ctx.shadowColor = gold ? '#fde047' : '#2dd4bf';
          ctx.shadowBlur = 0;
          // Blade
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, -17);
          ctx.lineTo(2.4, -3);
          ctx.lineTo(0, 1);
          ctx.lineTo(-2.4, -3);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = gold ? '#f59e0b' : '#2dd4bf';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          // Guard & Hilt
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-4.5, -2.5, 9, 2);
          ctx.fillStyle = '#0f766e';
          ctx.fillRect(-1.2, -0.5, 2.4, 6);
          ctx.restore();
        };
        drawHoverSword(-24, -44, 0, combo >= 5);
        if (combo >= 5) {
          drawHoverSword(-31, -28, 2.1, true);
        }
      }

      ctx.save();
      ctx.translate(0, bobY);
      ctx.rotate(lean);

      const robeWhite = isGhost
        ? ghostColor ?? '#5eead4'
        : flashAlpha > 0.1
          ? '#fecaca'
          : '#f8fafc';
      const robeJade = isGhost
        ? ghostColor ?? '#2dd4bf'
        : flashAlpha > 0.1
          ? '#f87171'
          : '#0d9488';
      const robePaleJade = isGhost ? ghostColor ?? '#99f6e4' : '#99f6e4';
      const outline = '#0f172a';

      // --- Fluttering Silk Hair Ribbons (behind head & back) ---
      ctx.save();
      ctx.strokeStyle = isGhost ? ghostColor ?? '#2dd4bf' : '#2dd4bf';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        ctx.moveTo(-4, -55);
        ctx.quadraticCurveTo(
          -18 - r * 5,
          -52 + windWave * (4 + r * 2),
          -28 - r * 6,
          -40 + Math.cos(time * 5.2 + r) * 5,
        );
        ctx.stroke();
      }
      ctx.restore();

      // --- Flowing Back Robe Hem (undulating sine wave) ---
      ctx.fillStyle = robeJade;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10, -24);
      ctx.quadraticCurveTo(-18 + windWave * 2.5, -10, -16 + windWave * 3.5, -1);
      ctx.lineTo(10, -2);
      ctx.quadraticCurveTo(13, -12, 9, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // --- Boots / Lower Stance ---
      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, -9, -7, 6.5, 7, 2.5);
      ctx.fill();
      drawRoundedRect(ctx, 2.5, -7, 6.5, 7, 2.5);
      ctx.fill();

      // --- Main Layered White-Jade Daoist Robe ---
      ctx.fillStyle = robeWhite;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-9.5, -34);
      ctx.lineTo(9.5, -34);
      ctx.quadraticCurveTo(14, -18, 12 + windWave * 2, -4);
      ctx.quadraticCurveTo(0, -1.5, -12 + windWave * 2.4, -4.5);
      ctx.quadraticCurveTo(-14, -18, -9.5, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crossed Immortal Lapel & Jade-Gold Sash
      ctx.strokeStyle = robeJade;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5, -33.5);
      ctx.lineTo(5.5, -21);
      ctx.moveTo(5.5, -33.5);
      ctx.lineTo(-2.5, -24);
      ctx.stroke();

      ctx.fillStyle = robeJade;
      drawRoundedRect(ctx, -10.5, -23.5, 21, 4.6, 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-2.8, -23.5, 5.6, 4.6);

      // Hanging Jade Waist Tassel
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.quadraticCurveTo(windWave * 3, -12, windWave * 4.5, -6);
      ctx.stroke();

      // --- Back Wide Sleeve ---
      ctx.fillStyle = robePaleJade;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-8, -32);
      ctx.quadraticCurveTo(-19, -24 + windWave * 2, -16, -15 + windWave * 2.5);
      ctx.lineTo(-7, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // --- Chibi-Anime Cultivator Head & High Topknot ---
      ctx.save();
      ctx.translate(0, -45);

      // Back hair silhouette
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(-1, -1, 13.8, 13.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // High Topknot (Búi Tóc Cao) + Jade Hairpin
      ctx.beginPath();
      ctx.ellipse(-2, -15.5, 5.6, 4.8, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-10, -16);
      ctx.lineTo(6.5, -14.8);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(-2, -12.5, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Face
      ctx.fillStyle = isGhost ? ghostColor ?? '#ccfbf1' : '#fff1e6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(2, 1.5, 10.6, 10.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Swept anime bangs
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-9.5, -3);
      ctx.quadraticCurveTo(-2, -12.5, 12.2, -4.5);
      ctx.lineTo(9.5, -0.5);
      ctx.lineTo(5.5, -4.5);
      ctx.lineTo(2, 0.5);
      ctx.lineTo(-2.5, -4);
      ctx.lineTo(-7, 1.5);
      ctx.closePath();
      ctx.fill();

      // Expressive Cyan Spirit-Qi Eyes
      if (!isGhost) {
        ctx.save();
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.ellipse(3.2, 2.2, 1.9, 2.5, 0, 0, Math.PI * 2);
        ctx.ellipse(9.4, 2.0, 1.7, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(3.8, 1.2, 0.85, 0, Math.PI * 2);
        ctx.arc(9.9, 1.0, 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // --- Front Wide Sleeve + Thanh Liên Kiếm (Blue Lotus Sword) ---
      ctx.save();
      ctx.translate(7.5, -28);
      const swordArmRot = -0.35 + breath * 0.05 - swing * 2.05;
      ctx.rotate(swordArmRot);

      // Wide flowing front sleeve
      ctx.fillStyle = robeWhite;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(9, 2);
      ctx.quadraticCurveTo(6, 12 + windWave * 1.5, -3, 10 + windWave * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Jade-trim cuff
      ctx.strokeStyle = robeJade;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(7.5, 1.5);
      ctx.lineTo(5.5, 9.5);
      ctx.stroke();

      // Thanh Liên Kiếm (White core, Luminous Jade-Cyan Edge, Lotus Guard)
      ctx.translate(9, 4);
      ctx.rotate(0.75);

      // Pommel & Hilt
      ctx.fillStyle = '#0f766e';
      drawRoundedRect(ctx, -1.6, 0, 3.2, 8.5, 1.2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 9.2, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Blue Lotus Crossguard
      ctx.fillStyle = '#2dd4bf';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-6.5, 0.5);
      ctx.quadraticCurveTo(0, -3.5, 6.5, 0.5);
      ctx.quadraticCurveTo(0, 2.5, -6.5, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing Sword Blade (2-pass additive halo + crisp white core)
      const bladeLen = 40;
      const bladeGlowColor = combo >= 5 ? '#fde047' : '#2dd4bf';
      ctx.save();
      stampGlow(0, -bladeLen * 0.55, 16, bladeGlowColor, 0.32);
      ctx.fillStyle = bladeGlowColor;
      ctx.beginPath();
      ctx.moveTo(-4.6, -1);
      ctx.lineTo(-3.1, -bladeLen);
      ctx.lineTo(0, -bladeLen - 10);
      ctx.lineTo(3.1, -bladeLen);
      ctx.lineTo(4.6, -1);
      ctx.closePath();
      ctx.globalAlpha = 0.38;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.moveTo(-3.2, -1);
      ctx.lineTo(-2.1, -bladeLen);
      ctx.lineTo(0, -bladeLen - 8);
      ctx.lineTo(2.1, -bladeLen);
      ctx.lineTo(3.2, -1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-1.5, -1);
      ctx.lineTo(-1, -bladeLen);
      ctx.lineTo(0, -bladeLen - 5.5);
      ctx.lineTo(1, -bladeLen);
      ctx.lineTo(1.5, -1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end sword arm
      ctx.restore(); // end lean/bob
      ctx.restore(); // end player root
    };

    // -----------------------------------------------------------------------
    // 3. SIX BESPOKE CULTIVATION BOSSES + GATHERING-QI TELEGRAPH
    // -----------------------------------------------------------------------
    const drawGatheringQiTelegraph = (
      x: number,
      y: number,
      radius: number,
      progress: number,
      themeColor: string,
      time: number,
    ) => {
      if (progress <= 0.04) return;
      const p = Math.max(0, Math.min(1, progress));
      const urgent = p >= 0.72;
      const ringCol = urgent ? '#f43f5e' : themeColor;

      ctx.save();
      ctx.translate(x, y);

      // Subtle background seal track
      ctx.strokeStyle = isDarkRef.current
        ? 'rgba(255,255,255,0.12)'
        : 'rgba(15,23,42,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Filling progress Qi arc (2-pass additive glow)
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = urgent ? 3.2 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      strokeGlowPath(ringCol, urgent ? 9 : 6.5, urgent ? 0.52 : 0.36);
      ctx.stroke();

      // Converging qi sparks pulled into weapon as progress -> 1
      if (!reducedMotion && p > 0.25) {
        const count = urgent ? 6 : 3;
        ctx.fillStyle = urgent ? '#fef08a' : themeColor;
        for (let i = 0; i < count; i++) {
          const ang = time * 3.5 + (i * Math.PI * 2) / count;
          const dist = radius * (1.25 - ((time * 1.4 + i * 0.3) % 1) * 0.9);
          ctx.globalAlpha = 0.35 + p * 0.55;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const drawTribulationCloudBoss = (opts: {
      x: number;
      y: number;
      scale: number;
      time: number;
      attackProgress: number;
      flashAlpha: number;
      defeatedProg: number;
    }) => {
      const { x, y, scale, time, attackProgress, flashAlpha, defeatedProg } = opts;
      const p = Math.max(0, Math.min(1, attackProgress));

      ctx.save();
      ctx.translate(x, y);
      if (defeatedProg > 0) {
        ctx.globalAlpha = Math.max(0.18, 1 - defeatedProg * 0.75);
        ctx.scale(1 + defeatedProg * 0.2, Math.max(0.3, 1 - defeatedProg * 0.5));
      }
      ctx.scale(scale, scale);

      // Outer violet-gold storm halo
      const haloR = 64 + p * 18;
      const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, haloR);
      halo.addColorStop(0, `rgba(192, 132, 252, ${0.38 + p * 0.42})`);
      halo.addColorStop(0.55, `rgba(126, 34, 206, ${0.22 + p * 0.2})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 3 Swirling Multi-Tiered Storm Cloud Rings (Cửu Trọng Lôi Vân)
      const tiers = [
        { oy: -18, rx: 56, ry: 17, col: flashAlpha > 0.1 ? '#f5d0fe' : '#2e1065' },
        { oy: -4, rx: 46, ry: 16, col: flashAlpha > 0.1 ? '#e9d5ff' : '#3b0764' },
        { oy: 10, rx: 32, ry: 12, col: flashAlpha > 0.1 ? '#ffffff' : '#581c87' },
      ];
      tiers.forEach((tier, idx) => {
        const sway = reducedMotion ? 0 : Math.sin(time * (2.6 + idx * 0.7) + idx) * 4;
        ctx.fillStyle = tier.col;
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(sway, tier.oy, tier.rx, tier.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Cloud billows
        for (let b = -2; b <= 2; b++) {
          const bx = sway + b * (tier.rx * 0.34);
          const by = tier.oy + Math.cos(time * 2.8 + b + idx) * 2.5;
          ctx.beginPath();
          ctx.arc(bx, by, tier.ry * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Swirling Heavenly Tribulation Vortex Eye at center
      ctx.save();
      ctx.rotate(reducedMotion ? 0 : time * (1.8 + p * 4.2));
      ctx.strokeStyle = p > 0.7 ? '#fef08a' : '#d8b4fe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 4, 15, 0, Math.PI * 1.6);
      strokeGlowPath('#c084fc', 7.5, 0.44);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 4, 9, Math.PI * 0.5, Math.PI * 2.1);
      ctx.stroke();
      ctx.restore();

      // Crackling purple-gold electric arcs intensifying with bossAttackProgress
      const arcCount = 2 + Math.floor(p * 6);
      ctx.save();
      stampGlow(0, 4, 24 + p * 14, '#e879f9', 0.25 + p * 0.22);
      for (let i = 0; i < arcCount; i++) {
        const seed = Math.floor(time * 16) + i * 17;
        const a1 = ((seed * 37) % 360) * (Math.PI / 180);
        const r1 = 14 + ((seed * 13) % 28);
        const sx = Math.cos(a1) * r1 * 1.4;
        const sy = Math.sin(a1) * r1 * 0.55;
        const ex = sx + (((seed * 29) % 30) - 15);
        const ey = sy + 12 + ((seed * 19) % 16);
        ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#e879f9';
        ctx.lineWidth = 1.4 + p * 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo((sx + ex) / 2 + (((seed * 7) % 12) - 6), (sy + ey) / 2);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();

      // Telegraph ring around Tribulation core
      drawGatheringQiTelegraph(x, y + 4 * scale, 48 * scale, p, '#c084fc', time);
    };

    const drawHumanoidBoss = (opts: {
      bossId: Exclude<XianxiaBossId, 'heavenly_tribulation'>;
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
    }) => {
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
      } = opts;
      const palette = BOSS_PALETTES[bossId];
      const breath = reducedMotion ? 0 : Math.sin(time * 4.0 + 1.3);
      const bobY = breath * 2.3 * scale;
      const windWave = reducedMotion ? 0 : Math.sin(time * 5.2 + 0.8);
      const chargeGlow = Math.max(auraIntensity, attackProgress > 0.5 ? (attackProgress - 0.5) * 1.8 : 0);

      // Subtle Gathering-Qi Telegraph Ring behind Boss
      if (defeatedProg === 0) {
        drawGatheringQiTelegraph(
          x,
          floorY - 34 * scale,
          44 * scale,
          attackProgress,
          palette.qiGlow,
          time,
        );
      }

      ctx.save();
      ctx.translate(x, floorY);

      // Contact shadow
      const shGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * scale);
      shGrad.addColorStop(0, isDarkRef.current ? 'rgba(2, 6, 23, 0.78)' : 'rgba(15, 23, 42, 0.32)');
      shGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(0, 1, 28 * scale, 6.2 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(-scale, scale); // Mirror horizontally so Boss faces LEFT cleanly

      if (defeatedProg > 0) {
        ctx.translate(-defeatedProg * 14, defeatedProg * 12);
        ctx.rotate(-defeatedProg * 1.15);
        ctx.globalAlpha = Math.max(0.28, 1 - defeatedProg * 0.6);
      }

      // --- BOSS-SPECIFIC BACK AURA / FLOATING ARTIFACTS ---
      if (bossId === 'core_disciple' && defeatedProg < 0.5) {
        // Rotating Golden Core Halo with glowing rune beads behind back
        ctx.save();
        ctx.translate(-4, -36);
        ctx.rotate(reducedMotion ? 0 : time * 0.9);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (bossId === 'elder' && defeatedProg < 0.5) {
        // 3 Hovering Purple-Gold Flying Swords orbiting behind Elder's back
        for (let i = 0; i < 3; i++) {
          const ang = (reducedMotion ? 0 : time * 1.9) + (i * Math.PI * 2) / 3;
          const sx = -14 + Math.cos(ang) * 16;
          const sy = -38 + Math.sin(ang) * 14;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(-0.55 + Math.cos(ang) * 0.18);
          ctx.shadowColor = '#c084fc';
          ctx.shadowBlur = 0;
          ctx.fillStyle = i === 1 ? '#fef08a' : '#e9d5ff';
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(2.4, -2);
          ctx.lineTo(0, 2);
          ctx.lineTo(-2.4, -2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-4, -2, 8, 2);
          ctx.restore();
        }
      } else if (bossId === 'demon_lord' && defeatedProg < 0.5) {
        // Swirling Crimson-Black Demonic Miasma flames rising around Ma Tôn
        ctx.save();
        for (let i = 0; i < 9; i++) {
          const ph = time * 4.8 + i * 0.95;
          const fx = Math.sin(ph * 1.1 + i) * 22;
          const fy = -6 - ((ph * 14) % 52);
          const fr = (6 + (i % 3) * 3) * (1 - Math.abs(fy) / 62);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(225, 29, 72, 0.42)' : 'rgba(15, 2, 8, 0.62)';
          ctx.beginPath();
          ctx.arc(fx, fy, Math.max(1.5, fr), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(0, bobY);
      ctx.rotate(-lean);

      const hitWhite = flashAlpha > 0.1;
      const robeMain = hitWhite ? '#ffffff' : palette.primary;
      const robeTrim = hitWhite ? '#fde047' : palette.secondary;
      const outline = '#020617';

      // --- Boots ---
      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, -9, -7, 6.5, 7, 2.5);
      ctx.fill();
      drawRoundedRect(ctx, 2.5, -7, 6.5, 7, 2.5);
      ctx.fill();

      // --- Robe Body (Custom Tailoring per Boss) ---
      ctx.fillStyle = robeMain;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-10, -35);
      ctx.lineTo(10, -35);
      if (bossId === 'demon_lord') {
        // Tattered billowing Demon Lord hem
        ctx.lineTo(16 + windWave * 3, -3);
        ctx.lineTo(9, -8);
        ctx.lineTo(4, -2);
        ctx.lineTo(-2, -9);
        ctx.lineTo(-9, -2);
        ctx.lineTo(-16 + windWave * 3, -5);
      } else {
        ctx.quadraticCurveTo(14.5, -18, 12.5 + windWave * 2, -4);
        ctx.quadraticCurveTo(0, -1.5, -12.5 + windWave * 2.2, -4.5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lapels, Trim & Belt
      ctx.strokeStyle = robeTrim;
      ctx.lineWidth = bossId === 'core_disciple' || bossId === 'elder' ? 2.6 : 2;
      ctx.beginPath();
      ctx.moveTo(-5.5, -34);
      ctx.lineTo(5.5, -21);
      ctx.moveTo(5.5, -34);
      ctx.lineTo(-2.5, -24);
      ctx.stroke();

      ctx.fillStyle = robeTrim;
      drawRoundedRect(ctx, -11, -23.5, 22, 4.5, 2);
      ctx.fill();

      // Steward Jade-Blue Armored Pauldrons (Giáp vai lam ngọc)
      if (bossId === 'steward') {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(-10.5, -32, 6.2, 4.2, -0.35, 0, Math.PI * 2);
        ctx.ellipse(10.5, -32, 6.2, 4.2, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Steward Back Off-hand Twin Frost Sword
      if (bossId === 'steward') {
        ctx.save();
        ctx.translate(-9, -27);
        ctx.rotate(0.65 - swing * 1.5);
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(-1.5, -30);
        ctx.lineTo(0, -36);
        ctx.lineTo(1.5, -30);
        ctx.lineTo(2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // --- Head, Hair, Crown & Face (Unique per Boss) ---
      ctx.save();
      ctx.translate(0, -45.5);

      const hairColor =
        bossId === 'elder'
          ? '#e2e8f0'
          : bossId === 'demon_lord'
            ? '#090306'
            : '#0f172a';

      // Hair back / Ponytail / Long Elder Hair
      ctx.fillStyle = hairColor;
      if (bossId === 'outer_disciple') {
        // Dynamic tied ponytail swaying behind head
        ctx.beginPath();
        ctx.moveTo(-8, -6);
        ctx.quadraticCurveTo(-22, -4 + windWave * 4, -25, 10 + windWave * 5);
        ctx.quadraticCurveTo(-15, 7, -8, -1);
        ctx.closePath();
        ctx.fill();
      } else if (bossId === 'elder') {
        // Long flowing silver sage hair
        ctx.beginPath();
        ctx.moveTo(-10, -4);
        ctx.quadraticCurveTo(-22 + windWave * 3, 12, -16 + windWave * 4, 28);
        ctx.lineTo(-4, 20);
        ctx.closePath();
        ctx.fill();
      }

      ctx.beginPath();
      ctx.ellipse(-1, -1, 13.8, 13.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Headgear per Boss
      if (bossId === 'steward') {
        // Taoist Magistrate Crown (Mũ quan đạo sĩ)
        ctx.fillStyle = '#0c4a6e';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.2;
        drawRoundedRect(ctx, -7, -20.5, 14, 9, 2.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, -16, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (bossId === 'core_disciple') {
        // Golden Immortal Hair Crown
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.lineTo(-4, -20);
        ctx.lineTo(0, -16.5);
        ctx.lineTo(4, -20);
        ctx.lineTo(6, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (bossId === 'elder') {
        // Daoist Purple-Gold Topknot Crown
        ctx.fillStyle = '#7c3aed';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        drawRoundedRect(ctx, -5.5, -19.5, 11, 7.5, 2.5);
        ctx.fill();
        ctx.stroke();
      } else if (bossId === 'demon_lord') {
        // Swept Demonic Crimson-Obsidian Horns & Crown
        ctx.fillStyle = '#9f1239';
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-5, -10);
        ctx.quadraticCurveTo(-16, -18, -12, -28);
        ctx.quadraticCurveTo(-8, -19, -1, -12);
        ctx.moveTo(4, -10);
        ctx.quadraticCurveTo(15, -18, 12, -28);
        ctx.quadraticCurveTo(8, -19, 1, -12);
        ctx.fill();
        ctx.stroke();
      }

      // Face
      ctx.fillStyle =
        bossId === 'demon_lord' ? '#e5d4da' : '#fff1e6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(2, 1.5, 10.6, 10.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bangs
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      ctx.moveTo(-9.5, -3);
      ctx.quadraticCurveTo(-2, -12.5, 12.2, -4.5);
      ctx.lineTo(8.5, -1);
      ctx.lineTo(4.5, -4.5);
      ctx.lineTo(0.5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.closePath();
      ctx.fill();

      // Elder's Long Silver Beard (Râu bạc bay dài)
      if (bossId === 'elder') {
        ctx.fillStyle = '#f1f5f9';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, 8.5);
        ctx.quadraticCurveTo(6 + windWave * 2, 16, 2 + windWave * 3.5, 24);
        ctx.quadraticCurveTo(10 + windWave * 2, 17, 10, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Glowing Boss Eyes
      ctx.save();
      const eyeColor =
        bossId === 'demon_lord'
          ? '#ff1744'
          : bossId === 'core_disciple'
            ? '#d97706'
            : bossId === 'elder'
              ? '#9333ea'
              : '#0369a1';
      stampGlow(6.2, 2.1, 7.5, eyeColor, 0.55);
      ctx.fillStyle = eyeColor;
      if (bossId === 'demon_lord') {
        // Fierce glowing blood-red eyes
        ctx.beginPath();
        ctx.moveTo(1, 0.5);
        ctx.lineTo(5.6, 2.2);
        ctx.lineTo(1.8, 3.6);
        ctx.closePath();
        ctx.moveTo(11, 0.2);
        ctx.lineTo(7.2, 2.2);
        ctx.lineTo(10.6, 3.5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(3.2, 2.2, 1.8, 2.3, 0, 0, Math.PI * 2);
        ctx.ellipse(9.2, 2.0, 1.6, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore(); // end head

      // --- Front Weapon Arm + Boss Weapon (Glows brighter as attackProgress -> 1) ---
      ctx.save();
      ctx.translate(8, -28);
      ctx.rotate(-0.38 + breath * 0.05 - swing * 2.1);

      // Front Sleeve
      ctx.fillStyle = robeMain;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(9, 2);
      ctx.lineTo(5, 10);
      ctx.lineTo(-3, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.translate(9, 4);
      ctx.rotate(0.76);

      // Hilt
      ctx.fillStyle = robeTrim;
      drawRoundedRect(ctx, -1.8, 0, 3.6, 8.5, 1.2);
      ctx.fill();

      // Blade per Boss
      const bladeLen =
        bossId === 'demon_lord'
          ? 48
          : bossId === 'core_disciple'
            ? 42
            : bossId === 'elder'
              ? 36
              : 38;
      ctx.save();
      const weaponGlowColor = attackProgress > 0.72 ? '#f43f5e' : palette.qiGlow;
      stampGlow(0, -bladeLen * 0.55, 16 + attackProgress * 10, weaponGlowColor, 0.36 + attackProgress * 0.25);

      ctx.beginPath();
      if (bossId === 'demon_lord') {
        // Great Jagged Demon Greatsword (Đại Ma Kiếm)
        ctx.moveTo(-4.4, -1);
        ctx.lineTo(-6.2, -bladeLen * 0.55);
        ctx.lineTo(-2.5, -bladeLen);
        ctx.lineTo(1.5, -bladeLen - 9);
        ctx.lineTo(5.4, -bladeLen * 0.62);
        ctx.lineTo(3.8, -1);
      } else {
        ctx.moveTo(-3, -1);
        ctx.lineTo(-2, -bladeLen);
        ctx.lineTo(0, -bladeLen - 7);
        ctx.lineTo(2, -bladeLen);
        ctx.lineTo(3, -1);
      }
      ctx.closePath();

      const bladeGrad = ctx.createLinearGradient(0, 0, 0, -bladeLen - 8);
      if (bossId === 'demon_lord') {
        bladeGrad.addColorStop(0, '#1c030a');
        bladeGrad.addColorStop(0.55, '#e11d48');
        bladeGrad.addColorStop(1, '#fecdd3');
      } else if (bossId === 'core_disciple') {
        bladeGrad.addColorStop(0, '#d97706');
        bladeGrad.addColorStop(0.6, '#fde047');
        bladeGrad.addColorStop(1, '#ffffff');
      } else if (bossId === 'outer_disciple') {
        bladeGrad.addColorStop(0, '#64748b');
        bladeGrad.addColorStop(0.65, '#99f6e4');
        bladeGrad.addColorStop(1, '#ffffff');
      } else {
        bladeGrad.addColorStop(0, palette.secondary);
        bladeGrad.addColorStop(0.68, palette.accent);
        bladeGrad.addColorStop(1, '#ffffff');
      }
      ctx.fillStyle = bladeGrad;
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end weapon arm
      ctx.restore(); // end bob/lean
      ctx.restore(); // end boss root
    };

    // -----------------------------------------------------------------------
    // 3B. FIVE MYTHICAL BEAST & KAIJU 2D CANVAS BOSS RENDERERS
    // -----------------------------------------------------------------------

    interface BeastBossDrawOpts {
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
    }

    // 1) THÁI CỔ CỰ VIÊN (giant_ape) — Colossal hunched gorilla with amber-orange charging fists & seismic slam
    const drawGiantApeBoss = (opts: BeastBossDrawOpts) => {
      const {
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
      } = opts;
      const breath = reducedMotion ? 0 : Math.sin(time * 3.4);
      const bobY = breath * 2.2 * scale;
      const charge = Math.max(0, Math.min(1, attackProgress));
      const trembleX =
        !reducedMotion && charge > 0.35 && defeatedProg === 0
          ? Math.sin(time * 48) * (charge - 0.35) * 3.2 * scale
          : 0;
      const fistGlow = Math.max(auraIntensity, charge > 0.25 ? (charge - 0.25) * 1.35 : 0);

      if (defeatedProg === 0) {
        drawGatheringQiTelegraph(x, floorY - 38 * scale, 52 * scale, charge, '#f59e0b', time);
      }

      ctx.save();
      ctx.translate(x + trembleX, floorY);
      if (defeatedProg > 0) {
        ctx.translate(defeatedProg * 14 * scale, defeatedProg * 10 * scale);
        ctx.rotate(defeatedProg * 0.62);
        ctx.globalAlpha = Math.max(0.22, 1 - defeatedProg * 0.72);
      }

      // Ground contact shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 2 * scale, 36 * scale, 8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(scale, scale);
      ctx.translate(0, bobY / scale);
      ctx.rotate(lean * 0.55);

      const isFlash = flashAlpha > 0.08;
      const furDark = isFlash ? '#fef3c7' : '#1c1410';
      const furMid = isFlash ? '#fde68a' : '#332219';
      const furHighlight = isFlash ? '#ffffff' : '#6b4226';
      const skinTone = isFlash ? '#fffbeb' : '#4a3225';

      // Back leg
      ctx.fillStyle = furDark;
      ctx.beginPath();
      ctx.moveTo(6, -32);
      ctx.quadraticCurveTo(24, -22, 22, -4);
      ctx.lineTo(10, 0);
      ctx.quadraticCurveTo(6, -12, -2, -24);
      ctx.closePath();
      ctx.fill();

      // Rear muscular arm (raised high when charging, slams down on swing)
      const raiseAmt = charge * 30 - swing * 42;
      ctx.save();
      ctx.translate(16, -54);
      ctx.rotate(-0.18 + charge * 0.48 - swing * 0.85);
      ctx.fillStyle = furDark;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.bezierCurveTo(10, 10, 14, 28, 6, 44);
      ctx.lineTo(-8, 44);
      ctx.bezierCurveTo(-12, 26, -10, 12, -6, 0);
      ctx.closePath();
      ctx.fill();
      // Rear fist + magma glow
      ctx.save();
      ctx.translate(-1, 44 - raiseAmt * 0.25);
      if (fistGlow > 0.15) {
        stampGlow(0, 2, 16 + fistGlow * 12, '#f97316', 0.35 + fistGlow * 0.35);
      }
      ctx.fillStyle = fistGlow > 0.35 ? '#ea580c' : skinTone;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(8, -6);
      ctx.lineTo(10, 8);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fill();
      if (fistGlow > 0.25) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // Massive hunched torso + shaggy dorsal mane
      const torsoGrad = ctx.createLinearGradient(-24, -74, 28, -14);
      torsoGrad.addColorStop(0, furMid);
      torsoGrad.addColorStop(0.55, furDark);
      torsoGrad.addColorStop(1, '#120c09');
      ctx.fillStyle = torsoGrad;
      ctx.beginPath();
      ctx.moveTo(-22, -48);
      // Huge hunched shoulder arch & spiky fur mane
      ctx.bezierCurveTo(-16, -76, 14, -84, 30, -64);
      ctx.lineTo(35, -56);
      ctx.lineTo(29, -50);
      ctx.lineTo(34, -40);
      ctx.lineTo(25, -32);
      ctx.bezierCurveTo(22, -20, 12, -16, -6, -18);
      ctx.bezierCurveTo(-20, -22, -26, -34, -22, -48);
      ctx.closePath();
      ctx.fill();

      // Warm amber fur rim lighting along hunchback
      ctx.strokeStyle = isFlash ? '#ffffff' : 'rgba(217, 119, 6, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14, -66);
      ctx.quadraticCurveTo(8, -80, 28, -62);
      ctx.stroke();

      // Broad sculpted pectoral chest plate
      ctx.fillStyle = skinTone;
      ctx.beginPath();
      ctx.moveTo(-20, -48);
      ctx.quadraticCurveTo(-8, -56, 4, -48);
      ctx.quadraticCurveTo(6, -34, -4, -26);
      ctx.quadraticCurveTo(-18, -28, -22, -38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 12, 9, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-18, -38);
      ctx.quadraticCurveTo(-9, -35, -2, -39);
      ctx.stroke();

      // Front planted leg
      ctx.fillStyle = furMid;
      ctx.beginPath();
      ctx.moveTo(-12, -28);
      ctx.quadraticCurveTo(-22, -16, -16, 0);
      ctx.lineTo(-2, 0);
      ctx.quadraticCurveTo(2, -14, 2, -24);
      ctx.closePath();
      ctx.fill();

      // Fierce primal ape head tucked into massive shoulders
      ctx.save();
      ctx.translate(-17, -58 + breath * 0.8);
      // Shaggy head crest & jaw
      ctx.fillStyle = furDark;
      ctx.beginPath();
      ctx.moveTo(-13, -10);
      ctx.quadraticCurveTo(-4, -20, 10, -14);
      ctx.lineTo(15, -4);
      ctx.lineTo(11, 10);
      ctx.quadraticCurveTo(-4, 14, -14, 6);
      ctx.closePath();
      ctx.fill();

      // Face mask & brow ridge
      ctx.fillStyle = skinTone;
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.quadraticCurveTo(-4, -11, 5, -5);
      ctx.lineTo(3, 8);
      ctx.quadraticCurveTo(-8, 11, -15, 3);
      ctx.closePath();
      ctx.fill();

      // Glowing amber-orange feral eyes
      ctx.save();
      stampGlow(-6, -2.2, 8.5, '#fb923c', 0.52);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.lineTo(-5, -2);
      ctx.lineTo(-10, -0.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, -3.5);
      ctx.lineTo(2, -2);
      ctx.lineTo(-1.5, -0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Snarling mouth & sharp white fangs
      ctx.fillStyle = '#2a0a0a';
      ctx.beginPath();
      ctx.moveTo(-13, 3.5);
      ctx.quadraticCurveTo(-6, 1.5, 1, 4.5);
      ctx.quadraticCurveTo(-6, 9, -13, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      // Lower & upper canines
      ctx.beginPath();
      ctx.moveTo(-11.5, 6.4);
      ctx.lineTo(-10, 2.5);
      ctx.lineTo(-8.5, 6.2);
      ctx.moveTo(-4, 6.5);
      ctx.lineTo(-2.5, 2.8);
      ctx.lineTo(-1, 6.2);
      ctx.fill();
      ctx.restore();

      // Colossal front arm hanging near floor, raising up dramatically when charging, slamming on swing
      ctx.save();
      ctx.translate(-8, -50);
      const frontArmRot = 0.25 + charge * 1.45 - swing * 1.55;
      ctx.rotate(frontArmRot);
      const armGrad = ctx.createLinearGradient(-12, 0, 12, 48);
      armGrad.addColorStop(0, furHighlight);
      armGrad.addColorStop(0.5, furMid);
      armGrad.addColorStop(1, furDark);
      ctx.fillStyle = armGrad;
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.bezierCurveTo(-20, 14, -18, 34, -12, 48);
      ctx.lineTo(7, 48);
      ctx.bezierCurveTo(14, 30, 13, 12, 8, -2);
      ctx.closePath();
      ctx.fill();

      // Oversized armored knuckles + glowing earth-orange charge energy
      ctx.save();
      ctx.translate(-2, 49);
      if (fistGlow > 0.1) {
        const gGrad = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
        gGrad.addColorStop(0, `rgba(254, 240, 138, ${Math.min(0.95, fistGlow)})`);
        gGrad.addColorStop(0.45, `rgba(249, 115, 22, ${Math.min(0.75, fistGlow * 0.8)})`);
        gGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = fistGlow > 0.4 ? '#f97316' : skinTone;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(10, -6);
      ctx.lineTo(13, 6);
      ctx.lineTo(6, 12);
      ctx.lineTo(-11, 11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = fistGlow > 0.3 ? '#fef08a' : '#1c1410';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end front arm
      ctx.restore(); // end giant ape root
    };

    // 2) CỬU VĨ YÊU HỒ (nine_tailed_fox) — Graceful Kitsune with 9 full Bezier undulating tails & pink-violet fox-fire tips
    const drawNineTailedFoxBoss = (opts: BeastBossDrawOpts) => {
      const {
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
      } = opts;
      const breath = reducedMotion ? 0 : Math.sin(time * 4.2 + 0.5);
      const bobY = breath * 2.5 * scale - 4 * scale;
      const charge = Math.max(0, Math.min(1, attackProgress));
      const flare = Math.max(auraIntensity, charge, swing * 0.9);
      const isFlash = flashAlpha > 0.08;

      if (defeatedProg === 0) {
        drawGatheringQiTelegraph(x, floorY - 38 * scale, 48 * scale, charge, '#ec4899', time);
      }

      ctx.save();
      ctx.translate(x, floorY);
      if (defeatedProg > 0) {
        ctx.translate(defeatedProg * 12 * scale, defeatedProg * 8 * scale);
        ctx.rotate(defeatedProg * 0.55);
        ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.75);
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(131, 24, 67, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 1 * scale, 26 * scale, 6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(scale, scale);
      ctx.translate(0, bobY / scale);
      ctx.rotate(lean * 0.5);

      // SIGNATURE: 9 LUSH BEZIER FOX TAILS FANNED WIDE BEHIND BACK
      const tailOriginX = 4;
      const tailOriginY = -26;
      for (let tIdx = 0; tIdx < 9; tIdx++) {
        // Fan angles sweeping widely across the back from -160deg to +25deg
        const norm = tIdx / 8; // 0..1
        const fanAngle = -Math.PI * 0.88 + norm * (Math.PI * 1.02);
        const phase = reducedMotion ? 0 : Math.sin(time * 3.6 + tIdx * 0.78);
        const sway = phase * (0.14 + flare * 0.08);
        const ang = fanAngle + sway * (0.7 + norm * 0.4);
        const tailLen = (54 + Math.sin(norm * Math.PI) * 14) * (1 + flare * 0.14);

        const tipX = tailOriginX + Math.cos(ang) * tailLen;
        const tipY = tailOriginY + Math.sin(ang) * tailLen;
        const perpX = -Math.sin(ang);
        const perpY = Math.cos(ang);
        const midWave = phase * 12;

        const cp1x = tailOriginX + Math.cos(ang) * (tailLen * 0.38) + perpX * (12 + midWave * 0.5);
        const cp1y = tailOriginY + Math.sin(ang) * (tailLen * 0.38) + perpY * (12 + midWave * 0.5);
        const cp2x = tailOriginX + Math.cos(ang) * (tailLen * 0.72) + perpX * (9 + midWave);
        const cp2y = tailOriginY + Math.sin(ang) * (tailLen * 0.72) + perpY * (9 + midWave);

        const cp3x = tailOriginX + Math.cos(ang) * (tailLen * 0.72) - perpX * (8 - midWave * 0.7);
        const cp3y = tailOriginY + Math.sin(ang) * (tailLen * 0.72) - perpY * (8 - midWave * 0.7);
        const cp4x = tailOriginX + Math.cos(ang) * (tailLen * 0.35) - perpX * (6 - midWave * 0.4);
        const cp4y = tailOriginY + Math.sin(ang) * (tailLen * 0.35) - perpY * (6 - midWave * 0.4);

        const tailGrad = ctx.createLinearGradient(tailOriginX, tailOriginY, tipX, tipY);
        if (isFlash) {
          tailGrad.addColorStop(0, '#ffffff');
          tailGrad.addColorStop(1, '#fbcfe8');
        } else {
          tailGrad.addColorStop(0, '#fff5f7');
          tailGrad.addColorStop(0.58, '#fbcfe8');
          tailGrad.addColorStop(0.84, '#ec4899');
          tailGrad.addColorStop(1, '#9d174d');
        }

        ctx.save();
        if (flare > 0.25) {
          ctx.shadowColor = '#ec4899';
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(tailOriginX, tailOriginY);
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tipX, tipY);
        ctx.bezierCurveTo(cp3x, cp3y, cp4x, cp4y, tailOriginX, tailOriginY);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isFlash ? '#ffffff' : 'rgba(190, 24, 93, 0.38)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Floating pink-violet Fox-Fire wisp hovering at the tip of every tail
        const wispX = tipX + Math.cos(ang) * 5;
        const wispY = tipY + Math.sin(ang) * 5 - Math.abs(phase) * 2;
        const wispR = 3.2 + flare * 2.4 + Math.sin(time * 7 + tIdx) * 0.7;
        const wispGrad = ctx.createRadialGradient(wispX, wispY, 0.5, wispX, wispY, wispR * 2.2);
        wispGrad.addColorStop(0, '#ffffff');
        wispGrad.addColorStop(0.35, tIdx % 2 === 0 ? '#f472b6' : '#d8b4fe');
        wispGrad.addColorStop(1, 'rgba(236, 72, 153, 0)');
        ctx.fillStyle = wispGrad;
        ctx.beginPath();
        ctx.arc(wispX, wispY, wispR * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Slender Kitsune flowing silk robes
      const robeGrad = ctx.createLinearGradient(-12, -52, 16, 0);
      robeGrad.addColorStop(0, isFlash ? '#ffffff' : '#fff1f2');
      robeGrad.addColorStop(0.55, isFlash ? '#fbcfe8' : '#fce7f3');
      robeGrad.addColorStop(1, isFlash ? '#f9a8d4' : '#be185d');
      ctx.fillStyle = robeGrad;
      ctx.beginPath();
      ctx.moveTo(-6, -48);
      ctx.lineTo(7, -48);
      ctx.bezierCurveTo(14, -30, 18, -12, 20, 0);
      ctx.lineTo(-16, 0);
      ctx.bezierCurveTo(-13, -15, -10, -32, -6, -48);
      ctx.closePath();
      ctx.fill();

      // Crimson waist obi & fluttering sash ribbons
      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.moveTo(-8, -32);
      ctx.lineTo(9, -32);
      ctx.lineTo(10, -25);
      ctx.lineTo(-9, -25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -26);
      ctx.quadraticCurveTo(-18, -16 + breath * 2, -22, -6);
      ctx.stroke();

      // Graceful fox sleeves reaching forward during cast
      ctx.save();
      ctx.translate(-5, -42);
      ctx.rotate(-0.2 - charge * 0.45 - swing * 0.65);
      ctx.fillStyle = isFlash ? '#ffffff' : '#fff1f2';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-16, 2);
      ctx.quadraticCurveTo(-14, 15, -2, 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Kitsune head with long crimson-tipped fox ears, slanted glowing eyes & forehead crimson seal
      ctx.save();
      ctx.translate(-1, -57);

      // Long pointed fox ears
      const drawFoxEar = (ex: number, ey: number, tilt: number) => {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(tilt);
        ctx.fillStyle = isFlash ? '#ffffff' : '#fff1f2';
        ctx.beginPath();
        ctx.moveTo(-4.5, 2);
        ctx.quadraticCurveTo(-3, -10, 0, -17);
        ctx.quadraticCurveTo(4, -9, 4.5, 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Inner crimson ear fur
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(0, -12);
        ctx.lineTo(2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawFoxEar(-6, -7, -0.32);
      drawFoxEar(5, -7, 0.28);

      // Silky white-silver hair & pale fox-spirit face
      ctx.fillStyle = '#fff5f7';
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.quadraticCurveTo(0, -13, 9, -4);
      ctx.lineTo(10, 8);
      ctx.quadraticCurveTo(0, 12, -9, 5);
      ctx.closePath();
      ctx.fill();

      // Delicate chin contour
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.quadraticCurveTo(-8, 7, -2, 9);
      ctx.quadraticCurveTo(5, 7, 5, -2);
      ctx.closePath();
      ctx.fill();

      // Crimson forehead spirit seal (Ấn văn đỏ)
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(-2.5, -5.8);
      ctx.lineTo(-1, -3);
      ctx.lineTo(-2.5, -1);
      ctx.lineTo(-4, -3);
      ctx.closePath();
      ctx.fill();

      // Glowing slanted fox eyes
      ctx.save();
      stampGlow(-5.3, 0.4, 7.5, '#f472b6', 0.55);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-7.2, -0.8);
      ctx.lineTo(-3.2, 0.6);
      ctx.lineTo(-6.2, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.arc(-5.3, 0.4, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end head
      ctx.restore(); // end kitsune root
    };

    // 3) THANH LONG CỔ THẦN (azure_dragon) — 17-segment undulating Eastern Dragon, stag antlers, whiskers, claws & Dragon Pearl
    const drawAzureDragonBoss = (opts: BeastBossDrawOpts) => {
      const {
        x,
        floorY,
        scale,
        time,
        swing,
        flashAlpha,
        auraIntensity,
        attackProgress,
        defeatedProg,
      } = opts;
      const charge = Math.max(0, Math.min(1, attackProgress));
      const isFlash = flashAlpha > 0.08;

      if (defeatedProg === 0) {
        drawGatheringQiTelegraph(x - 16 * scale, floorY - 54 * scale, 52 * scale, charge, '#06b6d4', time);
      }

      ctx.save();
      ctx.translate(x, floorY);
      if (defeatedProg > 0) {
        ctx.translate(defeatedProg * 14 * scale, defeatedProg * 16 * scale);
        ctx.globalAlpha = Math.max(0.2, 1 - defeatedProg * 0.72);
      }

      // Soft celestial cloud shadow under floating dragon
      ctx.fillStyle = 'rgba(8, 145, 178, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 1 * scale, 42 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(scale, scale);

      // Compute 17 serpentine body segments driven by a traveling sine wave from head -> tail
      const NUM_SEGS = 17;
      const segs: Array<{ sx: number; sy: number; r: number }> = [];
      for (let i = 0; i < NUM_SEGS; i++) {
        const u = i / (NUM_SEGS - 1); // 0 = neck/head, 1 = tail tip
        const wavePhase = (reducedMotion ? 0 : time * 4.4) - i * 0.46;
        // S-curve serpentine layout coiling elegantly on right side of arena
        const baseX = -22 + u * 64 + Math.sin(u * Math.PI * 1.4) * 14;
        const baseY = -58 + u * 34 + Math.sin(wavePhase) * (9.5 + u * 4.5);
        const radius =
          i === 0
            ? 10.5
            : Math.max(3.0, 11.2 * Math.sin(Math.pow(1 - u, 0.72) * Math.PI * 0.55) + 1.8);
        segs.push({ sx: baseX, sy: baseY, r: radius });
      }

      // Draw dragon segments from tail to neck so front scales layer cleanly over rear segments
      for (let i = NUM_SEGS - 1; i >= 0; i--) {
        const seg = segs[i];
        const prev = segs[Math.max(0, i - 1)];
        const ang = Math.atan2(prev.sy - seg.sy, prev.sx - seg.sx);

        // Dorsal jade-gold flame/cloud mane spines along back
        if (i % 2 === 0 && i > 0) {
          ctx.save();
          ctx.translate(seg.sx, seg.sy);
          ctx.rotate(ang);
          ctx.fillStyle = isFlash ? '#ffffff' : i % 4 === 0 ? '#fde047' : '#22d3ee';
          ctx.beginPath();
          ctx.moveTo(-seg.r * 0.3, -seg.r * 0.85);
          ctx.quadraticCurveTo(seg.r * 0.2, -seg.r * 2.05, seg.r * 0.9, -seg.r * 1.45);
          ctx.lineTo(seg.r * 0.4, -seg.r * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Tail cloud tuft at very end
        if (i === NUM_SEGS - 1) {
          ctx.save();
          ctx.translate(seg.sx, seg.sy);
          ctx.fillStyle = isFlash ? '#ffffff' : '#67e8f9';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(10, -8, 16, -2);
          ctx.quadraticCurveTo(10, 4, 15, 9);
          ctx.quadraticCurveTo(6, 7, 0, 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 4 Clawed dragon limbs at segments 3, 5, 10, 12
        if (i === 3 || i === 5 || i === 10 || i === 12) {
          const isFront = i <= 5;
          ctx.save();
          ctx.translate(seg.sx, seg.sy + seg.r * 0.55);
          const legSwing = Math.sin(time * 3.8 + i) * 0.18;
          ctx.rotate(legSwing);
          ctx.strokeStyle = isFlash ? '#ffffff' : '#0891b2';
          ctx.lineWidth = isFront ? 3.8 : 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(isFront ? -8 : -4, 9);
          ctx.lineTo(isFront ? -14 : -10, 14);
          ctx.stroke();
          // 3 sharp golden claws
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.5;
          const cx = isFront ? -14 : -10;
          ctx.beginPath();
          ctx.moveTo(cx, 14);
          ctx.lineTo(cx - 5, 13);
          ctx.moveTo(cx, 14);
          ctx.lineTo(cx - 4, 17);
          ctx.moveTo(cx, 14);
          ctx.lineTo(cx - 1, 18);
          ctx.stroke();
          ctx.restore();
        }

        // Body segment with layered jade-teal scales & golden belly scute
        ctx.save();
        ctx.translate(seg.sx, seg.sy);
        ctx.rotate(ang);
        const segGrad = ctx.createLinearGradient(0, -seg.r, 0, seg.r);
        if (isFlash) {
          segGrad.addColorStop(0, '#ffffff');
          segGrad.addColorStop(1, '#cffafe');
        } else {
          segGrad.addColorStop(0, '#0e7490');
          segGrad.addColorStop(0.55, '#06b6d4');
          segGrad.addColorStop(0.8, '#67e8f9');
          segGrad.addColorStop(1, '#fde047');
        }
        ctx.fillStyle = segGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, seg.r * 1.25, seg.r, 0, 0, Math.PI * 2);
        ctx.fill();

        // Scale crescent detail
        ctx.strokeStyle = isFlash ? '#ffffff' : 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, -seg.r * 0.1, seg.r * 0.68, -0.7, 0.7);
        ctx.stroke();
        ctx.restore();
      }

      // MAJESTIC EASTERN DRAGON HEAD (at segment 0)
      const head = segs[0];
      const jawOpen = charge * 0.28 + swing * 0.35;
      ctx.save();
      ctx.translate(head.sx - 2, head.sy - 1);

      // Branching golden stag antlers (Cặp sừng hươu phân nhánh)
      const drawAntler = (ax: number, ay: number, dirY: number) => {
        ctx.save();
        ctx.strokeStyle = isFlash ? '#ffffff' : '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(ax + 10, ay - 14 * dirY, ax + 22, ay - 22 * dirY);
        ctx.moveTo(ax + 9, ay - 11 * dirY);
        ctx.lineTo(ax + 12, ay - 21 * dirY);
        ctx.moveTo(ax + 15, ay - 16 * dirY);
        ctx.lineTo(ax + 24, ay - 15 * dirY);
        ctx.stroke();
        ctx.restore();
      };
      drawAntler(2, -7, 1.0);
      drawAntler(7, -5, 0.78);

      // Lower jaw + teeth
      ctx.save();
      ctx.rotate(-jawOpen);
      ctx.fillStyle = isFlash ? '#ffffff' : '#0891b2';
      ctx.beginPath();
      ctx.moveTo(4, 2);
      ctx.lineTo(-20, 4);
      ctx.lineTo(-16, 10);
      ctx.lineTo(5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-16, 4);
      ctx.lineTo(-14, 0.5);
      ctx.lineTo(-12, 4);
      ctx.fill();
      ctx.restore();

      // Upper dragon skull & elongated snout
      ctx.fillStyle = isFlash ? '#ffffff' : '#06b6d4';
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.quadraticCurveTo(2, -14, -10, -10);
      ctx.lineTo(-24, -6);
      ctx.quadraticCurveTo(-26, -1, -21, 2);
      ctx.lineTo(6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Upper fangs
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-20, 2);
      ctx.lineTo(-18.5, 6.2);
      ctx.lineTo(-16.5, 2);
      ctx.moveTo(-11, 2);
      ctx.lineTo(-9.5, 5.2);
      ctx.lineTo(-8, 2);
      ctx.fill();

      // Glowing Jade-Gold Dragon Eye
      ctx.save();
      stampGlow(-4.5, -4.8, 8.5, '#fde047', 0.55);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-7, -6.5);
      ctx.lineTo(-1, -4.5);
      ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2 Long Undulating Dragon Whiskers (2 sợi râu dài uốn sóng phất phơ)
      const wWave1 = reducedMotion ? 0 : Math.sin(time * 5.8) * 7;
      const wWave2 = reducedMotion ? 0 : Math.cos(time * 5.2 + 1.1) * 7;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-21, -2);
      ctx.bezierCurveTo(-30, -10 + wWave1, -36, 4 - wWave1, -44, -4 + wWave1 * 0.6);
      ctx.moveTo(-19, 1);
      ctx.bezierCurveTo(-26, 12 + wWave2, -33, 2 - wWave2, -41, 12 + wWave2 * 0.5);
      ctx.stroke();

      // Radiant orbiting Dragon Pearl (Long Châu) hovering in front of dragon jaws
      const pearlOrbit = reducedMotion ? 0 : time * 3.0;
      const pearlX = -32 + Math.cos(pearlOrbit) * 4 * (1 - charge * 0.7);
      const pearlY = -2 + Math.sin(pearlOrbit) * 5 * (1 - charge * 0.7);
      const pearlR = 6.2 + charge * 3.2 + auraIntensity * 2;
      const pearlGlow = ctx.createRadialGradient(pearlX, pearlY, 1, pearlX, pearlY, pearlR * 3);
      pearlGlow.addColorStop(0, '#ffffff');
      pearlGlow.addColorStop(0.32, '#67e8f9');
      pearlGlow.addColorStop(0.65, 'rgba(6, 182, 212, 0.45)');
      pearlGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = pearlGlow;
      ctx.beginPath();
      ctx.arc(pearlX, pearlY, pearlR * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pearlX, pearlY, pearlR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // Energy streams drawn from Dragon Pearl into open jaws while charging
      if (charge > 0.2) {
        ctx.strokeStyle = `rgba(224, 242, 254, ${charge * 0.9})`;
        ctx.lineWidth = 1.6 + charge * 1.4;
        ctx.beginPath();
        ctx.moveTo(pearlX, pearlY);
        ctx.lineTo(-16, 1);
        ctx.stroke();
      }

      ctx.restore(); // end dragon head
      ctx.restore(); // end dragon root
    };

    // 4) TỀ THIÊN ĐẠI THÁNH (sun_wukong) — Somersault Cloud, Phoenix-Wing Crown + 2 Long Plumes, Golden Armor, Crimson Cape, Ruyi Jingu Bang
    const drawSunWukongBoss = (opts: BeastBossDrawOpts) => {
      const {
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
      } = opts;
      const breath = reducedMotion ? 0 : Math.sin(time * 4.6);
      const hoverY = (-12 + breath * 3.2) * scale;
      const charge = Math.max(0, Math.min(1, attackProgress));
      const isFlash = flashAlpha > 0.08;

      if (defeatedProg === 0) {
        drawGatheringQiTelegraph(x, floorY - 46 * scale, 48 * scale, charge, '#f59e0b', time);
      }

      ctx.save();
      ctx.translate(x, floorY);
      if (defeatedProg > 0) {
        ctx.translate(defeatedProg * 14 * scale, defeatedProg * 12 * scale);
        ctx.rotate(defeatedProg * 0.65);
        ctx.globalAlpha = Math.max(0.22, 1 - defeatedProg * 0.72);
      }

      // Ground golden cloud glow shadow
      ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1 * scale, 30 * scale, 6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(scale, scale);
      ctx.translate(0, hoverY / scale);
      ctx.rotate(lean * 0.55);

      // GOLDEN SOMERSAULT CLOUD (Cân Đẩu Vân) curling beneath feet
      ctx.save();
      ctx.translate(0, 2);
      const cloudGrad = ctx.createLinearGradient(-28, -8, 28, 8);
      cloudGrad.addColorStop(0, '#fef9c3');
      cloudGrad.addColorStop(0.5, '#fbbf24');
      cloudGrad.addColorStop(1, '#d97706');
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 0;
      ctx.fillStyle = cloudGrad;
      ctx.beginPath();
      ctx.moveTo(-28, 3);
      ctx.quadraticCurveTo(-32, -5, -20, -6);
      ctx.quadraticCurveTo(-12, -13, 0, -9);
      ctx.quadraticCurveTo(13, -14, 22, -6);
      ctx.quadraticCurveTo(32, -4, 28, 4);
      ctx.quadraticCurveTo(12, 9, 0, 6);
      ctx.quadraticCurveTo(-14, 10, -28, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // BILLOWING CRIMSON WAR CAPE (Áo choàng đỏ thẫm)
      const capeWave = reducedMotion ? 0 : Math.sin(time * 6.8) * 6;
      const capeGrad = ctx.createLinearGradient(0, -48, 36, -6);
      capeGrad.addColorStop(0, isFlash ? '#ffffff' : '#dc2626');
      capeGrad.addColorStop(1, isFlash ? '#fecaca' : '#7f1d1d');
      ctx.fillStyle = capeGrad;
      ctx.beginPath();
      ctx.moveTo(2, -46);
      ctx.bezierCurveTo(18, -42 + capeWave * 0.4, 30, -30 + capeWave, 36, -10 + capeWave * 0.7);
      ctx.lineTo(14, -4 + capeWave * 0.4);
      ctx.bezierCurveTo(10, -20, 6, -34, 0, -44);
      ctx.closePath();
      ctx.fill();

      // Agile armored legs in martial stance
      ctx.strokeStyle = isFlash ? '#ffffff' : '#b45309';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -22);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-12, -2);
      ctx.moveTo(5, -22);
      ctx.lineTo(11, -11);
      ctx.lineTo(9, -2);
      ctx.stroke();

      // Tiger-skin waist skirt (Váy da hổ)
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-10, -26);
      ctx.lineTo(10, -26);
      ctx.lineTo(13, -15);
      ctx.lineTo(-12, -15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -24);
      ctx.lineTo(-3, -17);
      ctx.moveTo(1, -24);
      ctx.lineTo(4, -17);
      ctx.moveTo(7, -24);
      ctx.lineTo(9, -18);
      ctx.stroke();

      // GOLDEN CHAINMAIL ARMOR TORSO (Hoàng Kim Tỏa Tử Giáp)
      const armorGrad = ctx.createLinearGradient(-10, -48, 12, -24);
      armorGrad.addColorStop(0, isFlash ? '#ffffff' : '#fef08a');
      armorGrad.addColorStop(0.45, isFlash ? '#fde047' : '#f59e0b');
      armorGrad.addColorStop(1, isFlash ? '#fbbf24' : '#92400e');
      ctx.fillStyle = armorGrad;
      ctx.beginPath();
      ctx.moveTo(-11, -46);
      ctx.lineTo(11, -46);
      ctx.lineTo(8, -25);
      ctx.lineTo(-9, -25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // Ornate shoulder pauldrons
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-15, -43);
      ctx.quadraticCurveTo(-11, -51, -4, -46);
      ctx.lineTo(-11, -39);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(15, -43);
      ctx.quadraticCurveTo(11, -51, 4, -46);
      ctx.lineTo(11, -39);
      ctx.closePath();
      ctx.fill();

      // MONKEY KING HEAD + FIERY GOLDEN EYES + PHOENIX-WING CROWN + 2 LONG PHEASANT PLUMES
      ctx.save();
      ctx.translate(-1, -55);

      // 2 SUPER-LONG PHEASANT TAIL PLUMES (2 sợi lông trĩ cực dài uốn cong mềm mại theo gió)
      const plumeWave = reducedMotion ? 0 : Math.sin(time * 5.4) * 8;
      const drawPlume = (offsetY: number, lift: number, lenMult: number) => {
        ctx.save();
        ctx.strokeStyle = isFlash ? '#ffffff' : '#f59e0b';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(2, -10 + offsetY);
        ctx.bezierCurveTo(
          16 * lenMult,
          -26 * lift + plumeWave * 0.5,
          36 * lenMult,
          -22 * lift - plumeWave * 0.6,
          54 * lenMult,
          -10 + plumeWave,
        );
        ctx.stroke();
        // Crimson-gold feather stripes along plume tip
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(36 * lenMult, -18 * lift - plumeWave * 0.2);
        ctx.quadraticCurveTo(46 * lenMult, -15 + plumeWave * 0.6, 54 * lenMult, -10 + plumeWave);
        ctx.stroke();
        ctx.restore();
      };
      drawPlume(-1, 1.15, 1.05);
      drawPlume(1, 0.85, 0.96);

      // Monkey head + fur cheek tufts
      ctx.fillStyle = isFlash ? '#ffffff' : '#92400e';
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fill();
      // Peach monkey face mask
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(-7.5, -2);
      ctx.quadraticCurveTo(-5, -6, 0, -3);
      ctx.quadraticCurveTo(3, -5, 4, -1);
      ctx.quadraticCurveTo(3, 7, -3, 7);
      ctx.quadraticCurveTo(-8, 5, -7.5, -2);
      ctx.closePath();
      ctx.fill();

      // PHOENIX-WING PURPLE-GOLD CROWN (Phượng Sí Tử Kim Quan)
      ctx.fillStyle = '#7e22ce';
      ctx.beginPath();
      ctx.moveTo(-7, -5);
      ctx.lineTo(-4, -12);
      ctx.lineTo(0, -9);
      ctx.lineTo(4, -13);
      ctx.lineTo(7, -5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // HỎA NHÃN KIM TINH (Blazing Fiery Golden Eyes!)
      ctx.save();
      stampGlow(-4.6, -0.4, 7.5, '#f97316', 0.6);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-6.2, -1.5);
      ctx.lineTo(-2.5, -0.5);
      ctx.lineTo(-5.5, 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(-4.6, -0.4, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end Wukong head

      // RUYI JINGU BANG (Như Ý Kim Cô Bổng) — Twirls into a blazing golden light wheel while charging!
      ctx.save();
      ctx.translate(-12, -36);
      const isChargingWheel = charge > 0.25 && swing < 0.25;
      const staffAngle = isChargingWheel
        ? (reducedMotion ? 0.6 : time * (11 + charge * 22))
        : -0.65 - swing * 1.45;

      // Golden light ring when spinning the staff during telegraph
      if (isChargingWheel) {
        const ringAlpha = Math.min(0.88, (charge - 0.2) * 1.15);
        ctx.save();
        ctx.strokeStyle = `rgba(254, 240, 138, ${ringAlpha})`;
        ctx.lineWidth = 3.2 + charge * 3;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        strokeGlowPath('#f59e0b', 11 + charge * 5, ringAlpha * 0.55);
        ctx.stroke();
        ctx.strokeStyle = `rgba(245, 158, 11, ${ringAlpha * 0.5})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(staffAngle);
      const staffHalf = 26 + auraIntensity * 6;
      // Crimson shaft
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-staffHalf, -2.5, staffHalf * 2, 5);
      // Luminous golden end caps
      stampGlow(-staffHalf - 2, 0, 9, '#fbbf24', 0.45);
      stampGlow(staffHalf + 2, 0, 9, '#fbbf24', 0.45);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-staffHalf - 6, -3.2, 8, 6.4);
      ctx.fillRect(staffHalf - 2, -3.2, 8, 6.4);
      ctx.restore();

      ctx.restore(); // end Sun Wukong root
    };

    // 5) CỰ THÚ NGUYÊN TỬ — GODZILLA (atomic_kaiju) — Towering Kaiju, Maple-Leaf Dorsal Fins lighting sequentially from Tail -> Neck -> Jaws!
    const drawAtomicKaijuBoss = (opts: BeastBossDrawOpts) => {
      const {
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
      } = opts;
      const breath = reducedMotion ? 0 : Math.sin(time * 2.6);
      const charge = Math.max(0, Math.min(1, attackProgress));
      const isFiring = swing > 0.22;
      const effectiveCharge = isFiring ? 1.0 : charge;
      const isFlash = flashAlpha > 0.08;

      if (defeatedProg === 0 && effectiveCharge > 0.05) {
        drawGatheringQiTelegraph(
          x - 24 * scale,
          floorY - 62 * scale,
          56 * scale,
          effectiveCharge,
          '#38bdf8',
          time,
        );
      }

      ctx.save();
      ctx.translate(x + 8 * scale, floorY);
      if (defeatedProg > 0) {
        ctx.translate(defeatedProg * 18 * scale, defeatedProg * 14 * scale);
        ctx.rotate(defeatedProg * 0.55);
        ctx.globalAlpha = Math.max(0.22, 1 - defeatedProg * 0.72);
      }

      // Massive Kaiju ground shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.beginPath();
      ctx.ellipse(2 * scale, 2 * scale, 48 * scale, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(scale, scale);

      const skinDark = isFlash ? '#e0f2fe' : '#0f172a';
      const skinMid = isFlash ? '#bae6fd' : '#1e293b';
      const skinHighlight = isFlash ? '#ffffff' : '#334155';

      // Helper to draw a jagged maple-leaf / bony Godzilla dorsal fin with sequential electric-blue glow
      const drawDorsalFin = (
        fx: number,
        fy: number,
        angle: number,
        finSize: number,
        finOrderFromTail: number,
        totalFins: number,
      ) => {
        // Sequential wave from tail (0) up to neck (totalFins - 1)
        const threshold = finOrderFromTail / Math.max(1, totalFins);
        const rawLit = Math.max(0, Math.min(1, (effectiveCharge * 1.25 - threshold) * 4.2));
        const lit = isFiring ? 1 : rawLit;

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(angle);

        if (lit > 0.05) {
          stampGlow(finSize * 0.45, -finSize * 0.15, finSize * (0.9 + lit * 0.5), '#38bdf8', 0.28 + lit * 0.35);
        }

        // Jagged 3-pronged maple-leaf kaiju dorsal plate silhouette
        const finGrad = ctx.createLinearGradient(0, 0, finSize * 1.1, -finSize * 0.6);
        if (lit > 0.08) {
          finGrad.addColorStop(0, '#1e3a8a');
          finGrad.addColorStop(0.45, lit > 0.6 ? '#38bdf8' : '#2563eb');
          finGrad.addColorStop(1, lit > 0.75 ? '#f0f9ff' : '#7dd3fc');
        } else {
          finGrad.addColorStop(0, '#0f172a');
          finGrad.addColorStop(0.65, '#334155');
          finGrad.addColorStop(1, '#64748b');
        }
        ctx.fillStyle = finGrad;
        ctx.beginPath();
        ctx.moveTo(-finSize * 0.2, finSize * 0.35);
        ctx.lineTo(finSize * 0.55, finSize * 0.05);
        ctx.lineTo(finSize * 0.42, -finSize * 0.15);
        ctx.lineTo(finSize * 1.18, -finSize * 0.35); // main central jagged maple tip
        ctx.lineTo(finSize * 0.52, -finSize * 0.55);
        ctx.lineTo(finSize * 0.78, -finSize * 0.85);
        ctx.lineTo(-finSize * 0.12, -finSize * 0.48);
        ctx.closePath();
        ctx.fill();

        if (lit > 0.25) {
          ctx.strokeStyle = `rgba(224, 242, 254, ${lit * 0.95})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      };

      // 1) HEAVY SWEEPING KAIJU TAIL + DORSAL TAIL FINS (Fin indices 0..5 from tip toward hip)
      const tailSway = reducedMotion ? 0 : Math.sin(time * 2.1) * 5;
      ctx.fillStyle = skinDark;
      ctx.beginPath();
      ctx.moveTo(16, -26);
      ctx.bezierCurveTo(34, -22, 48, -10 + tailSway * 0.5, 66, -18 + tailSway);
      ctx.bezierCurveTo(52, -2 + tailSway * 0.4, 34, -4, 14, -10);
      ctx.closePath();
      ctx.fill();

      // Tail spine fins (0 = tail tip -> 5 = lower back)
      const totalFins = 12;
      const tailFinPts = [
        { x: 60, y: -16 + tailSway * 0.85, a: -0.5, s: 6.5 },
        { x: 52, y: -14 + tailSway * 0.7, a: -0.45, s: 8.0 },
        { x: 43, y: -15 + tailSway * 0.55, a: -0.42, s: 9.8 },
        { x: 34, y: -18 + tailSway * 0.4, a: -0.35, s: 11.5 },
        { x: 26, y: -23 + tailSway * 0.25, a: -0.25, s: 13.5 },
        { x: 20, y: -31, a: -0.15, s: 15.8 },
      ];
      tailFinPts.forEach((fp, idx) => {
        drawDorsalFin(fp.x, fp.y, fp.a, fp.s, idx, totalFins);
      });

      // Back pillar leg
      ctx.fillStyle = skinDark;
      ctx.beginPath();
      ctx.moveTo(6, -28);
      ctx.lineTo(22, -22);
      ctx.lineTo(24, -4);
      ctx.lineTo(8, 0);
      ctx.closePath();
      ctx.fill();

      // Upper spine & neck fins (indices 6..11 up to nape of neck)
      const neckLift = breath * 1.4 - (isFiring ? 3 : 0);
      const backFinPts = [
        { x: 16, y: -40 + neckLift * 0.4, a: -0.05, s: 17.8 },
        { x: 12, y: -50 + neckLift * 0.6, a: 0.04, s: 19.2 },
        { x: 7, y: -59 + neckLift * 0.75, a: 0.12, s: 17.0 },
        { x: 1, y: -67 + neckLift * 0.85, a: 0.2, s: 14.0 },
        { x: -5, y: -74 + neckLift * 0.95, a: 0.28, s: 11.0 },
        { x: -11, y: -79 + neckLift, a: 0.34, s: 8.5 },
      ];
      backFinPts.forEach((fp, idx) => {
        drawDorsalFin(fp.x, fp.y, fp.a, fp.s, 6 + idx, totalFins);
      });

      // 2) TOWERING ARMORED TORSO & CHEST
      const bodyGrad = ctx.createLinearGradient(-22, -78, 22, -8);
      bodyGrad.addColorStop(0, skinHighlight);
      bodyGrad.addColorStop(0.5, skinMid);
      bodyGrad.addColorStop(1, skinDark);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-22, -62 + neckLift);
      ctx.bezierCurveTo(-16, -78 + neckLift, 2, -80 + neckLift, 14, -56);
      ctx.bezierCurveTo(22, -38, 22, -18, 12, -8);
      ctx.lineTo(-14, -8);
      ctx.bezierCurveTo(-24, -22, -26, -42, -22, -62 + neckLift);
      ctx.closePath();
      ctx.fill();

      // Ribbed armored chest scales
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.4;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(-20 + r * 0.8, -50 + r * 8);
        ctx.quadraticCurveTo(-8, -46 + r * 8, 2, -49 + r * 8);
        ctx.stroke();
      }

      // Massive front pillar leg & clawed foot stomping the dais
      ctx.fillStyle = skinMid;
      ctx.beginPath();
      ctx.moveTo(-12, -32);
      ctx.quadraticCurveTo(-24, -18, -18, 0);
      ctx.lineTo(4, 0);
      ctx.quadraticCurveTo(6, -16, 4, -30);
      ctx.closePath();
      ctx.fill();
      // White reptilian toe claws
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-18, -1);
      ctx.lineTo(-24, 1);
      ctx.lineTo(-17, 2);
      ctx.moveTo(-11, -1);
      ctx.lineTo(-16, 1.5);
      ctx.lineTo(-9, 2);
      ctx.fill();

      // Clawed Kaiju forearm
      ctx.fillStyle = skinHighlight;
      ctx.beginPath();
      ctx.moveTo(-16, -50);
      ctx.lineTo(-30, -42);
      ctx.lineTo(-26, -34);
      ctx.lineTo(-13, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-29, -41);
      ctx.lineTo(-34, -39);
      ctx.moveTo(-28, -38);
      ctx.lineTo(-33, -35);
      ctx.stroke();

      // 3) ANGULAR REPTILIAN KAIJU HEAD & ATOMIC GLOWING JAWS
      ctx.save();
      ctx.translate(-22, -73 + neckLift);
      ctx.rotate(lean * 0.45 + (isFiring ? 0.14 : -charge * 0.1));

      const mouthGlow = Math.max(0, (effectiveCharge - 0.55) / 0.45);
      const jawAngle = 0.08 + mouthGlow * 0.42 + (isFiring ? 0.18 : 0);

      // Electric-blue atomic glow radiating inside open jaws
      if (mouthGlow > 0.08 || auraIntensity > 0.25) {
        const gA = Math.max(mouthGlow, auraIntensity * 0.7);
        const mGrad = ctx.createRadialGradient(-12, 4, 1, -12, 4, 22);
        mGrad.addColorStop(0, `rgba(255, 255, 255, ${gA})`);
        mGrad.addColorStop(0.35, `rgba(56, 189, 248, ${gA * 0.9})`);
        mGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(-12, 4, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lower hinged jaw
      ctx.save();
      ctx.rotate(-jawAngle);
      ctx.fillStyle = skinDark;
      ctx.beginPath();
      ctx.moveTo(4, 3);
      ctx.lineTo(-20, 4);
      ctx.lineTo(-15, 11);
      ctx.lineTo(5, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-17, 4);
      ctx.lineTo(-15.5, 1);
      ctx.lineTo(-14, 4);
      ctx.moveTo(-11, 4);
      ctx.lineTo(-9.5, 1.4);
      ctx.lineTo(-8, 4);
      ctx.fill();
      ctx.restore();

      // Upper armored skull & fierce brow ridge
      ctx.fillStyle = skinMid;
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(2, -13);
      ctx.lineTo(-11, -11);
      ctx.lineTo(-24, -4);
      ctx.lineTo(-22, 3);
      ctx.lineTo(6, 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = mouthGlow > 0.3 ? '#38bdf8' : '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Sharp upper teeth
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-20, 3);
      ctx.lineTo(-18.5, 6.5);
      ctx.lineTo(-17, 3);
      ctx.moveTo(-13, 3);
      ctx.lineTo(-11.5, 6);
      ctx.lineTo(-10, 3);
      ctx.fill();

      // Glowing electric-blue Kaiju eye
      ctx.save();
      stampGlow(-8.5, -4.8, 9 + effectiveCharge * 6, '#38bdf8', 0.52 + effectiveCharge * 0.3);
      ctx.fillStyle = effectiveCharge > 0.4 ? '#e0f2fe' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-11, -6.5);
      ctx.lineTo(-5, -4.8);
      ctx.lineTo(-10, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore(); // end Kaiju head
      ctx.restore(); // end Kaiju root
    };

    // -----------------------------------------------------------------------
    // 4. JADE PLAQUE XIANXIA HUD
    // -----------------------------------------------------------------------
    const drawJadeHpPlaque = (opts: {
      x: number;
      y: number;
      w: number;
      h: number;
      hp: number;
      trailHp: number;
      maxHp: number;
      fillStart: string;
      fillEnd: string;
      title: string;
      subtitle: string;
      alignRight: boolean;
      isDark: boolean;
      hitFlash: number;
    }) => {
      const {
        x,
        y,
        w,
        h,
        hp,
        trailHp,
        maxHp,
        fillStart,
        fillEnd,
        title,
        subtitle,
        alignRight,
        isDark,
        hitFlash,
      } = opts;
      const pct = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0));
      const trailPct = Math.max(pct, Math.min(1, maxHp > 0 ? trailHp / maxHp : 0));

      ctx.save();
      // Title & Realm subtitle above Jade Plaque
      ctx.textAlign = alignRight ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      const labelX = alignRight ? x + w - 2 : x + 2;

      ctx.font = '800 10.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = isDark ? 'rgba(2, 6, 23, 0.9)' : 'rgba(255, 255, 255, 0.9)';
      const headerLabel = subtitle ? `${title} · ${subtitle}` : title;
      ctx.strokeText(headerLabel, labelX, y - 4);
      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.fillText(headerLabel, labelX, y - 4);

      // Outer Beveled Jade Plaque Frame
      drawBeveledPlaque(ctx, x, y, w, h, 4.5);
      ctx.fillStyle = isDark ? 'rgba(6, 16, 28, 0.88)' : 'rgba(15, 23, 42, 0.78)';
      ctx.fill();
      ctx.strokeStyle =
        hitFlash > 0.08
          ? '#f43f5e'
          : isDark
            ? 'rgba(251, 191, 36, 0.55)'
            : 'rgba(14, 116, 144, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Clipped interior HP bars
      ctx.save();
      drawBeveledPlaque(ctx, x + 2, y + 2, w - 4, h - 4, 3);
      ctx.clip();

      const innerW = w - 4;
      const innerH = h - 4;

      // Delayed white damage trail
      if (trailPct > pct) {
        const tw = innerW * trailPct;
        const tx = alignRight ? x + 2 + (innerW - tw) : x + 2;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.fillRect(tx, y + 2, tw, innerH);
      }

      // Main luminous HP fill
      const fw = innerW * pct;
      const fx = alignRight ? x + 2 + (innerW - fw) : x + 2;
      const fillGrad = ctx.createLinearGradient(
        alignRight ? x + w : x,
        y,
        alignRight ? x : x + w,
        y,
      );
      fillGrad.addColorStop(0, fillStart);
      fillGrad.addColorStop(1, fillEnd);
      ctx.fillStyle = fillGrad;
      ctx.fillRect(fx, y + 2, fw, innerH);

      // Glass top sheen on bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(fx, y + 2, fw, innerH * 0.42);
      ctx.restore();

      // Numeric HP counter right inside bar
      ctx.font = '900 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = alignRight ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      const numX = alignRight ? x + 7 : x + w - 7;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.lineWidth = 2.4;
      const hpText = `${Math.max(0, Math.round(hp))}/${maxHp}`;
      ctx.strokeText(hpText, numX, y + h / 2 + 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(hpText, numX, y + h / 2 + 0.5);

      ctx.restore();
    };

    // -----------------------------------------------------------------------
    // MAIN ANIMATION FRAME LOOP
    // -----------------------------------------------------------------------
    let rafId = 0;
    let lastTs = performance.now();
    let elapsedSim = 0;

    const renderFrame = (now: number) => {
      // Self-healing size check (critical for rotated landscape & responsive containers)
      const liveW = Math.round(container.clientWidth);
      const liveH = Math.round(container.clientHeight);
      if (liveW >= 10 && liveH >= 10 && (liveW !== width || liveH !== height)) {
        syncSize();
      }

      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const p = propsRef.current;
      const s = animRef.current;
      const isDark = isDarkRef.current;
      const palette = BOSS_PALETTES[p.bossId];
      const isTribulation = p.bossId === 'heavenly_tribulation';

      // Hitstop (45ms crisp impact) & K.O. slow-mo
      let dt = rawDt;
      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - rawDt);
        dt = rawDt * 0.06;
      } else if (s.koSlowmoTimer > 0) {
        s.koSlowmoTimer = Math.max(0, s.koSlowmoTimer - rawDt);
        dt = rawDt * 0.28;
      }

      elapsedSim += dt;
      if (p.status !== 'playing') {
        s.koElapsed = Math.min(1.6, s.koElapsed + dt);
      }

      // Distant sky lightning for Heavenly Tribulation & Godzilla Atomic Ash-Storm
      if ((isTribulation || p.bossId === 'atomic_kaiju') && !reducedMotion) {
        s.nextDistantFlash -= rawDt;
        if (s.nextDistantFlash <= 0) {
          s.distantLightningFlash = 0.92;
          s.nextDistantFlash =
            p.bossId === 'atomic_kaiju'
              ? 1.4 + Math.random() * 2.0
              : 1.6 + Math.random() * 2.4;
        }
        s.distantLightningFlash = Math.max(0, s.distantLightningFlash - rawDt * 3.8);
      } else {
        s.distantLightningFlash = 0;
      }

      // Smooth HP & Delayed White Trail
      s.displayPlayerHp += (p.playerHp - s.displayPlayerHp) * Math.min(1, rawDt * 18);
      s.displayBotHp += (p.botHp - s.displayBotHp) * Math.min(1, rawDt * 18);

      if (s.playerTrailHold > 0) {
        s.playerTrailHold = Math.max(0, s.playerTrailHold - rawDt);
      } else {
        s.trailPlayerHp += (p.playerHp - s.trailPlayerHp) * Math.min(1, rawDt * 4.5);
      }
      if (s.botTrailHold > 0) {
        s.botTrailHold = Math.max(0, s.botTrailHold - rawDt);
      } else {
        s.trailBotHp += (p.botHp - s.trailBotHp) * Math.min(1, rawDt * 4.5);
      }

      // Spring-back character kinetics
      const decayFast = Math.pow(0.0008, dt);
      const decaySwing = Math.pow(0.00035, dt);
      s.playerOffsetX *= decayFast;
      s.playerJumpY *= decayFast;
      s.playerLean *= decayFast;
      s.playerSwing *= decaySwing;
      s.botOffsetX *= decayFast;
      s.botLean *= decayFast;
      s.botSwing *= decaySwing;
      s.playerFlash = Math.max(0, s.playerFlash - rawDt);
      s.botFlash = Math.max(0, s.botFlash - rawDt);
      s.playerAuraBurst = Math.max(0, s.playerAuraBurst - rawDt * 1.4);
      s.botAuraBurst = Math.max(0, s.botAuraBurst - rawDt * 1.4);
      s.fastKillDimTimer = Math.max(0, s.fastKillDimTimer - rawDt);
      s.critFlashTimer = Math.max(0, s.critFlashTimer - rawDt);
      if (s.critFlashTimer === 0) s.critFlashAlpha = 0;
      s.redVignetteFlash = Math.max(0, s.redVignetteFlash - rawDt * 1.6);
      s.shieldCrackLife = Math.max(0, s.shieldCrackLife - rawDt);
      s.comboBadgeScale += (1 - s.comboBadgeScale) * Math.min(1, rawDt * 11);

      // Update drifting clouds & rising qi motes
      if (!reducedMotion) {
        for (const c of s.clouds) {
          c.x += c.speed * dt;
          if (c.x - c.w > width + 20) {
            c.x = -c.w - 15;
          }
        }
        for (const m of s.qiMotes) {
          m.x += (m.vx + Math.sin(elapsedSim * 1.5 + m.phase) * 6) * dt;
          m.y += m.vy * dt;
          if (m.y < -10) {
            m.y = height + 8;
            m.x = Math.random() * width;
          }
          if (m.x < -10) m.x = width + 8;
          if (m.x > width + 10) m.x = -8;
        }
      }

      // Camera shake offset
      let shakeX = 0;
      let shakeY = 0;
      if (s.shakeTime > 0 && !reducedMotion) {
        s.shakeTime = Math.max(0, s.shakeTime - rawDt);
        const ratio = s.shakeMaxTime > 0 ? s.shakeTime / s.shakeMaxTime : 0;
        const mag = s.shakeMag * ratio;
        shakeX = (Math.random() - 0.5) * 2 * mag;
        shakeY = (Math.random() - 0.5) * 2 * mag;
      }

      const { centerX, horizonY, floorY, playerBaseX, botBaseX, charScale } =
        computeArenaLayout(width, height);
      const playerX = playerBaseX + s.playerOffsetX;
      const botX = botBaseX + s.botOffsetX;

      // Sync live combatant anchors for PixelFX followTarget callbacks
      s.livePlayerX = playerX;
      s.livePlayerY = floorY - 34 * charScale;
      s.liveBotX = botX;
      s.liveBotY = isTribulation ? height * 0.36 : floorY - 34 * charScale;
      s.liveFloorY = floorY;
      s.liveCharScale = charScale;

      const playerDefeated = p.status === 'defeat' ? Math.min(1, s.koElapsed * 2) : 0;
      const botDefeated = p.status === 'victory' ? Math.min(1, s.koElapsed * 2) : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // --- LAYER 1: OFF-SCREEN CACHED 4-ARENA 2D BACKDROP ---
      drawCachedArenaBackground(ctx, {
        bossId: p.bossId,
        width,
        height,
        floorY,
        time: elapsedSim,
        isDark,
        distantLightningFlash: s.distantLightningFlash,
      });

      // --- LAYER 2: RISING SPIRIT QI MOTES ---
      for (const m of s.qiMotes) {
        const pulse = 0.65 + 0.35 * Math.sin(elapsedSim * 2.8 + m.phase);
        ctx.save();
        ctx.globalAlpha = m.alpha * pulse * (isDark ? 0.9 : 0.65);
        ctx.fillStyle =
          p.bossId === 'demon_lord'
            ? m.tint > 0.45
              ? '#fb7185'
              : '#fde047'
            : p.bossId === 'heavenly_tribulation'
              ? m.tint > 0.5
                ? '#d8b4fe'
                : '#fef08a'
              : p.bossId === 'atomic_kaiju'
                ? m.tint > 0.45
                  ? '#38bdf8'
                  : '#94a3b8'
                : p.bossId === 'nine_tailed_fox'
                  ? m.tint > 0.45
                    ? '#f472b6'
                    : '#d8b4fe'
                  : p.bossId === 'sun_wukong' || p.bossId === 'giant_ape'
                    ? m.tint > 0.45
                      ? '#fbbf24'
                      : '#fb923c'
                    : m.tint > 0.35
                      ? '#5eead4'
                      : '#fde047';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // --- LAYER 3: CĂN BA ĐẠI TRẬN (√3) FLOOR FORMATION & LIGHT PILLAR ---
      for (let i = s.grandFormations.length - 1; i >= 0; i--) {
        const gf = s.grandFormations[i];
        gf.life -= dt;
        if (gf.life <= 0) {
          s.grandFormations.splice(i, 1);
          continue;
        }
        const prog = 1 - gf.life / gf.maxLife;
        const alpha = prog < 0.2 ? prog / 0.2 : Math.max(0, gf.life / (gf.maxLife * 0.8));

        // Giant Bagua √3 ground formation
        ctx.save();
        ctx.translate(gf.x, gf.y + 2);
        ctx.scale(1, 0.3);
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.6;
        ctx.rotate(elapsedSim * 1.8);
        ctx.beginPath();
        ctx.arc(0, 0, gf.radius, 0, Math.PI * 2);
        strokeGlowPath('#c084fc', 10, 0.48);
        ctx.stroke();
        ctx.strokeStyle = '#c084fc';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          const px = Math.cos(a) * gf.radius * 0.82;
          const py = Math.sin(a) * gf.radius * 0.82;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.font = `900 ${Math.round(32 * charScale)}px ui-serif, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.fillText('√3', 0, 0);
        ctx.restore();

        // Towering Celestial Light Pillar enveloping Boss
        ctx.save();
        ctx.globalAlpha = alpha * 0.78;
        const pillarW = gf.radius * 1.15 * (0.85 + Math.sin(prog * Math.PI) * 0.25);
        const pGrad = ctx.createLinearGradient(gf.x - pillarW / 2, 0, gf.x + pillarW / 2, 0);
        pGrad.addColorStop(0, 'rgba(192, 132, 252, 0)');
        pGrad.addColorStop(0.25, 'rgba(192, 132, 252, 0.52)');
        pGrad.addColorStop(0.5, 'rgba(254, 249, 195, 0.92)');
        pGrad.addColorStop(0.75, 'rgba(192, 132, 252, 0.52)');
        pGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(gf.x - pillarW / 2, gf.pillarTopY, pillarW, gf.y - gf.pillarTopY + 6);
        ctx.restore();
      }

      const isGokuHero = p.heroId === 'goku';
      const gokuForm = getGokuForm(p.combo, p.totalQuestions);

      // Subtle dark cosmic galaxy backdrop behind combatants during MUI Supreme Kamehameha
      if (isGokuHero) {
        drawGokuCosmicBackdrop(ctx, s.gokuVfx, {
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // --- LAYER 4: QINGGONG / SON GOKU AFTERIMAGE GHOSTS ---
      if (isGokuHero) {
        updateAndDrawGokuAfterimages(ctx, s.gokuVfx, dt, charScale, elapsedSim);
      } else {
        for (let i = s.afterimages.length - 1; i >= 0; i--) {
          const g = s.afterimages[i];
          g.life -= dt;
          if (g.life <= 0) {
            s.afterimages.splice(i, 1);
            continue;
          }
          drawPlayerCultivator({
            x: g.x,
            floorY: g.y,
            jumpY: g.jumpY,
            scale: charScale,
            time: elapsedSim,
            lean: g.lean,
            swing: g.swing,
            flashAlpha: 0,
            auraIntensity: 0,
            combo: p.combo,
            defeatedProg: 0,
            ghostAlpha: (g.life / g.maxLife) * 0.36,
            ghostColor: g.color,
          });
        }
      }

      // --- LAYER 2 (PIXELFX BEHIND): Auras, Rune Circles, Dash Afterimages & Ground Dust ---
      const vfxEngine = vfxEngineRef.current;
      if (vfxEngine) {
        vfxEngine.update(dt);
        vfxEngine.render(ctx, 'behind');
      }

      // --- LAYER 5: MAIN COMBATANTS ---
      if (isGokuHero) {
        drawSonGoku(ctx, {
          x: playerX,
          floorY,
          jumpY: s.playerJumpY,
          scale: charScale,
          time: elapsedSim,
          lean: s.playerLean,
          swing: s.playerSwing,
          flashAlpha: s.playerFlash,
          auraIntensity: s.playerAuraBurst,
          form: gokuForm,
          pose: s.gokuVfx.activePose,
          defeatedProg: playerDefeated,
          isDark,
        });
      } else {
        drawFangYuan(ctx, {
          x: playerX,
          floorY,
          jumpY: s.playerJumpY,
          scale: charScale,
          time: elapsedSim,
          lean: s.playerLean,
          swing: s.playerSwing,
          flashAlpha: s.playerFlash,
          auraIntensity: s.playerAuraBurst,
          combo: p.combo,
          defeatedProg: playerDefeated,
        });
      }

      const commonBeastOpts: BeastBossDrawOpts = {
        x: botX,
        floorY,
        scale: charScale,
        time: elapsedSim,
        lean: s.botLean,
        swing: s.botSwing,
        flashAlpha: s.botFlash,
        auraIntensity: s.botAuraBurst,
        attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
        defeatedProg: botDefeated,
      };

      if (isCultivatorHighBoss(p.bossId)) {
        drawCultivatorHighBoss(ctx, {
          bossId: p.bossId,
          x: botX,
          floorY,
          y: p.bossId === 'heavenly_tribulation' ? height * 0.36 : undefined,
          scale: charScale,
          time: elapsedSim,
          lean: s.botLean,
          swing: s.botSwing,
          flashAlpha: s.botFlash,
          auraIntensity: s.botAuraBurst,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          defeatedProg: botDefeated,
          skillIndex: s.cultivatorHighVfx.activeSkillIndex,
        });
      } else if (isTribulation) {
        drawTribulationCloudBoss({
          x: botX,
          y: height * 0.34,
          scale: charScale,
          time: elapsedSim,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          flashAlpha: s.botFlash,
          defeatedProg: botDefeated,
        });
      } else if (isMythicBeastBoss(p.bossId)) {
        drawMythicBeastBoss(ctx, {
          bossId: p.bossId,
          x: botX,
          floorY,
          scale: charScale,
          time: elapsedSim,
          lean: s.botLean,
          swing: s.botSwing,
          flashAlpha: s.botFlash,
          auraIntensity: s.botAuraBurst,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          defeatedProg: botDefeated,
          skillIndex: s.mythicBeastVfx.activeSkillIndex,
        });
      } else if (isLegendaryBoss(p.bossId)) {
        drawLegendaryBoss(ctx, {
          bossId: p.bossId,
          x: botX,
          floorY,
          canvasHeight: height,
          scale: charScale,
          time: elapsedSim,
          lean: s.botLean,
          swing: s.botSwing,
          flashAlpha: s.botFlash,
          auraIntensity: s.botAuraBurst,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          defeatedProg: botDefeated,
          skillIndex: s.legendaryVfx.activeSkillIndex,
          atomicChargeProgress: s.legendaryVfx.atomicChargeProgress,
          atomicBeamActive: s.legendaryVfx.atomicBeamActive,
        });
      } else if (isCultivatorLowBoss(p.bossId)) {
        drawCultivatorLowBoss(ctx, {
          bossId: p.bossId,
          x: botX,
          floorY,
          scale: charScale,
          time: elapsedSim,
          lean: s.botLean,
          swing: s.botSwing,
          flashAlpha: s.botFlash,
          auraIntensity: s.botAuraBurst,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          defeatedProg: botDefeated,
          skillIndex: s.cultivatorLowVfx.activeSkillIndex,
        });
      } else {
        drawHumanoidBoss({
          bossId: p.bossId as Exclude<XianxiaBossId, 'heavenly_tribulation'>,
          x: botX,
          floorY,
          scale: charScale,
          time: elapsedSim,
          lean: s.botLean,
          swing: s.botSwing,
          flashAlpha: s.botFlash,
          auraIntensity: s.botAuraBurst,
          attackProgress: p.status === 'playing' ? p.bossAttackProgress : 0,
          defeatedProg: botDefeated,
        });
      }

      // --- LAYER 6: JADE PROTECTIVE BARRIER SHATTER ---
      if (s.shieldCrackLife > 0) {
        const a = s.shieldCrackLife / 0.28;
        const sx = playerBaseX + 16 * charScale;
        const sy = floorY - 34 * charScale;
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = '#5eead4';
        ctx.fillStyle = 'rgba(94, 234, 212, 0.2)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 26 * charScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Shatter cracks
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 12 * charScale, sy - 14 * charScale);
        ctx.lineTo(sx + 2 * charScale, sy);
        ctx.lineTo(sx + 14 * charScale, sy + 12 * charScale);
        ctx.moveTo(sx + 2 * charScale, sy);
        ctx.lineTo(sx - 14 * charScale, sy + 10 * charScale);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = s.jadeShards.length - 1; i >= 0; i--) {
        const sh = s.jadeShards[i];
        sh.life -= dt;
        if (sh.life <= 0) {
          s.jadeShards.splice(i, 1);
          continue;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 290 * dt;
        sh.rot += sh.vRot * dt;
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.globalAlpha = Math.max(0, sh.life / sh.maxLife);
        ctx.fillStyle = 'rgba(153, 246, 228, 0.9)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -sh.size);
        ctx.lineTo(sh.size * 0.72, sh.size * 0.45);
        ctx.lineTo(-sh.size * 0.6, sh.size * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // --- LAYER 7: COMBAT VFX (INK SLASHES, X-SLASH, NGỰ KIẾM RIBBONS, BOSS SWORDS, LIGHTNING) ---
      for (let i = s.shockwaves.length - 1; i >= 0; i--) {
        const sw = s.shockwaves[i];
        sw.life -= dt;
        if (sw.life <= 0) {
          s.shockwaves.splice(i, 1);
          continue;
        }
        const prog = 1 - sw.life / sw.maxLife;
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.82;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3.5 * (1 - prog) + 0.8;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, 10 + prog * sw.maxRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ink-Wash Crescent Sword Qi (Black ink outer brush + luminous jade/crimson inner core)
      for (let i = s.inkSlashes.length - 1; i >= 0; i--) {
        const sl = s.inkSlashes[i];
        sl.life -= dt;
        if (sl.life <= 0) {
          s.inkSlashes.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, sl.life / sl.maxLife);
        const expand = (1 - alpha) * 10;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = 'round';

        // Outer calligraphy ink edge
        ctx.strokeStyle = sl.outerInk;
        ctx.lineWidth = sl.thickness * 1.45 * alpha + 2.5;
        ctx.beginPath();
        ctx.arc(sl.cx, sl.cy, sl.radius + expand, sl.startAngle, sl.endAngle);
        ctx.stroke();

        // Luminous spirit qi mid layer (2-pass additive glow)
        ctx.strokeStyle = sl.qiGlow;
        ctx.lineWidth = sl.thickness * 0.9 * alpha + 1.5;
        strokeGlowPath(sl.qiGlow, sl.thickness * 1.9 * alpha + 6, 0.38);
        ctx.stroke();

        // Pure white glowing spine
        ctx.strokeStyle = sl.coreColor;
        ctx.lineWidth = sl.thickness * 0.35 * alpha + 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // Steward Dual-Blade X-Cross Slash
      for (let i = s.crossSlashes.length - 1; i >= 0; i--) {
        const xs = s.crossSlashes[i];
        xs.life -= dt;
        if (xs.life <= 0) {
          s.crossSlashes.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, xs.life / xs.maxLife);
        const r = xs.size * (0.85 + (1 - alpha) * 0.3);
        ctx.save();
        ctx.translate(xs.x, xs.y);
        ctx.globalAlpha = alpha;
        ctx.lineCap = 'round';
        ctx.strokeStyle = xs.color;
        ctx.lineWidth = 9 * alpha + 2;
        ctx.beginPath();
        ctx.moveTo(-r, -r * 0.82);
        ctx.lineTo(r, r * 0.82);
        ctx.moveTo(r, -r * 0.82);
        ctx.lineTo(-r, r * 0.82);
        strokeGlowPath(xs.color, 18 * alpha + 5, 0.4);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * alpha + 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // Ngự Kiếm Thuật: 3 Flying Swords curving along silky light ribbons
      for (let i = s.flyingSwords.length - 1; i >= 0; i--) {
        const fs = s.flyingSwords[i];
        fs.elapsed += dt;
        if (fs.elapsed < fs.delay) continue;
        const t = Math.min(1, (fs.elapsed - fs.delay) / fs.duration);
        const pos = evalQuadBezier(t, fs.p0x, fs.p0y, fs.p1x, fs.p1y, fs.p2x, fs.p2y);
        fs.trail.push(pos);
        if (fs.trail.length > 14) fs.trail.shift();

        // Silky luminous ribbon
        if (fs.trail.length > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = fs.color;
          ctx.lineWidth = 5 * (1 - t * 0.35);
          ctx.beginPath();
          fs.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          strokeGlowPath(fs.color, 11 * (1 - t * 0.35), 0.38);
          ctx.stroke();
          ctx.strokeStyle = fs.coreColor;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        // Flying sword head
        if (t < 1 && fs.trail.length >= 2) {
          const prev = fs.trail[fs.trail.length - 2];
          const ang = Math.atan2(pos.y - prev.y, pos.x - prev.x);
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(ang);
          stampGlow(2, 0, 12, fs.color, 0.55);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(14, 0);
          ctx.lineTo(-4, -3);
          ctx.lineTo(-10, 0);
          ctx.lineTo(-4, 3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (fs.elapsed >= fs.delay + fs.duration + 0.16) {
          s.flyingSwords.splice(i, 1);
        }
      }

      // Elder Boss Flying Sword Projectiles
      for (let i = s.bossProjectiles.length - 1; i >= 0; i--) {
        const bp = s.bossProjectiles[i];
        bp.life -= dt;
        if (bp.life <= 0) {
          s.bossProjectiles.splice(i, 1);
          continue;
        }
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.rotate(bp.angle);
        ctx.globalAlpha = Math.min(1, (bp.life / bp.maxLife) * 1.6);
        stampGlow(4, 0, 14, bp.color, 0.45);
        ctx.strokeStyle = bp.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(14, 0);
        strokeGlowPath(bp.color, 8, 0.4);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(2, -3.2);
        ctx.lineTo(-6, 0);
        ctx.lineTo(2, 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Branching Lightning Bolts (Cửu Tiêu Thần Lôi & Cửu Trọng Thiên Lôi)
      for (let i = s.lightnings.length - 1; i >= 0; i--) {
        const bolt = s.lightnings[i];
        bolt.life -= dt;
        if (bolt.life <= 0) {
          s.lightnings.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, bolt.life / bolt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = bolt.width * alpha + 1.5;
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        strokeGlowPath(bolt.color, bolt.width * 2.4 * alpha + 6, 0.45);
        ctx.stroke();

        // Forked sub-branches
        ctx.lineWidth = Math.max(1.2, bolt.width * 0.45 * alpha);
        bolt.subBranches.forEach((branch) => {
          ctx.beginPath();
          branch.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          strokeGlowPath(bolt.color, Math.max(4, bolt.width * 1.2 * alpha + 2), 0.34);
          ctx.stroke();
        });

        // Pure core
        ctx.strokeStyle = bolt.coreColor;
        ctx.lineWidth = Math.max(1.1, bolt.width * 0.36 * alpha);
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Giant Ape Seismic Ground Shockwave & Cracks
      for (let i = s.seismicWaves.length - 1; i >= 0; i--) {
        const sw = s.seismicWaves[i];
        sw.life -= dt;
        if (sw.life <= 0) {
          s.seismicWaves.splice(i, 1);
          continue;
        }
        const prog = 1 - sw.life / sw.maxLife;
        const alpha = Math.max(0, sw.life / sw.maxLife);
        const headX = sw.startX + (sw.endX - sw.startX) * Math.min(1, prog * 1.45);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4.2 * alpha + 1.2;
        ctx.beginPath();
        ctx.moveTo(sw.startX, sw.floorY);
        const steps = 8;
        for (let k = 1; k <= steps; k++) {
          const frac = k / steps;
          const cx = sw.startX + (headX - sw.startX) * frac;
          const cy = sw.floorY + (k % 2 === 0 ? -4 : 4) * charScale * alpha;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();

        // Rising ground shock crest at wave front
        const crestGrad = ctx.createRadialGradient(headX, sw.floorY, 2, headX, sw.floorY - 6 * charScale, 28 * charScale);
        crestGrad.addColorStop(0, `rgba(254, 240, 138, ${alpha * 0.95})`);
        crestGrad.addColorStop(0.5, `rgba(249, 115, 22, ${alpha * 0.65})`);
        crestGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = crestGrad;
        ctx.beginPath();
        ctx.arc(headX, sw.floorY - 4 * charScale, 28 * charScale, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Giant Ape Flying Jagged Rock Debris
      for (let i = s.rockDebris.length - 1; i >= 0; i--) {
        const rk = s.rockDebris[i];
        rk.life -= dt;
        if (rk.life <= 0) {
          s.rockDebris.splice(i, 1);
          continue;
        }
        rk.x += rk.vx * dt;
        rk.y += rk.vy * dt;
        rk.vy += 420 * dt;
        rk.rot += rk.vRot * dt;
        ctx.save();
        ctx.translate(rk.x, rk.y);
        ctx.rotate(rk.rot);
        ctx.globalAlpha = Math.max(0, rk.life / rk.maxLife);
        ctx.fillStyle = rk.color;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-rk.size, -rk.size * 0.4);
        ctx.lineTo(0, -rk.size);
        ctx.lineTo(rk.size * 0.9, -rk.size * 0.2);
        ctx.lineTo(rk.size * 0.5, rk.size * 0.8);
        ctx.lineTo(-rk.size * 0.7, rk.size * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Nine-Tailed Fox Arcing Fox-Fire Orbs (Hồ Hỏa) with Glowing Comet Trails
      for (let i = s.foxFireOrbs.length - 1; i >= 0; i--) {
        const orb = s.foxFireOrbs[i];
        orb.elapsed += dt;
        if (orb.elapsed < orb.delay) continue;
        const t = Math.min(1, (orb.elapsed - orb.delay) / orb.duration);
        const pos = evalQuadBezier(t, orb.p0x, orb.p0y, orb.p1x, orb.p1y, orb.p2x, orb.p2y);
        orb.trail.push(pos);
        if (orb.trail.length > 14) orb.trail.shift();

        ctx.save();
        // Luminous comet tail
        if (orb.trail.length >= 2) {
          for (let k = 1; k < orb.trail.length; k++) {
            const ratio = k / orb.trail.length;
            ctx.strokeStyle = orb.color;
            ctx.globalAlpha = ratio * 0.78 * (1 - t * 0.25);
            ctx.lineWidth = 2 + ratio * 7 * charScale;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(orb.trail[k - 1].x, orb.trail[k - 1].y);
            ctx.lineTo(orb.trail[k].x, orb.trail[k].y);
            ctx.stroke();
          }
        }
        // Bright fox-fire core orb
        ctx.globalAlpha = Math.max(0.2, 1 - t * 0.2);
        const orbR = 9 * charScale;
        const orbGrad = ctx.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, orbR * 2);
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.35, orb.color);
        orbGrad.addColorStop(1, 'rgba(236, 72, 153, 0)');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, orbR * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (t >= 1) {
          s.foxFireOrbs.splice(i, 1);
        }
      }

      // Azure Dragon Breath (Long Tức) & Godzilla Atomic Breath Energy Beams!
      for (let i = s.energyBeams.length - 1; i >= 0; i--) {
        const bm = s.energyBeams[i];
        bm.life -= dt;
        if (bm.life <= 0) {
          s.energyBeams.splice(i, 1);
          continue;
        }
        const prog = 1 - bm.life / bm.maxLife;
        const env = prog < 0.14 ? prog / 0.14 : Math.max(0, bm.life / (bm.maxLife * 0.86));
        const dx = bm.x1 - bm.x0;
        const dy = bm.y1 - bm.y0;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const beamH = bm.width * (0.75 + env * 0.45);

        ctx.save();
        ctx.translate(bm.x0, bm.y0);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(1, env * 1.1);

        // Outer plasma glow sheath (additive wide aura + crisp bright core)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.38;
        ctx.fillStyle = bm.outerColor;
        ctx.fillRect(0, -beamH * 1.38, len, beamH * 2.76);
        ctx.restore();
        const outerGrad = ctx.createLinearGradient(0, -beamH, 0, beamH);
        outerGrad.addColorStop(0, 'rgba(0,0,0,0)');
        outerGrad.addColorStop(0.2, bm.outerColor);
        outerGrad.addColorStop(0.5, bm.midColor);
        outerGrad.addColorStop(0.8, bm.outerColor);
        outerGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = outerGrad;
        ctx.fillRect(0, -beamH, len, beamH * 2);

        // Blinding white inner beam core with slight pulse wobble
        ctx.fillStyle = bm.coreColor;
        const coreH = beamH * (0.36 + Math.sin(elapsedSim * 45) * 0.05);
        ctx.fillRect(0, -coreH, len, coreH * 2);

        // Traveling plasma shockwave rings along the beam (especially dramatic for Godzilla Atomic Breath!)
        const ringCount = bm.isAtomic ? 5 : 3;
        for (let r = 0; r < ringCount; r++) {
          const rx = ((prog * 2.4 + r / ringCount) % 1) * len;
          ctx.strokeStyle = bm.coreColor;
          ctx.lineWidth = bm.isAtomic ? 2.8 : 2.0;
          ctx.beginPath();
          ctx.ellipse(rx, 0, beamH * 0.28, beamH * (bm.isAtomic ? 1.15 : 0.88), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Muzzle flare at mouth origin
        const flareR = beamH * 1.45;
        const flareGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, flareR);
        flareGrad.addColorStop(0, '#ffffff');
        flareGrad.addColorStop(0.45, bm.midColor);
        flareGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(0, 0, flareR, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Sun Wukong Colossal Enlarged Ruyi Jingu Bang Sky Slam!
      for (let i = s.giantStaffSlams.length - 1; i >= 0; i--) {
        const gs = s.giantStaffSlams[i];
        gs.life -= dt;
        if (gs.life <= 0) {
          s.giantStaffSlams.splice(i, 1);
          continue;
        }
        const prog = 1 - gs.life / gs.maxLife;
        // Fast downward slam in first 22% of duration, then holds & fades with golden shock radiance
        const dropFrac = Math.min(1, prog / 0.22);
        const easedDrop = 1 - Math.pow(1 - dropFrac, 3);
        const bottomY = gs.topY + (gs.floorY - gs.topY) * easedDrop;
        const alpha = prog < 0.7 ? 1 : Math.max(0, (1 - prog) / 0.3);
        const wStaff = gs.width;

        ctx.save();
        ctx.globalAlpha = alpha;
        // Blazing golden aura around the giant pillar (fast additive sheath)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.32;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(gs.x - wStaff * 0.85, gs.topY, wStaff * 1.7, Math.max(10, bottomY - gs.topY));
        ctx.restore();
        const shaftGrad = ctx.createLinearGradient(gs.x - wStaff / 2, 0, gs.x + wStaff / 2, 0);
        shaftGrad.addColorStop(0, '#7f1d1d');
        shaftGrad.addColorStop(0.35, '#dc2626');
        shaftGrad.addColorStop(0.6, '#f87171');
        shaftGrad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = shaftGrad;
        ctx.fillRect(gs.x - wStaff / 2, gs.topY, wStaff, Math.max(10, bottomY - gs.topY));

        // Ornate golden bottom ferrule band slamming into dais
        const capH = 22 * charScale;
        const capGrad = ctx.createLinearGradient(gs.x - wStaff * 0.62, 0, gs.x + wStaff * 0.62, 0);
        capGrad.addColorStop(0, '#b45309');
        capGrad.addColorStop(0.5, '#fef08a');
        capGrad.addColorStop(1, '#b45309');
        ctx.fillStyle = capGrad;
        ctx.fillRect(gs.x - wStaff * 0.62, bottomY - capH, wStaff * 1.24, capH);

        // Impact golden light burst when staff hits floor
        if (dropFrac >= 0.95) {
          const burstR = 46 * charScale * (0.7 + prog * 0.7);
          const bGrad = ctx.createRadialGradient(gs.x, gs.floorY, 2, gs.x, gs.floorY, burstR);
          bGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          bGrad.addColorStop(0.4, `rgba(253, 224, 71, ${alpha * 0.85})`);
          bGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(gs.x, gs.floorY - 4 * charScale, burstR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Son Goku 4-Form Transformation Pillars, Kamehameha Beams & MUI Blitz VFX
      if (isGokuHero) {
        updateAndDrawGokuVfx(ctx, s.gokuVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
          charScale,
        });
      } else {
        updateAndDrawFangYuanVfx(ctx, s.fangYuanVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // Pack 1 Cultivator Bosses (outer_disciple, steward, core_disciple) 9-skill VFX & callout
      if (isCultivatorLowBoss(p.bossId)) {
        updateAndDrawCultivatorLowBossVfx(ctx, s.cultivatorLowVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // Pack 2 Bosses (elder, demon_lord, heavenly_tribulation) 9-skill VFX & callout
      if (isCultivatorHighBoss(p.bossId)) {
        updateAndDrawCultivatorHighBossVfx(ctx, s.cultivatorHighVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // Pack 3 Mythic Beast Bosses (giant_ape, nine_tailed_fox, azure_dragon) 9-skill VFX & callout
      if (isMythicBeastBoss(p.bossId)) {
        updateAndDrawMythicBeastBossVfx(ctx, s.mythicBeastVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // Pack 4 Legendary Bosses (sun_wukong, atomic_kaiju) 6-skill VFX & callout
      if (isLegendaryBoss(p.bossId)) {
        updateAndDrawLegendaryBossVfx(ctx, s.legendaryVfx, {
          dt,
          rawDt,
          elapsedSim,
          width,
          height,
        });
      }

      // Qi Sparks
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          s.sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += sp.gravity * dt;
        const alpha = Math.max(0, sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (sp.isStreak) {
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = Math.max(1.3, sp.radius * 0.72);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
          ctx.stroke();
        } else {
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // --- LAYER 4 (PIXELFX FRONT): Slashes, Beams, Projectiles, Lightning, Explosions & Shields ---
      if (vfxEngine) {
        vfxEngine.render(ctx, 'front');
      }

      // Reset camera shake before full-screen flash / HUD / Calligraphy
      ctx.translate(-shakeX, -shakeY);

      // Son Goku full-screen speed lines, impact flash & top skill callout badge
      if (isGokuHero) {
        drawGokuOverlayEffects(ctx, s.gokuVfx, { rawDt, width, height });
      }

      // Crisp short impact flash on critical hits, high combos & Boss K.O.
      if (s.critFlashTimer > 0 && s.critFlashAlpha > 0 && !reducedMotion) {
        const flashRatio = s.critFlashMaxTime > 0 ? s.critFlashTimer / s.critFlashMaxTime : 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = flashRatio * s.critFlashAlpha;
        ctx.fillStyle = s.critFlashColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // --- LAYER 8: THUẤN SÁT 80ms DIM + FULL-FRAME GOLDEN SWORD-SLASH ---
      if (s.fastKillDimTimer > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(2, 6, 23, ${(s.fastKillDimTimer / 0.085) * 0.52})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      for (let i = s.fastKillSlashes.length - 1; i >= 0; i--) {
        const fk = s.fastKillSlashes[i];
        fk.life -= rawDt;
        if (fk.life <= 0) {
          s.fastKillSlashes.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, fk.life / fk.maxLife);
        ctx.save();
        ctx.translate(centerX, fk.y);
        ctx.rotate(fk.angle);
        ctx.globalAlpha = alpha;

        // Golden outer light beam slicing full screen width
        const grad = ctx.createLinearGradient(-width * 0.55, 0, width * 0.55, 0);
        grad.addColorStop(0, 'rgba(251, 191, 36, 0)');
        grad.addColorStop(0.18, '#f59e0b');
        grad.addColorStop(0.5, '#fef08a');
        grad.addColorStop(0.82, '#f59e0b');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');

        ctx.fillStyle = grad;
        const halfH = 7 * alpha + 1.5;
        ctx.beginPath();
        ctx.moveTo(-width * 0.55, 0);
        ctx.lineTo(0, -halfH);
        ctx.lineTo(width * 0.55, 0);
        ctx.lineTo(0, halfH);
        ctx.closePath();
        ctx.fill();
        strokeGlowPath('#f59e0b', 10 * alpha + 2, 0.36);

        // Blazing white blade line
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-width * 0.48, -1.2 * alpha, width * 0.96, 2.4 * alpha);
        ctx.restore();
      }

      // Red damage vignette on Player hit
      if (s.redVignetteFlash > 0.01) {
        ctx.save();
        const vig = ctx.createRadialGradient(
          centerX,
          height / 2,
          Math.min(width, height) * 0.28,
          centerX,
          height / 2,
          Math.max(width, height) * 0.68,
        );
        vig.addColorStop(0, 'rgba(225, 29, 72, 0)');
        vig.addColorStop(1, `rgba(225, 29, 72, ${s.redVignetteFlash * 0.72})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // --- LAYER 9: FLOATING CALLIGRAPHY & DAMAGE CALLOUTS ---
      for (let i = s.callouts.length - 1; i >= 0; i--) {
        const ft = s.callouts[i];
        ft.life -= rawDt;
        if (ft.life <= 0) {
          s.callouts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * rawDt;
        ft.vy *= Math.pow(0.16, rawDt);
        const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
        const age = ft.maxLife - ft.life;
        const popScale = age < 0.09 ? 0.68 + (age / 0.09) * 0.5 : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(
          Math.max(76, Math.min(width - 76, ft.x)),
          Math.max(46, ft.y),
        );
        ctx.scale(ft.scale * popScale, ft.scale * popScale);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = ft.isCalligraphy
          ? '900 15px ui-serif, Georgia, Cambria, serif'
          : '900 14px ui-monospace, SFMono-Regular, Menlo, monospace';
        strokeTextWithHalo(ft.text, 0, 0, ft.glowColor, 3.6, 0.48);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);

        if (ft.subtext) {
          ctx.font = '900 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.strokeText(ft.subtext, 0, 16);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(ft.subtext, 0, 16);
        }
        ctx.restore();
      }

      // --- LAYER 10: XIANXIA JADE PLAQUE HUD ---
      const padX = Math.max(12, Math.min(26, width * 0.04));
      const hudY = 23;
      const centerW = Math.min(106, Math.max(78, width * 0.19));
      const barW = Math.max(78, (width - padX * 2 - centerW - 16) / 2);

      const gokuMeta = GOKU_FORM_META[gokuForm];
      drawJadeHpPlaque({
        x: padX,
        y: hudY,
        w: barW,
        h: 14,
        hp: s.displayPlayerHp,
        trailHp: s.trailPlayerHp,
        maxHp: p.maxHp,
        fillStart:
          p.playerHp <= p.maxHp * 0.3
            ? '#be123c'
            : isGokuHero
              ? gokuMeta.hpStart
              : '#0f766e',
        fillEnd:
          p.playerHp <= p.maxHp * 0.3
            ? '#fb7185'
            : isGokuHero
              ? gokuMeta.hpEnd
              : '#2dd4bf',
        title: isGokuHero ? 'SON GOKU' : 'PHƯƠNG NGUYÊN',
        subtitle: '',
        alignRight: false,
        isDark,
        hitFlash: s.playerFlash,
      });

      if (isGokuHero) {
        drawGokuHudExtras(ctx, {
          barX: padX,
          barY: hudY,
          barW,
          barH: 14,
          combo: p.combo,
          form: gokuForm,
          isDark,
        });
      }

      drawJadeHpPlaque({
        x: width - padX - barW,
        y: hudY,
        w: barW,
        h: 14,
        hp: s.displayBotHp,
        trailHp: s.trailBotHp,
        maxHp: p.maxBotHp,
        fillStart: palette.hpStart,
        fillEnd: palette.hpEnd,
        title: p.bossName || palette.name,
        subtitle: p.bossRealm || palette.realm,
        alignRight: true,
        isDark,
        hitFlash: s.botFlash,
      });

      // Center Round Counter Seal
      const qCurrent = Math.min(p.totalQuestions, p.questionIndex + 1);
      ctx.save();
      const sealW = Math.min(82, centerW - 6);
      drawBeveledPlaque(ctx, centerX - sealW / 2, hudY - 5, sealW, 22, 5);
      ctx.fillStyle = 'rgba(6, 16, 28, 0.88)';
      ctx.fill();
      ctx.strokeStyle = isGokuHero
        ? gokuMeta.primaryColor
        : p.combo >= 5
          ? '#fde047'
          : 'rgba(94, 234, 212, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`Câu ${qCurrent}/${p.totalQuestions}`, centerX, hudY + 6);

      // Glowing Combo Stamp (Ấn Chương Combo) below center counter
      if (p.combo >= 2) {
        ctx.save();
        ctx.translate(centerX, hudY + 29);
        ctx.scale(s.comboBadgeScale, s.comboBadgeScale);
        const isHigh = p.combo >= 5;
        const stampText = isGokuHero
          ? `${gokuMeta.badge} x${p.combo}`
          : p.combo >= 10
            ? `ĐẠI TRẬN x${p.combo}`
            : p.combo >= 5
              ? `THẦN LÔI x${p.combo}`
              : p.combo >= 3
                ? `NGỰ KIẾM x${p.combo}`
                : `LIÊN KÍCH x${p.combo}`;
        ctx.font = '900 10.5px ui-serif, Georgia, serif';
        const stampGlowColor = isGokuHero
          ? gokuMeta.glowColor
          : p.combo >= 10
            ? '#c084fc'
            : isHigh
              ? '#f59e0b'
              : '#2dd4bf';
        strokeTextWithHalo(stampText, 0, 0, stampGlowColor, 3, 0.46);
        ctx.fillStyle = isGokuHero
          ? gokuMeta.primaryColor
          : p.combo >= 10
            ? '#f5d0fe'
            : isHigh
              ? '#fde047'
              : '#5eead4';
        ctx.fillText(stampText, 0, 0);
        ctx.restore();
      }
      ctx.restore();

      // --- LAYER 11: VICTORY / DEFEAT CALLIGRAPHY CLIMAX BANNER ---
      if (p.status !== 'playing') {
        const bannerAlpha = Math.min(1, s.koElapsed * 2.2);
        const bannerScale = 0.84 + Math.min(1, s.koElapsed * 3) * 0.16;
        const isWin = p.status === 'victory';

        ctx.save();
        ctx.globalAlpha = bannerAlpha;
        const bandH = 62;
        const bandY = height * 0.5 - bandH / 2 + 4;
        const scrollGrad = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
        scrollGrad.addColorStop(0, 'rgba(2, 6, 23, 0)');
        scrollGrad.addColorStop(0.18, 'rgba(4, 10, 22, 0.84)');
        scrollGrad.addColorStop(0.82, 'rgba(4, 10, 22, 0.84)');
        scrollGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = scrollGrad;
        ctx.fillRect(0, bandY, width, bandH);

        ctx.strokeStyle = isWin
          ? 'rgba(253, 224, 71, 0.82)'
          : 'rgba(244, 63, 94, 0.82)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(width * 0.1, bandY + 7);
        ctx.lineTo(width * 0.9, bandY + 7);
        ctx.moveTo(width * 0.1, bandY + bandH - 7);
        ctx.lineTo(width * 0.9, bandY + bandH - 7);
        ctx.stroke();

        ctx.translate(centerX, height * 0.5 + 4);
        ctx.scale(bannerScale, bannerScale);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fontSize = Math.max(15, Math.min(24, Math.round(width * 0.044)));
        ctx.font = `900 ${fontSize}px ui-serif, Georgia, Cambria, serif`;
        const headline = isWin
          ? 'CHIẾN THẮNG · ĐẮC ĐẠO'
          : 'BẠI TRẬN · TÂM MA PHẢN PHỆ';
        strokeTextWithHalo(headline, 0, 0, isWin ? '#f59e0b' : '#e11d48', 4.4, 0.56);
        ctx.fillStyle = isWin ? '#fef08a' : '#fda4af';
        ctx.fillText(headline, 0, 0);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', syncSize);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-300/80 bg-slate-100 shadow-lg ring-1 ring-white/25 dark:border-slate-700/80 dark:bg-slate-950 dark:ring-teal-400/15"
    >
      <canvas
        ref={canvasRef}
        aria-label="Sàn đấu Tu Tiên 2D"
        className="block h-full w-full"
      />
    </div>
  );
}
