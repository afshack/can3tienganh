/**
 * 60fps HTML5 Canvas 2D Sprite VFX Engine with Offscreen Canvas Recolor Caching.
 *
 * Designed for Speed Duel 2D Arena:
 * - Non-blocking async preload with silent fallback on unloaded/failed images
 * - One-time offscreen canvas recoloring (hueShift, tintColor, saturation, brightness)
 *   cached in a bounded LRU Map for zero per-frame filter cost on mobile GPUs
 * - Crisp nearest-neighbor rendering (`ctx.imageSmoothingEnabled = false`)
 * - Full transform support: x/y, scale, rotation, flipX, alpha, layer, loop, followTarget
 */

import {
  VFX_KEYS,
  VFX_MANIFEST,
  type VfxCategory,
  type VfxKey,
  type VfxLayer,
  type VfxSpriteDefinition,
} from './vfxManifest';

export type VfxBlendMode = 'source-over' | 'lighter' | 'screen';

export interface VfxColorOptions {
  /** Hue rotation in degrees (-360..360) */
  hueShift?: number;
  /** Hex tint color (e.g. '#ff2a3c') applied via luminance-preserving colorize */
  tintColor?: string;
  /** Strength of tintColor blending (0..1, defaults to 0.72 when tintColor is set) */
  tintStrength?: number;
  /** Saturation multiplier (0 = grayscale, 1 = original, >1 = boosted) */
  saturation?: number;
  /** Brightness multiplier (0 = black, 1 = original, >1 = brighter) */
  brightness?: number;
  /** Canvas composite operation used when rendering this VFX */
  blendMode?: VfxBlendMode;
}

export interface VfxPalettePreset extends Required<Pick<VfxColorOptions, 'hueShift' | 'saturation' | 'brightness' | 'blendMode'>> {
  readonly id: VfxPaletteId;
  readonly label: string;
  readonly tintColor?: string;
  readonly tintStrength?: number;
}

export type VfxPaletteId =
  // Cổ Nguyệt Phương Nguyên
  | 'phuong_nguyen_blood'
  | 'phuong_nguyen_jade'
  | 'phuong_nguyen_void'
  // Son Goku
  | 'goku_ssj'
  | 'goku_kame'
  | 'goku_ui'
  // 11 Boss
  | 'boss_thunder'
  | 'boss_fire'
  | 'boss_ice'
  | 'boss_beast'
  | 'boss_earth';

/**
 * Curated VFX color palettes for Phương Nguyên, Son Goku, and the 11 Bosses.
 * tintColor uses luminance-preserving blending so white-hot cores stay bright.
 */
export const VFX_PALETTES: Readonly<Record<VfxPaletteId, VfxPalettePreset>> = {
  // --- Cổ Nguyệt Phương Nguyên ---
  phuong_nguyen_blood: {
    id: 'phuong_nguyen_blood',
    label: 'Huyết Hải (Đỏ máu)',
    hueShift: 0,
    tintColor: '#e01b24',
    tintStrength: 0.78,
    saturation: 1.35,
    brightness: 1.05,
    blendMode: 'lighter',
  },
  phuong_nguyen_jade: {
    id: 'phuong_nguyen_jade',
    label: 'Xuân Thu (Lục ngọc)',
    hueShift: 0,
    tintColor: '#22c55e',
    tintStrength: 0.74,
    saturation: 1.25,
    brightness: 1.08,
    blendMode: 'lighter',
  },
  phuong_nguyen_void: {
    id: 'phuong_nguyen_void',
    label: 'U Minh (Tím hư vô)',
    hueShift: 0,
    tintColor: '#7c3aed',
    tintStrength: 0.8,
    saturation: 1.3,
    brightness: 1.0,
    blendMode: 'screen',
  },

  // --- Son Goku ---
  goku_ssj: {
    id: 'goku_ssj',
    label: 'Super Saiyan (Vàng rực)',
    hueShift: 0,
    tintColor: '#facc15',
    tintStrength: 0.82,
    saturation: 1.4,
    brightness: 1.15,
    blendMode: 'lighter',
  },
  goku_kame: {
    id: 'goku_kame',
    label: 'Kamehameha (Xanh dương điện)',
    hueShift: 0,
    tintColor: '#38bdf8',
    tintStrength: 0.82,
    saturation: 1.38,
    brightness: 1.14,
    blendMode: 'lighter',
  },
  goku_ui: {
    id: 'goku_ui',
    label: 'Ultra Instinct (Bạc-lam)',
    hueShift: 0,
    tintColor: '#cbd5e1',
    tintStrength: 0.72,
    saturation: 0.55,
    brightness: 1.22,
    blendMode: 'lighter',
  },

  // --- 11 Boss ---
  boss_thunder: {
    id: 'boss_thunder',
    label: 'Thiên Kiếp (Tím-lam)',
    hueShift: 0,
    tintColor: '#818cf8',
    tintStrength: 0.8,
    saturation: 1.35,
    brightness: 1.12,
    blendMode: 'lighter',
  },
  boss_fire: {
    id: 'boss_fire',
    label: 'Hỏa Diễm (Đỏ-cam)',
    hueShift: 0,
    tintColor: '#f97316',
    tintStrength: 0.8,
    saturation: 1.4,
    brightness: 1.1,
    blendMode: 'lighter',
  },
  boss_ice: {
    id: 'boss_ice',
    label: 'Huyền Băng (Xanh băng)',
    hueShift: 0,
    tintColor: '#67e8f9',
    tintStrength: 0.76,
    saturation: 1.2,
    brightness: 1.12,
    blendMode: 'screen',
  },
  boss_beast: {
    id: 'boss_beast',
    label: 'Hủy Diệt (Đỏ-đen)',
    hueShift: 0,
    tintColor: '#991b1b',
    tintStrength: 0.84,
    saturation: 1.3,
    brightness: 0.88,
    blendMode: 'source-over',
  },
  boss_earth: {
    id: 'boss_earth',
    label: 'Cổ Địa (Vàng cát-nâu)',
    hueShift: 0,
    tintColor: '#d97706',
    tintStrength: 0.68,
    saturation: 1.05,
    brightness: 0.96,
    blendMode: 'source-over',
  },
} as const;

export type VfxTargetRef = () => { x: number; y: number } | null | undefined;

export interface VfxSpawnOptions {
  /** Key from VFX_MANIFEST */
  key: VfxKey;
  /** Initial world/canvas X position */
  x: number;
  /** Initial world/canvas Y position */
  y: number;
  /** Uniform scale factor (default: 1) */
  scale?: number;
  /** Optional non-uniform X scale multiplier */
  scaleX?: number;
  /** Optional non-uniform Y scale multiplier */
  scaleY?: number;
  /** Rotation in radians (default: 0) */
  rotation?: number;
  /** Mirror horizontally (e.g. Boss attacking from right to left) */
  flipX?: boolean;
  /** Mirror vertically (default: false) */
  flipY?: boolean;
  /** Opacity 0..1 (default: 1) */
  alpha?: number;
  /** Draw order relative to characters (default: manifest's defaultLayer) */
  layer?: VfxLayer;
  /** Whether to loop playback (default: manifest's loop) */
  loop?: boolean;
  /** Optional fixed duration in seconds (useful for looping auras/shields) */
  duration?: number;
  /** Optional FPS override (default: manifest's fps) */
  fps?: number;
  /** Playback speed multiplier (default: 1) */
  speed?: number;
  /** Palette preset ID or custom color options */
  palette?: VfxPaletteId | VfxColorOptions;
  /** Override blend mode independently of palette */
  blendMode?: VfxBlendMode;
  /** Dynamic anchor callback so auras/shields/slashes follow a fighter or Boss */
  followTarget?: VfxTargetRef;
  /** Offset added to followTarget X */
  offsetX?: number;
  /** Offset added to followTarget Y */
  offsetY?: number;
  /** Align frame's measured pivot point directly to (x, y) (default: true) */
  usePivot?: boolean;
  /** Fade out over the final N seconds (optional) */
  fadeOutSeconds?: number;
  /** Optional callback invoked when a non-looping or timed VFX finishes */
  onComplete?: () => void;
}

export interface VfxDrawFrameOptions {
  x: number;
  y: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  alpha?: number;
  palette?: VfxPaletteId | VfxColorOptions;
  blendMode?: VfxBlendMode;
  usePivot?: boolean;
}

export interface VfxEngineConfig {
  /** Max recolored offscreen sprite sheets held in LRU cache (default: 48) */
  maxCacheEntries?: number;
  /** Approximate max decoded RGBA bytes in LRU cache (default: 48 MB) */
  maxCacheBytes?: number;
  /** Max concurrent active instances before oldest gets dropped (default: 96) */
  maxActiveInstances?: number;
}

export interface VfxLoadStats {
  total: number;
  loaded: number;
  failed: number;
  loading: number;
}

type AssetStatus = 'idle' | 'loading' | 'loaded' | 'failed';
type RecolorSurface = OffscreenCanvas | HTMLCanvasElement;

interface CachedSheetEntry {
  surface: RecolorSurface;
  byteSize: number;
}

interface NormalizedColorSpec {
  hueShift: number;
  tintRgb: [number, number, number] | null;
  tintStrength: number;
  saturation: number;
  brightness: number;
  blendMode: VfxBlendMode;
  isIdentity: boolean;
  cacheKey: string;
}

interface ActiveVfxInstance {
  id: number;
  def: VfxSpriteDefinition;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  alpha: number;
  layer: VfxLayer;
  loop: boolean;
  duration: number | null;
  fps: number;
  speed: number;
  color: NormalizedColorSpec;
  followTarget?: VfxTargetRef;
  offsetX: number;
  offsetY: number;
  usePivot: boolean;
  fadeOutSeconds: number;
  elapsed: number;
  onComplete?: () => void;
}

const DEFAULT_MAX_CACHE_ENTRIES = 48;
const DEFAULT_MAX_CACHE_BYTES = 48 * 1024 * 1024;
const DEFAULT_MAX_ACTIVE_INSTANCES = 96;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function parseHexColor(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function normalizeHue(deg: number): number {
  const h = deg % 360;
  return h < 0 ? h + 360 : h;
}

function resolveColorSpec(
  palette?: VfxPaletteId | VfxColorOptions,
  blendOverride?: VfxBlendMode
): NormalizedColorSpec {
  const base: VfxColorOptions | undefined =
    typeof palette === 'string' ? VFX_PALETTES[palette] : palette;

  const hueShift = base?.hueShift ? normalizeHue(base.hueShift) : 0;
  const tintRgb = base?.tintColor ? parseHexColor(base.tintColor) : null;
  const tintStrength = tintRgb ? clamp(base?.tintStrength ?? 0.72, 0, 1) : 0;
  const saturation = clamp(base?.saturation ?? 1, 0, 3);
  const brightness = clamp(base?.brightness ?? 1, 0, 3);
  const blendMode: VfxBlendMode = blendOverride ?? base?.blendMode ?? 'source-over';

  const isIdentity =
    hueShift === 0 &&
    tintRgb === null &&
    Math.abs(saturation - 1) < 0.005 &&
    Math.abs(brightness - 1) < 0.005;

  const tintKey = tintRgb ? `${tintRgb[0]},${tintRgb[1]},${tintRgb[2]}@${tintStrength.toFixed(2)}` : 'none';
  const cacheKey = isIdentity
    ? 'identity'
    : `h${hueShift.toFixed(0)}_s${saturation.toFixed(2)}_b${brightness.toFixed(2)}_t${tintKey}`;

  return {
    hueShift,
    tintRgb,
    tintStrength,
    saturation,
    brightness,
    blendMode,
    isIdentity,
    cacheKey,
  };
}

function createSurface(width: number, height: number): RecolorSurface | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(width, height);
    }
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
  } catch {
    return null;
  }
  return null;
}

function getSurfaceContext(
  surface: RecolorSurface
): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null {
  const ctx = surface.getContext('2d', { willReadFrequently: false });
  return ctx as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h * 60, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(clamp(l, 0, 1) * 255);
    return [v, v, v];
  }
  const h = normalizeHue(hDeg) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(clamp(hueToRgb(p, q, h + 1 / 3), 0, 1) * 255),
    Math.round(clamp(hueToRgb(p, q, h), 0, 1) * 255),
    Math.round(clamp(hueToRgb(p, q, h - 1 / 3), 0, 1) * 255),
  ];
}

/**
 * Recolor an entire spritesheet ONCE onto an offscreen canvas.
 * Preserves alpha, pixel sharpness, and bright white-hot energy cores.
 */
function buildRecoloredSheet(
  source: HTMLImageElement,
  spec: NormalizedColorSpec
): CachedSheetEntry | null {
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (width <= 0 || height <= 0) return null;

  const surface = createSurface(width, height);
  if (!surface) return null;

  const ctx = getSurfaceContext(surface);
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, width, height);
  } catch {
    return null;
  }

  const data = imgData.data;
  const len = data.length;
  const { hueShift, tintRgb, tintStrength, saturation, brightness } = spec;
  const applyTint = tintRgb !== null && tintStrength > 0;
  const applyHue = hueShift !== 0;
  const applySat = Math.abs(saturation - 1) >= 0.005;
  const applyBri = Math.abs(brightness - 1) >= 0.005;
  const tr = tintRgb ? tintRgb[0] : 0;
  const tg = tintRgb ? tintRgb[1] : 0;
  const tb = tintRgb ? tintRgb[2] : 0;

  for (let i = 0; i < len; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (applyTint) {
      // Luminance-preserving tint keeps highlights white-hot while dyeing mid/dark tones cleanly.
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      let mr: number;
      let mg: number;
      let mb: number;
      if (lum <= 0.62) {
        const k = lum / 0.62;
        mr = tr * k;
        mg = tg * k;
        mb = tb * k;
      } else {
        const k = (lum - 0.62) / 0.38;
        mr = tr + (255 - tr) * k;
        mg = tg + (255 - tg) * k;
        mb = tb + (255 - tb) * k;
      }
      r = r + (mr - r) * tintStrength;
      g = g + (mg - g) * tintStrength;
      b = b + (mb - b) * tintStrength;
    }

    if (applyHue || applySat) {
      const [h, s, l] = rgbToHsl(r, g, b);
      const nh = applyHue ? h + hueShift : h;
      const ns = applySat ? clamp(s * saturation, 0, 1) : s;
      const rgb = hslToRgb(nh, ns, l);
      r = rgb[0];
      g = rgb[1];
      b = rgb[2];
    }

    if (applyBri) {
      r *= brightness;
      g *= brightness;
      b *= brightness;
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
  }

  ctx.putImageData(imgData, 0, 0);
  return { surface, byteSize: width * height * 4 };
}

/**
 * Main VFX Sprite Engine.
 * Safe to instantiate once per DuelCanvas2D (or share across battles).
 */
export class VfxSpriteEngine {
  private readonly images = new Map<VfxKey, HTMLImageElement>();
  private readonly statuses = new Map<VfxKey, AssetStatus>();
  private readonly recolorCache = new Map<string, CachedSheetEntry>();
  private readonly instances: ActiveVfxInstance[] = [];

  private readonly maxCacheEntries: number;
  private readonly maxCacheBytes: number;
  private readonly maxActiveInstances: number;

  private cacheBytes = 0;
  private nextInstanceId = 1;

  constructor(config: VfxEngineConfig = {}) {
    this.maxCacheEntries = Math.max(4, config.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES);
    this.maxCacheBytes = Math.max(4 * 1024 * 1024, config.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES);
    this.maxActiveInstances = Math.max(8, config.maxActiveInstances ?? DEFAULT_MAX_ACTIVE_INSTANCES);
  }

  /** Number of currently active VFX instances */
  public get activeCount(): number {
    return this.instances.length;
  }

  /** Current number of cached recolored spritesheets */
  public get cacheCount(): number {
    return this.recolorCache.size;
  }

  /** Approximate memory usage of cached recolored sheets in bytes */
  public get cacheByteSize(): number {
    return this.cacheBytes;
  }

  /**
   * Kick off non-blocking background preload for specified keys (or all manifest keys).
   * Safe to call repeatedly — duplicate or already-loaded keys are skipped.
   */
  public preload(keys: readonly VfxKey[] = VFX_KEYS): void {
    if (typeof Image === 'undefined') return;
    for (const key of keys) {
      this.ensureLoading(key);
    }
  }

  /** Preload every asset belonging to one VFX category */
  public preloadCategory(category: VfxCategory): void {
    const keys = VFX_KEYS.filter((k) => VFX_MANIFEST[k].category === category);
    this.preload(keys);
  }

  /** Check whether a sprite sheet is decoded and ready to draw */
  public isReady(key: VfxKey): boolean {
    const img = this.images.get(key);
    return (
      this.statuses.get(key) === 'loaded' &&
      img !== undefined &&
      img.complete &&
      img.naturalWidth > 0
    );
  }

  /** Get current preload progress stats */
  public getLoadStats(): VfxLoadStats {
    let loaded = 0;
    let failed = 0;
    let loading = 0;
    for (const key of VFX_KEYS) {
      const status = this.statuses.get(key);
      if (status === 'loaded') loaded++;
      else if (status === 'failed') failed++;
      else if (status === 'loading') loading++;
    }
    return { total: VFX_KEYS.length, loaded, failed, loading };
  }

  /** Spawn a new VFX instance and return its numeric ID */
  public spawn(options: VfxSpawnOptions): number {
    const def = VFX_MANIFEST[options.key];
    if (!def) return -1;

    // Trigger lazy preload silently if this key hasn't started loading yet
    this.ensureLoading(options.key);

    if (this.instances.length >= this.maxActiveInstances) {
      this.instances.shift();
    }

    const baseScale = options.scale ?? 1;
    const id = this.nextInstanceId++;
    const color = resolveColorSpec(options.palette, options.blendMode);

    this.instances.push({
      id,
      def,
      x: options.x,
      y: options.y,
      scaleX: baseScale * (options.scaleX ?? 1),
      scaleY: baseScale * (options.scaleY ?? 1),
      rotation: options.rotation ?? 0,
      flipX: Boolean(options.flipX),
      flipY: Boolean(options.flipY),
      alpha: clamp(options.alpha ?? 1, 0, 1),
      layer: options.layer ?? def.defaultLayer,
      loop: options.loop ?? def.loop,
      duration: options.duration ?? null,
      fps: Math.max(1, options.fps ?? def.fps),
      speed: Math.max(0.05, options.speed ?? 1),
      color,
      followTarget: options.followTarget,
      offsetX: options.offsetX ?? 0,
      offsetY: options.offsetY ?? 0,
      usePivot: options.usePivot ?? true,
      fadeOutSeconds: Math.max(0, options.fadeOutSeconds ?? 0),
      elapsed: 0,
      onComplete: options.onComplete,
    });

    return id;
  }

  /** Stop and remove a specific VFX instance by ID */
  public stop(id: number): void {
    const idx = this.instances.findIndex((item) => item.id === id);
    if (idx !== -1) this.instances.splice(idx, 1);
  }

  /** Stop all currently playing VFX instances without clearing cached sheets */
  public clear(): void {
    this.instances.length = 0;
  }

  /** Clear recolored offscreen canvas cache to reclaim RAM */
  public clearCache(): void {
    this.recolorCache.clear();
    this.cacheBytes = 0;
  }

  /** Dispose all instances, caches, and references */
  public dispose(): void {
    this.clear();
    this.clearCache();
    this.images.clear();
    this.statuses.clear();
  }

  /**
   * Advance all active VFX instances by `dtSeconds`.
   * Automatically clamps huge dt spikes (e.g. tab switch) to protect animation smoothness.
   */
  public update(dtSeconds: number): void {
    if (this.instances.length === 0) return;
    const dt = clamp(dtSeconds, 0, 0.1);

    for (let i = this.instances.length - 1; i >= 0; i--) {
      const inst = this.instances[i];
      inst.elapsed += dt * inst.speed;

      if (inst.followTarget) {
        try {
          const target = inst.followTarget();
          if (target) {
            inst.x = target.x + inst.offsetX;
            inst.y = target.y + inst.offsetY;
          }
        } catch {
          // Ignore transient target lookup errors to never break the render loop
        }
      }

      const clipDuration = inst.def.frameCount / inst.fps;
      const doneByDuration = inst.duration !== null && inst.elapsed >= inst.duration;
      const doneByClip = !inst.loop && inst.elapsed >= clipDuration;

      if (doneByDuration || doneByClip) {
        const cb = inst.onComplete;
        this.instances.splice(i, 1);
        if (cb) {
          try {
            cb();
          } catch {
            // Never let a callback crash the engine update loop
          }
        }
      }
    }
  }

  /**
   * Render active VFX instances onto a CanvasRenderingContext2D.
   * Pass `layer` ('behind' or 'front') to sandwich character sprites between VFX layers.
   */
  public render(ctx: CanvasRenderingContext2D, layer?: VfxLayer): void {
    if (this.instances.length === 0) return;

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      if (layer && inst.layer !== layer) continue;

      const sheet = this.getRenderableSheet(inst.def.key, inst.color);
      if (!sheet) continue;

      const rawFrame = Math.floor(inst.elapsed * inst.fps);
      const frameIndex = inst.loop
        ? rawFrame % inst.def.frameCount
        : Math.min(rawFrame, inst.def.frameCount - 1);

      let alpha = inst.alpha;
      if (inst.fadeOutSeconds > 0) {
        const endTime = inst.duration ?? (inst.loop ? null : inst.def.frameCount / inst.fps);
        if (endTime !== null) {
          const remaining = endTime - inst.elapsed;
          if (remaining < inst.fadeOutSeconds) {
            alpha *= clamp(remaining / inst.fadeOutSeconds, 0, 1);
          }
        }
      }
      if (alpha <= 0.004) continue;

      this.blitFrame(ctx, sheet, inst.def, frameIndex, {
        x: inst.x,
        y: inst.y,
        scaleX: inst.scaleX,
        scaleY: inst.scaleY,
        rotation: inst.rotation,
        flipX: inst.flipX,
        flipY: inst.flipY,
        alpha,
        blendMode: inst.color.blendMode,
        usePivot: inst.usePivot,
      });
    }
  }

  /**
   * Stateless helper to draw a single frame immediately (useful for custom effects/previews).
   * Silently no-ops if the sprite sheet is still loading or failed.
   */
  public drawFrame(
    ctx: CanvasRenderingContext2D,
    key: VfxKey,
    frameIndex: number,
    options: VfxDrawFrameOptions
  ): void {
    const def = VFX_MANIFEST[key];
    if (!def) return;
    this.ensureLoading(key);
    const color = resolveColorSpec(options.palette, options.blendMode);
    const sheet = this.getRenderableSheet(key, color);
    if (!sheet) return;

    const safeFrame = Math.abs(Math.floor(frameIndex)) % def.frameCount;
    const baseScale = options.scale ?? 1;

    this.blitFrame(ctx, sheet, def, safeFrame, {
      x: options.x,
      y: options.y,
      scaleX: baseScale * (options.scaleX ?? 1),
      scaleY: baseScale * (options.scaleY ?? 1),
      rotation: options.rotation ?? 0,
      flipX: Boolean(options.flipX),
      flipY: Boolean(options.flipY),
      alpha: clamp(options.alpha ?? 1, 0, 1),
      blendMode: color.blendMode,
      usePivot: options.usePivot ?? true,
    });
  }

  /** Pre-warm a recolored offscreen sheet into cache to prevent any first-hit hitch */
  public warmPalette(key: VfxKey, palette: VfxPaletteId | VfxColorOptions): void {
    this.ensureLoading(key);
    if (!this.isReady(key)) return;
    const spec = resolveColorSpec(palette);
    this.getRenderableSheet(key, spec);
  }

  private ensureLoading(key: VfxKey): void {
    if (typeof Image === 'undefined') return;
    const status = this.statuses.get(key);
    if (status === 'loading' || status === 'loaded' || status === 'failed') return;

    const def = VFX_MANIFEST[key];
    if (!def) return;

    this.statuses.set(key, 'loading');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      this.images.set(key, img);
      this.statuses.set(key, 'loaded');
    };
    img.onerror = () => {
      this.images.delete(key);
      this.statuses.set(key, 'failed');
    };
    img.src = def.src;
    this.images.set(key, img);
  }

  private getRenderableSheet(
    key: VfxKey,
    color: NormalizedColorSpec
  ): CanvasImageSource | null {
    if (!this.isReady(key)) return null;
    const img = this.images.get(key)!;
    if (color.isIdentity) return img;

    const fullCacheKey = `${key}|${color.cacheKey}`;
    const existing = this.recolorCache.get(fullCacheKey);
    if (existing) {
      // Refresh LRU position (Map preserves insertion order)
      this.recolorCache.delete(fullCacheKey);
      this.recolorCache.set(fullCacheKey, existing);
      return existing.surface;
    }

    const entry = buildRecoloredSheet(img, color);
    if (!entry) {
      // Safe fallback to original un-tinted image rather than crashing or dropping frame
      return img;
    }

    this.evictCacheIfNeeded(entry.byteSize);
    this.recolorCache.set(fullCacheKey, entry);
    this.cacheBytes += entry.byteSize;
    return entry.surface;
  }

  private evictCacheIfNeeded(incomingBytes: number): void {
    while (
      this.recolorCache.size > 0 &&
      (this.recolorCache.size >= this.maxCacheEntries ||
        this.cacheBytes + incomingBytes > this.maxCacheBytes)
    ) {
      const oldestKey = this.recolorCache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.recolorCache.get(oldestKey);
      this.recolorCache.delete(oldestKey);
      if (oldest) {
        this.cacheBytes = Math.max(0, this.cacheBytes - oldest.byteSize);
      }
    }
  }

  private blitFrame(
    ctx: CanvasRenderingContext2D,
    sheet: CanvasImageSource,
    def: VfxSpriteDefinition,
    frameIndex: number,
    params: {
      x: number;
      y: number;
      scaleX: number;
      scaleY: number;
      rotation: number;
      flipX: boolean;
      flipY: boolean;
      alpha: number;
      blendMode: VfxBlendMode;
      usePivot: boolean;
    }
  ): void {
    const col = frameIndex % def.cols;
    const row = Math.floor(frameIndex / def.cols);
    const sx = col * def.frameWidth;
    const sy = row * def.frameHeight;
    const sw = def.frameWidth;
    const sh = def.frameHeight;

    const anchorX = params.usePivot ? def.pivotX : sw * 0.5;
    const anchorY = params.usePivot ? def.pivotY : sh * 0.5;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= params.alpha;
    ctx.globalCompositeOperation = params.blendMode;
    ctx.translate(params.x, params.y);
    if (params.rotation !== 0) {
      ctx.rotate(params.rotation);
    }
    const finalScaleX = params.flipX ? -params.scaleX : params.scaleX;
    const finalScaleY = params.flipY ? -params.scaleY : params.scaleY;
    ctx.scale(finalScaleX, finalScaleY);
    ctx.drawImage(sheet, sx, sy, sw, sh, -anchorX, -anchorY, sw, sh);
    ctx.restore();
  }
}

/** Optional convenience singleton for shared preload across arena mounts */
export const sharedVfxEngine = new VfxSpriteEngine();
