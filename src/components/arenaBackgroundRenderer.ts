/**
 * Layered 2D Arena Background Renderer (Pure HTML5 Canvas 2D)
 * Strictly follows Goi_5_Background_DauTruong_2D.pdf:
 * 1. Tông Môn Tiên Sơn (sect_peak) — outer_disciple, steward, core_disciple, elder
 * 2. Lôi Trì Ma Vực (tribulation_abyss) — demon_lord, heavenly_tribulation
 * 3. Thượng Cổ Yêu Lâm & Bồng Lai Đỉnh (mythic_peach_grove) — giant_ape, nine_tailed_fox, azure_dragon, sun_wukong
 * 4. Đô Thị Đổ Nát Nguyên Tử (atomic_ruins) — atomic_kaiju
 *
 * 60fps mobile optimization:
 * - All static scenery (sky, mountains, architecture, pillars/trees, floor) is baked ONCE
 *   onto a single offscreen HTMLCanvasElement cache keyed by (arenaType, width, height, floorY).
 * - Animation loop only executes 1 drawImage(cache) + ultra-lightweight dynamic details
 *   (drifting clouds, falling peach petals, rain streaks, subtle distant lightning & lantern pulses).
 * - Soft dark center vignette (~0.15–0.20 alpha) ensures Goku, Kiếm Tu, all 11 Bosses, and VFX pop sharply.
 */

export type ArenaType =
  | 'sect_peak'
  | 'tribulation_abyss'
  | 'mythic_peach_grove'
  | 'atomic_ruins';

export function resolveArenaType(bossId: string): ArenaType {
  if (
    bossId === 'outer_disciple' ||
    bossId === 'steward' ||
    bossId === 'core_disciple' ||
    bossId === 'elder'
  ) {
    return 'sect_peak';
  }
  if (bossId === 'demon_lord' || bossId === 'heavenly_tribulation') {
    return 'tribulation_abyss';
  }
  if (bossId === 'atomic_kaiju') {
    return 'atomic_ruins';
  }
  // giant_ape, nine_tailed_fox, azure_dragon, sun_wukong
  return 'mythic_peach_grove';
}

interface ArenaCacheEntry {
  key: string;
  canvas: HTMLCanvasElement;
}

let cachedEntry: ArenaCacheEntry | null = null;

interface PetalParticle {
  x: number;
  y: number;
  speedY: number;
  driftX: number;
  phase: number;
  size: number;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

// Lightweight persistent ambient pools (tiny fixed sizes for 60fps)
const PEACH_PETALS: PetalParticle[] = Array.from({ length: 18 }, (_, i) => ({
  x: ((i * 73) % 100) / 100,
  y: ((i * 41) % 100) / 100,
  speedY: 0.055 + (i % 4) * 0.018,
  driftX: 0.032 + (i % 3) * 0.014,
  phase: i * 1.1,
  size: 2.6 + (i % 3) * 1.1,
}));

const RAIN_DROPS: RainDrop[] = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 59) % 100) / 100,
  y: ((i * 31) % 100) / 100,
  len: 10 + (i % 4) * 5,
  speed: 0.95 + (i % 5) * 0.16,
}));

export interface DrawArenaBackgroundParams {
  bossId: string;
  width: number;
  height: number;
  floorY: number;
  time: number;
  isDark: boolean;
  distantLightningFlash?: number;
}

export function drawCachedArenaBackground(
  ctx: CanvasRenderingContext2D,
  params: DrawArenaBackgroundParams,
): void {
  const { bossId, width, height, floorY, time, distantLightningFlash = 0 } = params;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const fY = Math.round(floorY);
  const arenaType = resolveArenaType(bossId);
  const key = `${arenaType}:${w}:${h}:${fY}`;

  if (!cachedEntry || cachedEntry.key !== key) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (octx) {
      bakeArenaStaticLayer(octx, arenaType, w, h, fY);
    }
    cachedEntry = { key, canvas: off };
  }

  // 1) Single GPU-fast blit of static scenery
  ctx.drawImage(cachedEntry.canvas, 0, 0, w, h);

  // 2) Lightweight animated ambient layer
  const terraceTopY = Math.min(fY - 12, h * 0.745);
  if (arenaType === 'sect_peak') {
    drawSectPeakDynamic(ctx, w, h, terraceTopY, time);
  } else if (arenaType === 'tribulation_abyss') {
    drawTribulationAbyssDynamic(ctx, w, h, terraceTopY, time, distantLightningFlash);
  } else if (arenaType === 'mythic_peach_grove') {
    drawMythicPeachGroveDynamic(ctx, w, h, terraceTopY, time);
  } else {
    drawAtomicRuinsDynamic(ctx, w, h, terraceTopY, time, distantLightningFlash);
  }
}

/* ==========================================================================
 * STATIC OFF-SCREEN BAKING
 * ========================================================================== */
function bakeArenaStaticLayer(
  ctx: CanvasRenderingContext2D,
  arenaType: ArenaType,
  w: number,
  h: number,
  floorY: number,
): void {
  // Align terrace back edge cleanly above fighters' feet so everyone stands firmly ON the floor
  const terraceTopY = Math.min(floorY - 14, h * 0.745);

  if (arenaType === 'sect_peak') {
    bakeSectPeak(ctx, w, h, terraceTopY);
  } else if (arenaType === 'tribulation_abyss') {
    bakeTribulationAbyss(ctx, w, h, terraceTopY);
  } else if (arenaType === 'mythic_peach_grove') {
    bakeMythicPeachGrove(ctx, w, h, terraceTopY);
  } else {
    bakeAtomicRuins(ctx, w, h, terraceTopY);
  }

  // Subtle combat contrast vignette over mid-sky (alpha ~0.16–0.20)
  // keeps Goku, Kiếm Tu √3, 11 Bosses, and VFX sharply readable
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.44,
    w * 0.14,
    w * 0.5,
    h * 0.48,
    Math.max(w, h) * 0.72,
  );
  vig.addColorStop(0, 'rgba(8, 10, 18, 0.14)');
  vig.addColorStop(0.65, 'rgba(8, 10, 18, 0.19)');
  vig.addColorStop(1, 'rgba(6, 7, 14, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/* --- 1. TÔNG MÔN TIÊN SƠN --- */
function bakeSectPeak(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
): void {
  // Sunset teal-blue zenith -> warm amber-peach horizon
  const sky = ctx.createLinearGradient(0, 0, 0, terraceTopY);
  sky.addColorStop(0, '#12293c');
  sky.addColorStop(0.42, '#2d4b5f');
  sky.addColorStop(0.76, '#c78a52');
  sky.addColorStop(1, '#f0c694');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, terraceTopY + 4);

  // Soft sunset glow halo centered between mountains
  const sunG = ctx.createRadialGradient(w * 0.52, terraceTopY * 0.76, 6, w * 0.52, terraceTopY * 0.76, w * 0.36);
  sunG.addColorStop(0, 'rgba(255, 244, 214, 0.72)');
  sunG.addColorStop(0.45, 'rgba(244, 179, 107, 0.32)');
  sunG.addColorStop(1, 'rgba(244, 179, 107, 0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, w, terraceTopY);

  // Distant atmospheric mountain silhouettes
  ctx.fillStyle = 'rgba(42, 66, 80, 0.56)';
  ctx.beginPath();
  ctx.moveTo(0, terraceTopY);
  ctx.lineTo(w * 0.08, h * 0.34);
  ctx.lineTo(w * 0.19, h * 0.52);
  ctx.lineTo(w * 0.34, h * 0.32);
  ctx.lineTo(w * 0.44, h * 0.58);
  ctx.lineTo(w * 0.56, h * 0.42);
  ctx.lineTo(w * 0.65, h * 0.54);
  ctx.lineTo(w * 0.79, h * 0.24);
  ctx.lineTo(w * 0.92, h * 0.42);
  ctx.lineTo(w, h * 0.28);
  ctx.lineTo(w, terraceTopY);
  ctx.closePath();
  ctx.fill();

  // Closer towering karst peaks on left & right framing center sky
  const drawPeak = (cx: number, baseW: number, topY: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - baseW * 0.5, terraceTopY);
    ctx.quadraticCurveTo(cx - baseW * 0.28, (topY + terraceTopY) * 0.5, cx - baseW * 0.08, topY);
    ctx.lineTo(cx + baseW * 0.09, topY + 6);
    ctx.quadraticCurveTo(cx + baseW * 0.26, (topY + terraceTopY) * 0.45, cx + baseW * 0.5, terraceTopY);
    ctx.closePath();
    ctx.fill();
  };
  drawPeak(w * 0.2, w * 0.28, h * 0.22, '#2a3a40');
  drawPeak(w * 0.81, w * 0.26, h * 0.2, '#24343a');

  // Misty waterfalls cascading down left & right cliffs
  const drawWaterfall = (x: number, y0: number, y1: number, ww: number) => {
    const wfG = ctx.createLinearGradient(0, y0, 0, y1);
    wfG.addColorStop(0, 'rgba(224, 242, 254, 0.78)');
    wfG.addColorStop(0.7, 'rgba(186, 230, 253, 0.45)');
    wfG.addColorStop(1, 'rgba(241, 245, 249, 0)');
    ctx.fillStyle = wfG;
    ctx.fillRect(x - ww * 0.5, y0, ww, y1 - y0);
  };
  drawWaterfall(w * 0.23, h * 0.42, terraceTopY - 6, Math.max(4, w * 0.011));
  drawWaterfall(w * 0.76, h * 0.39, terraceTopY - 6, Math.max(4, w * 0.012));

  // Tiny cliffside sect pavilion silhouettes
  const drawTinyPavilion = (px: number, py: number, s: number) => {
    ctx.fillStyle = '#1e2932';
    ctx.fillRect(px - 6 * s, py - 5 * s, 12 * s, 5 * s);
    ctx.beginPath();
    ctx.moveTo(px - 10 * s, py - 5 * s);
    ctx.lineTo(px, py - 11 * s);
    ctx.lineTo(px + 10 * s, py - 5 * s);
    ctx.closePath();
    ctx.fill();
  };
  drawTinyPavilion(w * 0.8, h * 0.38, Math.max(0.7, w / 480));
  drawTinyPavilion(w * 0.85, h * 0.34, Math.max(0.55, w / 560));

  // Soft sea of clouds along mountain bases
  const cloudBank = ctx.createLinearGradient(0, terraceTopY - 38, 0, terraceTopY + 8);
  cloudBank.addColorStop(0, 'rgba(246, 230, 206, 0)');
  cloudBank.addColorStop(0.6, 'rgba(246, 224, 194, 0.52)');
  cloudBank.addColorStop(1, 'rgba(214, 195, 168, 0.68)');
  ctx.fillStyle = cloudBank;
  ctx.fillRect(0, terraceTopY - 38, w, 46);

  // Ancient stone balustrade along terrace horizon (open center gap!)
  drawStoneBalustrade(ctx, w, terraceTopY, '#5b564e', '#3a3630', true);

  // Flat Octagonal Bagua / Taijitu Stone Floor (bottom ~25%)
  const floorG = ctx.createLinearGradient(0, terraceTopY, 0, h);
  floorG.addColorStop(0, '#6e6353');
  floorG.addColorStop(0.45, '#594f42');
  floorG.addColorStop(1, '#3d352b');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, terraceTopY, w, h - terraceTopY);

  // Perspective flagstone grid lines
  ctx.strokeStyle = 'rgba(28, 22, 16, 0.38)';
  ctx.lineWidth = 1.1;
  for (let i = 1; i < 4; i++) {
    const gy = terraceTopY + ((h - terraceTopY) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + i * (w * 0.08), terraceTopY);
    ctx.lineTo(w * 0.5 + i * (w * 0.145), h);
    ctx.stroke();
  }

  // Flat Perspective Octagonal Bagua & Taijitu Medallion centered on floor
  const medY = terraceTopY + (h - terraceTopY) * 0.56;
  const rx = Math.min(w * 0.28, (h - terraceTopY) * 2.5);
  const ry = (h - terraceTopY) * 0.38;
  ctx.save();
  ctx.translate(w * 0.5, medY);
  ctx.strokeStyle = 'rgba(244, 214, 152, 0.5)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244, 214, 152, 0.38)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Subtle Yin-Yang center emblem
  ctx.fillStyle = 'rgba(244, 214, 152, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.34, ry * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2 Ornate Dragon Pillars framing left & right edges + Hanging Lanterns
  const pillarW = Math.max(16, Math.min(34, w * 0.048));
  const drawPillar = (side: 'left' | 'right') => {
    const px = side === 'left' ? 0 : w - pillarW;
    const pGrad = ctx.createLinearGradient(px, 0, px + pillarW, 0);
    pGrad.addColorStop(0, side === 'left' ? '#36322b' : '#585147');
    pGrad.addColorStop(0.5, '#4b453d');
    pGrad.addColorStop(1, side === 'left' ? '#585147' : '#2c2924');
    ctx.fillStyle = pGrad;
    ctx.fillRect(px, 0, pillarW, terraceTopY + 14);
    // Carved golden dragon spiral hint
    ctx.strokeStyle = 'rgba(218, 179, 102, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let y = 18; y < terraceTopY; y += 22) {
      ctx.moveTo(px + pillarW * 0.25, y);
      ctx.quadraticCurveTo(px + pillarW * 0.75, y + 10, px + pillarW * 0.25, y + 20);
    }
    ctx.stroke();

    // Hanging wooden lantern bracket extending inward
    const lx = side === 'left' ? pillarW + 18 : w - pillarW - 18;
    const ly = h * 0.24;
    ctx.strokeStyle = '#332920';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(side === 'left' ? pillarW : w - pillarW, ly - 16);
    ctx.lineTo(lx, ly - 16);
    ctx.lineTo(lx, ly - 6);
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(lx - 6, ly - 6, 12, 16, 3);
    ctx.fill();
    ctx.stroke();
  };
  drawPillar('left');
  drawPillar('right');

  // 2 Bronze Incense Braziers near balustrade ends
  const drawBrazier = (bx: number) => {
    const by = terraceTopY + 5;
    ctx.fillStyle = '#5c4128';
    ctx.strokeStyle = '#291a0f';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bx, by, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(bx, by - 3.5, 5.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBrazier(w * 0.14);
  drawBrazier(w * 0.86);
}

/* --- 2. LÔI TRÌ MA VỰC --- */
function bakeTribulationAbyss(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, terraceTopY);
  sky.addColorStop(0, '#0f0820');
  sky.addColorStop(0.55, '#261442');
  sky.addColorStop(1, '#3b2452');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, terraceTopY + 4);

  // Swirling tribulation storm cloud vortex upper-right
  const vx = w * 0.64;
  const vy = h * 0.19;
  const vGrad = ctx.createRadialGradient(vx, vy, 8, vx, vy, w * 0.28);
  vGrad.addColorStop(0, 'rgba(233, 213, 255, 0.72)');
  vGrad.addColorStop(0.32, 'rgba(147, 51, 234, 0.42)');
  vGrad.addColorStop(0.75, 'rgba(30, 12, 54, 0.55)');
  vGrad.addColorStop(1, 'rgba(15, 8, 32, 0)');
  ctx.save();
  ctx.translate(vx, vy);
  ctx.scale(1.85, 0.56);
  ctx.fillStyle = vGrad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216, 180, 254, 0.28)';
  ctx.lineWidth = 3;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    ctx.arc(0, 0, w * (0.08 + r * 0.055), r * 1.1, r * 1.1 + Math.PI * 1.3);
    ctx.stroke();
  }
  ctx.restore();

  // Distant jagged dark mountain silhouette
  ctx.fillStyle = '#1b112c';
  ctx.beginPath();
  ctx.moveTo(0, terraceTopY);
  ctx.lineTo(w * 0.1, h * 0.42);
  ctx.lineTo(w * 0.24, h * 0.55);
  ctx.lineTo(w * 0.42, h * 0.62);
  ctx.lineTo(w * 0.58, h * 0.62);
  ctx.lineTo(w * 0.78, h * 0.46);
  ctx.lineTo(w * 0.92, h * 0.38);
  ctx.lineTo(w, h * 0.48);
  ctx.lineTo(w, terraceTopY);
  ctx.closePath();
  ctx.fill();

  // Midground abyss cliffs framing deep center chasm
  ctx.fillStyle = '#160d24';
  // Left cliff shelf
  ctx.beginPath();
  ctx.moveTo(0, terraceTopY);
  ctx.lineTo(0, h * 0.58);
  ctx.lineTo(w * 0.36, h * 0.59);
  ctx.lineTo(w * 0.39, terraceTopY);
  ctx.closePath();
  ctx.fill();
  // Right cliff shelf
  ctx.beginPath();
  ctx.moveTo(w, terraceTopY);
  ctx.lineTo(w, h * 0.58);
  ctx.lineTo(w * 0.63, h * 0.59);
  ctx.lineTo(w * 0.6, terraceTopY);
  ctx.closePath();
  ctx.fill();

  // Ancient cracked obsidian monolith pillars wrapped in drooping iron chains
  const drawMonolith = (bx: number, topY: number, tilt: number, mw: number) => {
    ctx.save();
    ctx.translate(bx, h * 0.6);
    ctx.rotate(tilt);
    ctx.fillStyle = '#2d2438';
    ctx.strokeStyle = '#0e0817';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-mw * 0.5, 16);
    ctx.lineTo(-mw * 0.35, topY - h * 0.6);
    ctx.lineTo(mw * 0.08, topY - h * 0.6 - 10);
    ctx.lineTo(mw * 0.48, topY - h * 0.6 + 8);
    ctx.lineTo(mw * 0.55, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawMonolith(w * 0.2, h * 0.28, 0.14, Math.max(16, w * 0.045));
  drawMonolith(w * 0.72, h * 0.24, -0.06, Math.max(18, w * 0.05));
  drawMonolith(w * 0.85, h * 0.32, 0.08, Math.max(14, w * 0.036));

  // Iron chain catenary curves
  ctx.strokeStyle = '#474056';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(w * 0.18, h * 0.38);
  ctx.quadraticCurveTo(w * 0.27, h * 0.55, w * 0.34, h * 0.58);
  ctx.moveTo(w * 0.73, h * 0.34);
  ctx.quadraticCurveTo(w * 0.8, h * 0.51, w * 0.85, h * 0.42);
  ctx.moveTo(w * 0.72, h * 0.39);
  ctx.quadraticCurveTo(w * 0.65, h * 0.54, w * 0.58, h * 0.59);
  ctx.stroke();
  ctx.setLineDash([]);

  // Floating dark stone fragments near chasm
  ctx.fillStyle = '#382e47';
  const rocks: Array<[number, number, number]> = [
    [0.14, 0.44, 5],
    [0.27, 0.38, 4],
    [0.65, 0.35, 6],
    [0.78, 0.33, 4],
  ];
  rocks.forEach(([rx, ry, rs]) => {
    ctx.beginPath();
    ctx.arc(w * rx, h * ry, rs, 0, Math.PI * 2);
    ctx.fill();
  });

  // Cracked Black Basalt Floor (bottom ~25%)
  const floorG = ctx.createLinearGradient(0, terraceTopY, 0, h);
  floorG.addColorStop(0, '#2a2033');
  floorG.addColorStop(0.5, '#1d1624');
  floorG.addColorStop(1, '#120d17');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, terraceTopY, w, h - terraceTopY);

  // Subtle carved floor runes & purple-crimson glowing cracks
  ctx.strokeStyle = 'rgba(225, 29, 72, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, terraceTopY + 14);
  ctx.lineTo(w * 0.28, terraceTopY + 28);
  ctx.lineTo(w * 0.42, h - 6);
  ctx.moveTo(w * 0.84, terraceTopY + 10);
  ctx.lineTo(w * 0.68, terraceTopY + 30);
  ctx.lineTo(w * 0.58, h - 4);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(192, 132, 252, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, terraceTopY + (h - terraceTopY) * 0.58, w * 0.32, (h - terraceTopY) * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/* --- 3. THƯỢNG CỔ YÊU LÂM & BỒNG LAI ĐỈNH --- */
function bakeMythicPeachGrove(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
): void {
  // Deep teal-indigo starry night sky
  const sky = ctx.createLinearGradient(0, 0, 0, terraceTopY);
  sky.addColorStop(0, '#091a2c');
  sky.addColorStop(0.5, '#133b4d');
  sky.addColorStop(1, '#225e66');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, terraceTopY + 4);

  // Subtle turquoise nebula band & tiny stars
  ctx.save();
  ctx.translate(w * 0.62, h * 0.22);
  ctx.rotate(-0.42);
  const neb = ctx.createRadialGradient(0, 0, 10, 0, 0, w * 0.28);
  neb.addColorStop(0, 'rgba(94, 234, 212, 0.24)');
  neb.addColorStop(1, 'rgba(94, 234, 212, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(-w * 0.3, -h * 0.12, w * 0.6, h * 0.24);
  ctx.restore();

  ctx.fillStyle = 'rgba(240, 253, 250, 0.65)';
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 97 + 19) % 100) / 100;
    const sy = ((i * 53 + 11) % 62) / 100;
    ctx.beginPath();
    ctx.arc(w * sx, h * sy, i % 5 === 0 ? 1.4 : 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Huge luminous full moon centered in upper sky
  const moonX = w * 0.5;
  const moonY = h * 0.28;
  const moonR = Math.min(w * 0.11, h * 0.21);
  const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.85, moonX, moonY, moonR * 2.1);
  moonHalo.addColorStop(0, 'rgba(254, 249, 195, 0.48)');
  moonHalo.addColorStop(0.55, 'rgba(167, 243, 208, 0.16)');
  moonHalo.addColorStop(1, 'rgba(167, 243, 208, 0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  const moonG = ctx.createRadialGradient(moonX - moonR * 0.2, moonY - moonR * 0.2, 2, moonX, moonY, moonR);
  moonG.addColorStop(0, '#fefce8');
  moonG.addColorStop(0.8, '#e2f1e0');
  moonG.addColorStop(1, '#bcd6c8');
  ctx.fillStyle = moonG;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();

  // Floating celestial sky islands with tiny waterfalls & pagodas
  const drawSkyIsland = (ix: number, iy: number, iw: number, ih: number, hasWf: boolean) => {
    ctx.fillStyle = '#20404a';
    ctx.beginPath();
    ctx.moveTo(ix - iw * 0.5, iy);
    ctx.lineTo(ix + iw * 0.5, iy);
    ctx.quadraticCurveTo(ix + iw * 0.25, iy + ih * 0.8, ix, iy + ih);
    ctx.quadraticCurveTo(ix - iw * 0.3, iy + ih * 0.7, ix - iw * 0.5, iy);
    ctx.closePath();
    ctx.fill();
    // Mossy green cap
    ctx.fillStyle = '#2e5c54';
    ctx.fillRect(ix - iw * 0.52, iy - 4, iw * 1.04, 6);
    if (hasWf) {
      ctx.fillStyle = 'rgba(204, 251, 241, 0.58)';
      ctx.fillRect(ix - 3, iy + 2, 4, ih + 26);
    }
  };
  drawSkyIsland(w * 0.28, h * 0.44, w * 0.14, h * 0.14, true);
  drawSkyIsland(w * 0.72, h * 0.41, w * 0.15, h * 0.16, true);
  drawSkyIsland(w * 0.61, h * 0.49, w * 0.08, h * 0.1, false);

  // Luminous sea of clouds beneath floating islands
  const cloudBank = ctx.createLinearGradient(0, terraceTopY - 34, 0, terraceTopY + 8);
  cloudBank.addColorStop(0, 'rgba(186, 230, 224, 0)');
  cloudBank.addColorStop(0.6, 'rgba(167, 220, 218, 0.42)');
  cloudBank.addColorStop(1, 'rgba(120, 178, 176, 0.62)');
  ctx.fillStyle = cloudBank;
  ctx.fillRect(0, terraceTopY - 34, w, 42);

  // Stone balustrade horizon
  drawStoneBalustrade(ctx, w, terraceTopY, '#5b7268', '#33453e', true);

  // Clean Mossy Flagstone Terrace (bottom ~25%)
  const floorG = ctx.createLinearGradient(0, terraceTopY, 0, h);
  floorG.addColorStop(0, '#6a7a6b');
  floorG.addColorStop(0.5, '#526154');
  floorG.addColorStop(1, '#364239');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, terraceTopY, w, h - terraceTopY);

  ctx.strokeStyle = 'rgba(24, 34, 28, 0.36)';
  ctx.lineWidth = 1.1;
  for (let i = 1; i < 4; i++) {
    const gy = terraceTopY + ((h - terraceTopY) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + i * (w * 0.095), terraceTopY);
    ctx.lineTo(w * 0.5 + i * (w * 0.16), h);
    ctx.stroke();
  }

  // Framing gnarled Peach Blossom Trees at far left & right corners
  const drawPeachTree = (side: 'left' | 'right') => {
    const tx = side === 'left' ? 0 : w;
    const dir = side === 'left' ? 1 : -1;
    // Trunk
    ctx.fillStyle = '#3b241c';
    ctx.beginPath();
    ctx.moveTo(tx, terraceTopY + 12);
    ctx.quadraticCurveTo(tx + dir * 24, h * 0.42, tx + dir * 48, h * 0.16);
    ctx.lineTo(tx + dir * 32, h * 0.14);
    ctx.quadraticCurveTo(tx + dir * 12, h * 0.38, tx - dir * 8, terraceTopY + 12);
    ctx.closePath();
    ctx.fill();
    // Inward arching pink blossom clusters (strictly framing corners/top)
    const blobs: Array<[number, number, number]> = [
      [dir * 26, h * 0.1, 24],
      [dir * 62, h * 0.09, 26],
      [dir * 96, h * 0.13, 20],
      [dir * 42, h * 0.2, 20],
    ];
    blobs.forEach(([ox, oy, r], idx) => {
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(244, 114, 182, 0.78)' : 'rgba(251, 207, 232, 0.85)';
      ctx.beginPath();
      ctx.arc(tx + ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  };
  drawPeachTree('left');
  drawPeachTree('right');

  // 2 glowing Stone Lanterns framing balustrade ends
  const drawStoneLantern = (lx: number) => {
    const ly = terraceTopY + 6;
    ctx.fillStyle = '#5e6b63';
    ctx.fillRect(lx - 4, ly - 18, 8, 22);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(lx - 4.5, ly - 25, 9, 8);
    ctx.fillStyle = '#47544c';
    ctx.beginPath();
    ctx.moveTo(lx - 9, ly - 25);
    ctx.lineTo(lx, ly - 32);
    ctx.lineTo(lx + 9, ly - 25);
    ctx.closePath();
    ctx.fill();
  };
  drawStoneLantern(w * 0.16);
  drawStoneLantern(w * 0.84);
}

/* --- 4. ĐÔ THỊ ĐỔ NÁT NGUYÊN TỬ --- */
function bakeAtomicRuins(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
): void {
  // Stormy dark teal-navy night sky
  const sky = ctx.createLinearGradient(0, 0, 0, terraceTopY);
  sky.addColorStop(0, '#07131e');
  sky.addColorStop(0.55, '#0f2836');
  sky.addColorStop(1, '#1a3b47');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, terraceTopY + 4);

  // Warm orange-red burning city fire glow on left horizon
  const fireGlow = ctx.createRadialGradient(w * 0.2, terraceTopY * 0.72, 10, w * 0.2, terraceTopY * 0.72, w * 0.34);
  fireGlow.addColorStop(0, 'rgba(249, 115, 22, 0.62)');
  fireGlow.addColorStop(0.45, 'rgba(185, 28, 28, 0.28)');
  fireGlow.addColorStop(1, 'rgba(127, 29, 29, 0)');
  ctx.fillStyle = fireGlow;
  ctx.fillRect(0, 0, w * 0.6, terraceTopY);

  // Neon-cyan radioactive storm glow on upper-right
  const radGlow = ctx.createRadialGradient(w * 0.74, h * 0.2, 8, w * 0.74, h * 0.2, w * 0.32);
  radGlow.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
  radGlow.addColorStop(0.6, 'rgba(14, 165, 233, 0.14)');
  radGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = radGlow;
  ctx.fillRect(w * 0.35, 0, w * 0.65, terraceTopY);

  // Ruined burning skyscrapers skyline on left
  ctx.fillStyle = '#181e24';
  const bldgs: Array<[number, number, number]> = [
    [0.03, 0.36, 0.06],
    [0.11, 0.26, 0.07],
    [0.19, 0.32, 0.055],
    [0.27, 0.2, 0.06],
    [0.35, 0.4, 0.05],
    [0.42, 0.44, 0.045],
  ];
  bldgs.forEach(([bx, top, bw], i) => {
    const x0 = w * bx;
    const y0 = h * top;
    ctx.fillRect(x0, y0, w * bw, terraceTopY - y0);
    // Warm orange burning window specks
    if (i < 4) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.65)';
      ctx.fillRect(x0 + 4, y0 + 12, 4, 5);
      ctx.fillRect(x0 + w * bw - 9, y0 + 26, 4, 4);
      ctx.fillStyle = '#181e24';
    }
  });

  // Churning dark ocean horizon across midground right
  const seaY = h * 0.62;
  const seaG = ctx.createLinearGradient(0, seaY, 0, terraceTopY);
  seaG.addColorStop(0, '#0f2f3c');
  seaG.addColorStop(1, '#1a424d');
  ctx.fillStyle = seaG;
  ctx.fillRect(w * 0.3, seaY, w * 0.7, terraceTopY - seaY);

  // Collapsed elevated highway overpass & broken suspension bridge right
  ctx.fillStyle = '#252d36';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  // Broken slanted span
  ctx.beginPath();
  ctx.moveTo(w * 0.62, h * 0.64);
  ctx.lineTo(w * 0.82, h * 0.48);
  ctx.lineTo(w * 0.84, h * 0.54);
  ctx.lineTo(w * 0.64, h * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Tall distant bridge tower silhouette
  ctx.fillRect(w * 0.68, h * 0.32, 6, h * 0.28);
  ctx.fillRect(w * 0.72, h * 0.32, 6, h * 0.28);
  ctx.fillRect(w * 0.68, h * 0.36, w * 0.04 + 6, 4);

  // Bent highway guardrails along road edge
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, terraceTopY - 8);
  ctx.lineTo(w * 0.28, terraceTopY - 7);
  ctx.lineTo(w * 0.38, terraceTopY - 11);
  ctx.moveTo(w * 0.54, terraceTopY - 9);
  ctx.lineTo(w * 0.82, terraceTopY - 6);
  ctx.lineTo(w, terraceTopY - 10);
  ctx.stroke();

  // Cracked wet asphalt highway floor (bottom ~25%)
  const roadG = ctx.createLinearGradient(0, terraceTopY, 0, h);
  roadG.addColorStop(0, '#272f38');
  roadG.addColorStop(0.55, '#1d242b');
  roadG.addColorStop(1, '#14191f');
  ctx.fillStyle = roadG;
  ctx.fillRect(0, terraceTopY, w, h - terraceTopY);

  // Worn yellow dashed center lane markings
  ctx.fillStyle = 'rgba(234, 179, 8, 0.42)';
  const dashY = terraceTopY + (h - terraceTopY) * 0.36;
  for (let x = 16; x < w; x += 56) {
    ctx.fillRect(x, dashY, 28, 3.5);
  }

  // Molten orange magma fissures on left + radioactive neon-cyan cracks on right
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, terraceTopY + 12);
  ctx.lineTo(w * 0.24, dashY + 12);
  ctx.lineTo(w * 0.3, h - 4);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.74, terraceTopY + 8);
  ctx.lineTo(w * 0.64, dashY + 10);
  ctx.lineTo(w * 0.56, h - 4);
  ctx.moveTo(w * 0.64, dashY + 10);
  ctx.lineTo(w * 0.78, h - 10);
  ctx.stroke();
}

/* Shared balustrade helper */
function drawStoneBalustrade(
  ctx: CanvasRenderingContext2D,
  w: number,
  terraceTopY: number,
  fill: string,
  stroke: string,
  openCenter: boolean,
): void {
  const railH = 14;
  const segments: Array<[number, number]> = openCenter
    ? [
        [0, w * 0.34],
        [w * 0.66, w],
      ]
    : [[0, w]];

  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  segments.forEach(([x0, x1]) => {
    ctx.fillRect(x0, terraceTopY - railH, x1 - x0, 4);
    ctx.strokeRect(x0, terraceTopY - railH, x1 - x0, 4);
    ctx.fillRect(x0, terraceTopY - 4, x1 - x0, 4);
    for (let px = x0; px <= x1; px += Math.max(22, w * 0.055)) {
      ctx.fillRect(px - 2.5, terraceTopY - railH - 2, 5, railH + 3);
    }
  });
}

/* ==========================================================================
 * LIGHTWEIGHT DYNAMIC AMBIENT LAYERS (per-frame, 60fps safe)
 * ========================================================================== */
function drawSectPeakDynamic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
  time: number,
): void {
  // Drifting translucent cloud mist across valley
  ctx.save();
  ctx.fillStyle = 'rgba(255, 240, 214, 0.14)';
  for (let i = 0; i < 3; i++) {
    const cx = ((time * (6 + i * 2) + i * 190) % (w + 180)) - 90;
    const cy = terraceTopY - 12 - i * 18;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 82, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soft pulsing golden glow on hanging lanterns
  const pillarW = Math.max(16, Math.min(34, w * 0.048));
  const ly = h * 0.24 + 2;
  const pulse = 0.22 + Math.sin(time * 3.8) * 0.06;
  ctx.fillStyle = `rgba(254, 240, 138, ${pulse})`;
  ctx.beginPath();
  ctx.arc(pillarW + 18, ly, 22, 0, Math.PI * 2);
  ctx.arc(w - pillarW - 18, ly, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTribulationAbyssDynamic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
  time: number,
  externalFlash: number,
): void {
  // Periodic soft distant purple-gold sky lightning fork
  const cycle = time % 4.6;
  const autoFlash = cycle > 4.2 && cycle < 4.38 ? 0.55 : 0;
  const flash = Math.max(externalFlash, autoFlash);

  if (flash > 0.05) {
    ctx.save();
    ctx.globalAlpha = flash * 0.72;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.64, h * 0.16);
    ctx.lineTo(w * 0.6, h * 0.34);
    ctx.lineTo(w * 0.65, h * 0.44);
    ctx.lineTo(w * 0.56, terraceTopY - 8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(216, 180, 254, 0.12)';
    ctx.fillRect(0, 0, w, terraceTopY);
    ctx.restore();
  }

  // Softly pulsing floor rift violet glow
  ctx.save();
  const riftAlpha = 0.12 + Math.sin(time * 3.1) * 0.06;
  ctx.fillStyle = `rgba(192, 132, 252, ${riftAlpha})`;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, terraceTopY + (h - terraceTopY) * 0.56, w * 0.28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMythicPeachGroveDynamic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
  time: number,
): void {
  // Gently drifting mist near balustrade
  ctx.save();
  ctx.fillStyle = 'rgba(204, 251, 241, 0.12)';
  for (let i = 0; i < 2; i++) {
    const cx = ((time * (5 + i * 2) + i * 240) % (w + 200)) - 100;
    ctx.beginPath();
    ctx.ellipse(cx, terraceTopY - 14 - i * 16, 95, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stone lantern warm shimmer
  const ly = terraceTopY - 15;
  ctx.fillStyle = `rgba(254, 240, 138, ${0.18 + Math.sin(time * 3.2) * 0.05})`;
  ctx.beginPath();
  ctx.arc(w * 0.16, ly, 16, 0, Math.PI * 2);
  ctx.arc(w * 0.84, ly, 16, 0, Math.PI * 2);
  ctx.fill();

  // Softly falling pink peach blossom petals
  ctx.fillStyle = 'rgba(251, 207, 232, 0.78)';
  for (let i = 0; i < PEACH_PETALS.length; i++) {
    const p = PEACH_PETALS[i];
    const px = ((p.x + time * p.driftX + Math.sin(time * 1.4 + p.phase) * 0.025) % 1) * w;
    const py = ((p.y + time * p.speedY) % 1) * h;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(time * 1.8 + p.phase);
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawAtomicRuinsDynamic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  terraceTopY: number,
  time: number,
  externalFlash: number,
): void {
  // Flickering distant blaze shimmer on left skyline
  ctx.save();
  ctx.fillStyle = `rgba(249, 115, 22, ${0.08 + Math.sin(time * 6.5) * 0.04})`;
  ctx.fillRect(0, h * 0.25, w * 0.35, terraceTopY - h * 0.25);

  // Periodic distant neon-cyan lightning flash
  const cycle = time % 5.2;
  const autoFlash = cycle > 4.8 && cycle < 4.96 ? 0.62 : 0;
  const flash = Math.max(externalFlash, autoFlash);
  if (flash > 0.05) {
    ctx.globalAlpha = flash * 0.7;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.73, 0);
    ctx.lineTo(w * 0.7, h * 0.22);
    ctx.lineTo(w * 0.75, h * 0.34);
    ctx.lineTo(w * 0.69, h * 0.56);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.fillRect(0, 0, w, terraceTopY);
  }

  // Light slanted storm rain streaks
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < RAIN_DROPS.length; i++) {
    const r = RAIN_DROPS[i];
    const rx = (((r.x - time * r.speed * 0.22) % 1) + 1) % 1 * w;
    const ry = ((r.y + time * r.speed) % 1) * h;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - r.len * 0.32, ry + r.len);
  }
  ctx.stroke();
  ctx.restore();
}
