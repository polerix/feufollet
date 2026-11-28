/**
 * Procedurally generated pixel-art fireplace simulation and renderer.
 * Features a dynamic chunky pixel grid, perspective beveled brick side walls,
 * soot-stained back masonry with real-time dynamic firelight radiance,
 * varied whole logs, split logs, and breakable log parts with oriented hitbox
 * geometry, per-wood resource burn rates, interactive iron fire poker nudging
 * and click-and-hold dragging, automatic unattended wood replenishment,
 * high-contrast advected flame physics, and rising glowing pixel embers.
 */

import { HearthDecorRenderer } from './decorRenderer';
import { EmberContextBounds, EmberParticleSystem } from './emberParticles';
import { IronFirePoker } from './ironPoker';
import {
  DEFAULT_DECOR_STATE,
  HearthDecorState,
  MagicFireTheme,
  PaperKind,
  StickToolKind,
} from './progression';

export interface FireStats {
  fuel: number;       // 0.20 (smoldering embers) to 1.0 (roaring blaze)
  logCount: number;   // visual logs & log parts stacked
  liveHeat: number;   // smoothed average heat output (0..1) for audio coupling
  careScore: number;  // cumulative fire-care progression points
  roastLevel: number; // 0..1.25 current stick roast / heat level
}

export type StickFxKind = 'sizzle' | 'voodoo' | 'one_ring';

export interface PokerActionResult {
  insideFirebox: boolean;
  hitWood: boolean;
  crackedWood: boolean;
  grabbedLog: boolean;
}

type LogKind =
  | 'round_oak'
  | 'split_wedge'
  | 'split_plank'
  | 'birch_split'
  | 'charred_knot'
  | 'log_chunk';

interface StackedLog {
  id: number;
  kind: LogKind;
  isPart: boolean;
  cx: number;         // normalized offset within firebox cavity (-0.42..0.42)
  yFromBase: number;  // pixel height above hearth floor (0.8..20)
  vx: number;         // normalized cavity units / sec
  vy: number;         // grid pixels / sec (positive = upward)
  length: number;     // normalized fraction of cavity width (0.12..0.44)
  thickness: number;  // half-height in virtual pixels (1.0..2.5)
  slope: number;      // vertical delta from left to right (-5.5..5.5)
  vSlope: number;     // rotational tilt velocity
  endSide: -1 | 1;    // which end shows cut cross-section / split face
  seed: number;
  charAge: number;    // 0 = freshly dropped wood, 1 = deeply charred glowing log
  resource: number;   // remaining burnable wood mass (1.0 full -> 0 consumed)
  burnRate: number;   // archetype-specific resource burn multiplier
}

interface FallingLog {
  spec: StackedLog;
  x: number;
  y: number;
  targetY: number;
  vy: number;
  widthPx: number;
}

interface LogHit {
  log: StackedLog;
  index: number;
  hitT: number; // -1 (left end) .. +1 (right end)
  dist: number;
}

interface BurningPaper {
  id: number;
  kind: PaperKind;
  x: number;
  y: number;
  targetY: number;
  vx: number;
  vy: number;
  phase: number;
  burnProgress: number; // 0 = intact -> 1 = completely reduced to ash
  landed: boolean;
  widthPx: number;
  heightPx: number;
  seed: number;
}

// Per-wood resource burn rates & mass multipliers
const WOOD_BURN_RATES: Record<LogKind, number> = {
  round_oak: 0.66,    // Dense hardwood — slow steady burn
  charred_knot: 0.72, // Heavy knotted heartwood — deep glowing coals
  split_wedge: 1.00,  // Balanced split oak wedge
  birch_split: 1.24,  // Papery dry birch — lively bright burn
  split_plank: 1.30,  // Thinner split plank — faster intense flame
  log_chunk: 1.42,    // Smaller broken log part — brisk ember burn
};

// Log pixel material codes stored in logMask:
// 0 = empty
// 1 = glowing incandescent coal / ember bed
// 2 = dark charcoal / rough bark
// 3 = warm reddish-brown oak/cedar bark
// 4 = pale split heartwood (freshly split flat face)
// 5 = cut end-grain (concentric wood face on round/split log ends)
// 6 = glowing ember crack / hot fissure on burning bark
// 7 = pale birch bark (silvery cream with dark horizontal flecks)

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, y: number): number {
  return smoothNoise2D(x, y) * 0.64 + smoothNoise2D(x * 2.05 + 13.7, y * 2.09 + 7.1) * 0.36;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

type ColorStop = { t: number; r: number; g: number; b: number; a: number };

// High-contrast, vivid pixel-art flame palettes with distinct stepped tonal bands
const CLASSIC_STOPS: ColorStop[] = [
  { t: 0.16, r: 58,  g: 8,   b: 6,   a: 0.0 },
  { t: 0.23, r: 126, g: 16,  b: 6,   a: 0.82 },
  { t: 0.35, r: 196, g: 38,  b: 6,   a: 0.96 },
  { t: 0.49, r: 242, g: 82,  b: 8,   a: 1.0 },
  { t: 0.63, r: 255, g: 146, b: 14,  a: 1.0 },
  { t: 0.76, r: 255, g: 208, b: 30,  a: 1.0 },
  { t: 0.87, r: 255, g: 244, b: 112, a: 1.0 },
  { t: 0.95, r: 255, g: 254, b: 222, a: 1.0 },
  { t: 1.00, r: 255, g: 255, b: 248, a: 1.0 },
];

const EMERALD_STOPS: ColorStop[] = [
  { t: 0.16, r: 6,   g: 38,  b: 18,  a: 0.0 },
  { t: 0.23, r: 10,  g: 94,  b: 38,  a: 0.82 },
  { t: 0.35, r: 14,  g: 156, b: 58,  a: 0.96 },
  { t: 0.49, r: 24,  g: 214, b: 84,  a: 1.0 },
  { t: 0.63, r: 64,  g: 248, b: 122, a: 1.0 },
  { t: 0.76, r: 142, g: 255, b: 164, a: 1.0 },
  { t: 0.87, r: 206, g: 255, b: 214, a: 1.0 },
  { t: 0.95, r: 238, g: 255, b: 242, a: 1.0 },
  { t: 1.00, r: 250, g: 255, b: 252, a: 1.0 },
];

const COBALT_STOPS: ColorStop[] = [
  { t: 0.16, r: 10,  g: 16,  b: 64,  a: 0.0 },
  { t: 0.23, r: 16,  g: 42,  b: 142, a: 0.82 },
  { t: 0.35, r: 24,  g: 84,  b: 212, a: 0.96 },
  { t: 0.49, r: 38,  g: 142, b: 250, a: 1.0 },
  { t: 0.63, r: 78,  g: 196, b: 255, a: 1.0 },
  { t: 0.76, r: 148, g: 228, b: 255, a: 1.0 },
  { t: 0.87, r: 208, g: 244, b: 255, a: 1.0 },
  { t: 0.95, r: 238, g: 252, b: 255, a: 1.0 },
  { t: 1.00, r: 250, g: 255, b: 255, a: 1.0 },
];

const VIOLET_STOPS: ColorStop[] = [
  { t: 0.16, r: 38,  g: 8,   b: 54,  a: 0.0 },
  { t: 0.23, r: 88,  g: 16,  b: 128, a: 0.82 },
  { t: 0.35, r: 146, g: 28,  b: 196, a: 0.96 },
  { t: 0.49, r: 204, g: 52,  b: 238, a: 1.0 },
  { t: 0.63, r: 242, g: 102, b: 255, a: 1.0 },
  { t: 0.76, r: 255, g: 164, b: 255, a: 1.0 },
  { t: 0.87, r: 255, g: 214, b: 255, a: 1.0 },
  { t: 0.95, r: 255, g: 240, b: 255, a: 1.0 },
  { t: 1.00, r: 255, g: 250, b: 255, a: 1.0 },
];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 1) + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ];
}

function getThemeLightRGB(theme: MagicFireTheme, time: number): [number, number, number] {
  if (theme === 'emerald') return [68, 224, 112];
  if (theme === 'cobalt') return [74, 172, 248];
  if (theme === 'violet') return [208, 92, 244];
  if (theme === 'prismatic') return hslToRgb(time * 0.14, 0.92, 0.58);
  return [232, 118, 42];
}

function sampleStops(stops: ColorStop[], heat: number): [number, number, number, number] {
  const last = stops[stops.length - 1];
  if (heat >= last.t) return [last.r, last.g, last.b, last.a];

  for (let i = 0; i < stops.length - 1; i++) {
    const s0 = stops[i];
    const s1 = stops[i + 1];
    if (heat >= s0.t && heat <= s1.t) {
      const f = (heat - s0.t) / (s1.t - s0.t);
      return [
        lerp(s0.r, s1.r, f),
        lerp(s0.g, s1.g, f),
        lerp(s0.b, s1.b, f),
        lerp(s0.a, s1.a, f),
      ];
    }
  }
  return [last.r, last.g, last.b, last.a];
}

function sampleFireColor(
  rawHeat: number,
  theme: MagicFireTheme = 'classic',
  time = 0,
  xNorm = 0.5
): [number, number, number, number] {
  if (rawHeat <= CLASSIC_STOPS[0].t) return [0, 0, 0, 0];

  const norm = clamp((rawHeat - 0.16) / 0.84, 0, 1);
  const contrasted = norm * norm * (3 - 2 * norm);
  const stepped = Math.round(contrasted * 8) / 8;
  const heat = 0.16 + lerp(contrasted, stepped, 0.58) * 0.84;

  if (theme === 'prismatic') {
    const alpha = heat < 0.23 ? ((heat - 0.16) / 0.07) * 0.82 : heat < 0.35 ? 0.94 : 1.0;
    const hue = time * 0.18 + xNorm * 0.65 + (1 - norm) * 0.28;
    const lightness = clamp(0.24 + norm * 0.68, 0.24, 0.96);
    const sat = norm > 0.85 ? 0.55 : 0.96;
    const [r, g, b] = hslToRgb(hue, sat, lightness);
    return [r, g, b, alpha];
  }

  const stops =
    theme === 'emerald'
      ? EMERALD_STOPS
      : theme === 'cobalt'
      ? COBALT_STOPS
      : theme === 'violet'
      ? VIOLET_STOPS
      : CLASSIC_STOPS;

  return sampleStops(stops, heat);
}

const LOG_ROTATION: LogKind[] = [
  'split_wedge',
  'round_oak',
  'birch_split',
  'split_plank',
  'charred_knot',
];

export class FireplaceSimulation {
  private gridW = 74;
  private gridH = 42;
  private sideWidth = 8;
  private hearthY = 40;

  private heat!: Float32Array;
  private heatNext!: Float32Array;
  private lightMap!: Float32Array;
  private lightTemp!: Float32Array;
  private logMask!: Uint8Array;
  private logCharMap!: Float32Array;

  private pixelCanvas: HTMLCanvasElement;
  private pixelCtx: CanvasRenderingContext2D;
  private pixelImageData!: ImageData;

  private bloomCanvas: HTMLCanvasElement;
  private bloomCtx: CanvasRenderingContext2D;
  private bloomImageData!: ImageData;

  private embers = new EmberParticleSystem();
  private poker = new IronFirePoker();
  private decorRenderer = new HearthDecorRenderer();

  private stackedLogs: StackedLog[] = [];
  private fallingLogs: FallingLog[] = [];
  private burningPapers: BurningPaper[] = [];
  private nextLogId = 1;
  private nextPaperId = 1;
  private logKindCursor = 0;

  // Unlockable hearth customization & fire-care progression state
  private magicTheme: MagicFireTheme = 'classic';
  private sparklesEnabled = false;
  private decorState: HearthDecorState = { ...DEFAULT_DECOR_STATE };
  private careScore = 0;

  // Interactive click-and-hold poker dragging state
  private grabbedLogId: number | null = null;
  private grabOffsetX = 0;
  private grabOffsetY = 0;
  private lastDragGridX = 0;
  private lastDragGridY = 0;
  private pointerGridX = 0;
  private pointerGridY = 0;

  // Unattended auto-log replenishment timer & audio callbacks
  private unattendedSec = 0;
  private autoLogCooldownSec = 0;
  private onAutoLogDrop?: () => void;
  private onStickFx?: (kind: StickFxKind, pan: number) => void;

  private fuel = 0.64;
  private speed = 1.0;
  private simTime = 0;
  private accumulator = 0;
  private flareBoost = 0;
  private liveHeat = 0.64;

  // Wandering plume anchors for dramatic multi-peak flame silhouette
  private plumes = [
    { baseOffset: -0.35, phase: 0.4, freq: 1.2, weight: 0.78 },
    { baseOffset: -0.15, phase: 2.1, freq: 0.95, weight: 1.0 },
    { baseOffset: 0.04,  phase: 4.0, freq: 1.12, weight: 1.12 },
    { baseOffset: 0.22,  phase: 1.3, freq: 0.88, weight: 1.02 },
    { baseOffset: 0.37,  phase: 5.2, freq: 1.28, weight: 0.84 },
  ];

  constructor(viewportW: number, viewportH: number, onAutoLogDrop?: () => void) {
    this.onAutoLogDrop = onAutoLogDrop;

    this.pixelCanvas = document.createElement('canvas');
    const pCtx = this.pixelCanvas.getContext('2d');
    if (!pCtx) throw new Error('Unable to initialize 2D pixel canvas');
    this.pixelCtx = pCtx;

    this.bloomCanvas = document.createElement('canvas');
    const bCtx = this.bloomCanvas.getContext('2d');
    if (!bCtx) throw new Error('Unable to initialize 2D bloom canvas');
    this.bloomCtx = bCtx;

    this.seedInitialLogs();
    this.resize(viewportW, viewportH);

    const bounds = this.getEmberBounds();
    for (let i = 0; i < 48; i++) {
      this.stepPhysics(1 / 30);
      this.embers.update(1 / 30, this.fuel, 0, this.heat, bounds);
    }
  }

  public setAutoLogCallback(cb?: () => void): void {
    this.onAutoLogDrop = cb;
  }

  public setStickFxCallback(cb?: (kind: StickFxKind, pan: number) => void): void {
    this.onStickFx = cb;
  }

  public setCareScore(score: number): void {
    this.careScore = Math.max(this.careScore, Math.max(0, score));
  }

  public setMagicTheme(theme: MagicFireTheme): void {
    this.magicTheme = theme;
  }

  public setSparklesEnabled(enabled: boolean): void {
    this.sparklesEnabled = enabled;
  }

  public setDecorState(decor: HearthDecorState): void {
    this.decorState = { ...decor };
  }

  public setStickTool(tool: StickToolKind): void {
    this.poker.setTool(tool);
    if (tool !== 'poker') {
      this.grabbedLogId = null;
    }
  }

  public getStickTool(): StickToolKind {
    return this.poker.getTool();
  }

  public resetStickRoast(): void {
    this.poker.resetRoast();
  }

  /**
   * Tosses a crumpled pixel newspaper, glossy sales flyer, or overdue bill onto the fire.
   */
  public tossPaper(kind: PaperKind): { pan: number; stats: FireStats } {
    this.unattendedSec = 0;
    this.careScore += 3.2;

    const { cavityW, center } = this.getCavityMetrics();
    const offset = (Math.random() - 0.5) * 0.58;
    const x = center + offset * cavityW;
    const targetY = this.hearthY - 4 - Math.random() * 5;

    this.burningPapers.push({
      id: this.nextPaperId++,
      kind,
      x,
      y: Math.max(2, targetY - 17),
      targetY,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 6.5,
      phase: Math.random() * Math.PI * 2,
      burnProgress: 0,
      landed: false,
      widthPx: kind === 'newspaper' ? 7 : kind === 'flyer' ? 6 : 5,
      heightPx: kind === 'newspaper' ? 5 : 4,
      seed: Math.floor(Math.random() * 1000),
    });

    if (this.burningPapers.length > 6) {
      this.burningPapers.shift();
    }

    this.flareBoost = clamp(this.flareBoost + 0.24, 0, 0.82);
    const pan = clamp(offset * 1.4, -0.75, 0.75);
    return { pan, stats: this.getStats() };
  }

  private seedInitialLogs(): void {
    this.stackedLogs = [
      {
        id: this.nextLogId++,
        kind: 'charred_knot',
        isPart: false,
        cx: -0.19,
        yFromBase: 1.6,
        vx: 0,
        vy: 0,
        length: 0.36,
        thickness: 2.2,
        slope: 1.6,
        vSlope: 0,
        endSide: -1,
        seed: 11,
        charAge: 0.68,
        resource: 0.88,
        burnRate: WOOD_BURN_RATES.charred_knot,
      },
      {
        id: this.nextLogId++,
        kind: 'round_oak',
        isPart: false,
        cx: 0.19,
        yFromBase: 1.8,
        vx: 0,
        vy: 0,
        length: 0.38,
        thickness: 2.3,
        slope: -1.8,
        vSlope: 0,
        endSide: 1,
        seed: 27,
        charAge: 0.56,
        resource: 0.94,
        burnRate: WOOD_BURN_RATES.round_oak,
      },
      {
        id: this.nextLogId++,
        kind: 'split_wedge',
        isPart: false,
        cx: -0.05,
        yFromBase: 3.7,
        vx: 0,
        vy: 0,
        length: 0.35,
        thickness: 1.8,
        slope: -2.6,
        vSlope: 0,
        endSide: -1,
        seed: 43,
        charAge: 0.28,
        resource: 0.96,
        burnRate: WOOD_BURN_RATES.split_wedge,
      },
      {
        id: this.nextLogId++,
        kind: 'birch_split',
        isPart: false,
        cx: 0.08,
        yFromBase: 4.5,
        vx: 0,
        vy: 0,
        length: 0.33,
        thickness: 1.6,
        slope: 2.8,
        vSlope: 0,
        endSide: 1,
        seed: 59,
        charAge: 0.20,
        resource: 0.98,
        burnRate: WOOD_BURN_RATES.birch_split,
      },
      {
        id: this.nextLogId++,
        kind: 'split_plank',
        isPart: false,
        cx: -0.11,
        yFromBase: 5.4,
        vx: 0,
        vy: 0,
        length: 0.31,
        thickness: 1.3,
        slope: -2.1,
        vSlope: 0,
        endSide: 1,
        seed: 73,
        charAge: 0.12,
        resource: 1.0,
        burnRate: WOOD_BURN_RATES.split_plank,
      },
      {
        id: this.nextLogId++,
        kind: 'log_chunk',
        isPart: true,
        cx: 0.28,
        yFromBase: 1.2,
        vx: 0,
        vy: 0,
        length: 0.16,
        thickness: 1.3,
        slope: 0.8,
        vSlope: 0,
        endSide: -1,
        seed: 91,
        charAge: 0.44,
        resource: 0.62,
        burnRate: WOOD_BURN_RATES.log_chunk,
      },
    ];
  }

  public resize(viewportW: number, viewportH: number): void {
    const safeW = Math.max(320, viewportW);
    const safeH = Math.max(240, viewportH);
    const aspect = safeW / safeH;

    const nextH = aspect < 0.85 ? 46 : 42;
    const nextW = clamp(Math.round(nextH * aspect), 32, 86);

    if (this.heat && nextW === this.gridW && nextH === this.gridH) {
      return;
    }

    this.gridW = nextW;
    this.gridH = nextH;
    this.sideWidth = Math.max(4, Math.round(nextW * 0.11));
    this.hearthY = nextH - 2;

    const total = nextW * nextH;
    this.heat = new Float32Array(total);
    this.heatNext = new Float32Array(total);
    this.lightMap = new Float32Array(total);
    this.lightTemp = new Float32Array(total);
    this.logMask = new Uint8Array(total);
    this.logCharMap = new Float32Array(total);

    this.pixelCanvas.width = nextW;
    this.pixelCanvas.height = nextH;
    this.pixelImageData = this.pixelCtx.createImageData(nextW, nextH);

    this.bloomCanvas.width = nextW;
    this.bloomCanvas.height = nextH;
    this.bloomImageData = this.bloomCtx.createImageData(nextW, nextH);

    this.embers.reset();
    this.rebuildLogMask();
    const bounds = this.getEmberBounds();
    for (let i = 0; i < 36; i++) {
      this.stepPhysics(1 / 30);
      this.embers.update(1 / 30, this.fuel, 0, this.heat, bounds);
    }
  }

  private getEmberBounds(): EmberContextBounds {
    return {
      gridW: this.gridW,
      gridH: this.gridH,
      cavityLeft: this.sideWidth + 1,
      cavityRight: this.gridW - this.sideWidth - 2,
      hearthY: this.hearthY,
    };
  }

  private getCavityMetrics() {
    const cavityLeft = this.sideWidth + 2;
    const cavityRight = this.gridW - this.sideWidth - 3;
    const cavityW = Math.max(12, cavityRight - cavityLeft + 1);
    const center = (cavityLeft + cavityRight) * 0.5;
    const baseY = this.hearthY - 1;
    return { cavityLeft, cavityRight, cavityW, center, baseY };
  }

  /**
   * Computes exact oriented hitbox endpoints in virtual grid space for a stacked log or log part.
   */
  private getLogSegment(log: StackedLog) {
    const { cavityW, center, baseY } = this.getCavityMetrics();
    const halfLen = clamp(cavityW * log.length * 0.5, 2.5, 16);
    const midX = center + log.cx * cavityW;
    const midY = baseY - log.yFromBase;
    const effThickness = log.thickness * (0.68 + 0.32 * clamp(log.resource, 0, 1));
    return {
      x0: midX - halfLen,
      y0: midY - log.slope * 0.5,
      x1: midX + halfLen,
      y1: midY + log.slope * 0.5,
      midX,
      midY,
      halfLen,
      radius: effThickness + 0.85,
    };
  }

  /**
   * Oriented capsule hitbox test against all stacked logs & log parts (top-most visual log first).
   */
  private hitTestLogs(gx: number, gy: number, extraPadding = 0): LogHit | null {
    // Match visual draw order (highest yFromBase drawn on top -> test highest first)
    const indexed = this.stackedLogs
      .map((log, index) => ({ log, index }))
      .sort((a, b) => b.log.yFromBase - a.log.yFromBase);

    for (const item of indexed) {
      const seg = this.getLogSegment(item.log);
      const vx = seg.x1 - seg.x0;
      const vy = seg.y1 - seg.y0;
      const lenSq = Math.max(0.0001, vx * vx + vy * vy);
      const t = clamp(((gx - seg.x0) * vx + (gy - seg.y0) * vy) / lenSq, 0, 1);
      const projX = seg.x0 + vx * t;
      const projY = seg.y0 + vy * t;
      const dist = Math.hypot(gx - projX, gy - projY);

      if (dist <= seg.radius + extraPadding) {
        return {
          log: item.log,
          index: item.index,
          hitT: t * 2 - 1, // -1 left end .. +1 right end
          dist,
        };
      }
    }

    return null;
  }

  public isPointOverWood(normX: number, normY: number): boolean {
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    return this.hitTestLogs(gx, gy, 0.35) !== null;
  }

  public setSpeed(nextSpeed: number): void {
    this.speed = clamp(nextSpeed, 0.25, 2.5);
  }

  public getSpeed(): number {
    return this.speed;
  }

  public getStats(): FireStats {
    return {
      fuel: this.fuel,
      logCount: this.stackedLogs.length,
      liveHeat: this.liveHeat,
      careScore: this.careScore,
      roastLevel: this.poker.getRoastLevel(),
    };
  }

  private computeFuelFromWoodResources(): number {
    let totalMass = 0;
    for (let i = 0; i < this.stackedLogs.length; i++) {
      const log = this.stackedLogs[i];
      const sizeWeight = log.isPart ? 0.52 : 1.0;
      totalMass += clamp(log.resource, 0, 1.2) * sizeWeight;
    }
    // Map ~0..6.2 units of wood resource onto cozy fuel range 0.20..1.0
    return clamp(0.20 + (totalMass / 6.0) * 0.80, 0.20, 1.0);
  }

  private generateNextLogSpec(): StackedLog {
    const idx = (this.logKindCursor + (Math.random() < 0.25 ? 1 : 0)) % LOG_ROTATION.length;
    this.logKindCursor = (this.logKindCursor + 1) % LOG_ROTATION.length;
    const kind = LOG_ROTATION[idx];

    const stackDepth = Math.min(this.stackedLogs.length, 7);
    const tierY = 2.6 + Math.min(stackDepth, 5) * 0.85 + (Math.random() - 0.5) * 1.1;
    const sideBias = (this.nextLogId % 2 === 0 ? -1 : 1) * (0.04 + Math.random() * 0.2);
    const slopeSign = sideBias > 0 ? -1 : 1;

    const base = {
      id: this.nextLogId++,
      kind,
      isPart: false,
      vx: 0,
      vy: 0,
      vSlope: 0,
      endSide: (Math.random() < 0.5 ? -1 : 1) as -1 | 1,
      seed: Math.floor(Math.random() * 1000),
      charAge: kind === 'charred_knot' ? 0.18 : 0.0,
      resource: kind === 'round_oak' ? 1.15 : kind === 'charred_knot' ? 1.1 : 1.0,
      burnRate: WOOD_BURN_RATES[kind],
    };

    if (kind === 'split_wedge') {
      return {
        ...base,
        cx: clamp(sideBias, -0.25, 0.25),
        yFromBase: clamp(tierY, 2.2, 7.8),
        length: 0.30 + Math.random() * 0.11,
        thickness: 1.65 + Math.random() * 0.42,
        slope: slopeSign * (1.8 + Math.random() * 2.2),
      };
    }

    if (kind === 'split_plank') {
      return {
        ...base,
        cx: clamp(sideBias * 0.9, -0.23, 0.23),
        yFromBase: clamp(tierY + 0.5, 2.6, 8.2),
        length: 0.34 + Math.random() * 0.12,
        thickness: 1.2 + Math.random() * 0.3,
        slope: slopeSign * (2.2 + Math.random() * 2.4),
      };
    }

    if (kind === 'birch_split') {
      return {
        ...base,
        cx: clamp(sideBias, -0.24, 0.24),
        yFromBase: clamp(tierY + 0.3, 2.4, 7.8),
        length: 0.28 + Math.random() * 0.10,
        thickness: 1.5 + Math.random() * 0.35,
        slope: slopeSign * (1.5 + Math.random() * 2.3),
      };
    }

    if (kind === 'round_oak') {
      return {
        ...base,
        cx: clamp(sideBias * 1.05, -0.25, 0.25),
        yFromBase: clamp(tierY - 0.2, 2.0, 7.2),
        length: 0.30 + Math.random() * 0.12,
        thickness: 2.05 + Math.random() * 0.4,
        slope: slopeSign * (1.2 + Math.random() * 1.9),
      };
    }

    return {
      ...base,
      cx: clamp(sideBias, -0.24, 0.24),
      yFromBase: clamp(tierY - 0.4, 1.8, 6.8),
      length: 0.32 + Math.random() * 0.10,
      thickness: 2.1 + Math.random() * 0.4,
      slope: slopeSign * (1.0 + Math.random() * 1.7),
    };
  }

  /**
   * Drops a fresh varied log or split log onto the fire, intensifying flames and scattering sparks.
   */
  public addWood(isAutomatic = false): FireStats {
    if (!isAutomatic) {
      this.unattendedSec = 0;
      this.careScore += 4.0;
    }
    this.flareBoost = clamp(this.flareBoost + 0.44, 0, 0.78);

    const spec = this.generateNextLogSpec();
    const { cavityW, center } = this.getCavityMetrics();

    const dropX = center + spec.cx * cavityW;
    const targetY = this.hearthY - 1 - spec.yFromBase;

    this.fallingLogs.push({
      spec,
      x: dropX,
      y: Math.max(4, targetY - 15),
      targetY,
      vy: 15,
      widthPx: clamp(Math.round(cavityW * spec.length), 8, 22),
    });

    this.fuel = clamp(Math.max(this.fuel + 0.14, this.computeFuelFromWoodResources() + 0.1), 0.20, 1.0);
    return this.getStats();
  }

  /**
   * Activates the black iron fire poker at pointerdown and checks if a log or log part is hooked.
   */
  public beginPokerInteraction(normX: number, normY: number): PokerActionResult {
    this.unattendedSec = 0;
    this.poker.activateAt(normX, normY);

    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    this.pointerGridX = gx;
    this.pointerGridY = gy;
    this.lastDragGridX = gx;
    this.lastDragGridY = gy;

    const cavityLeft = this.sideWidth + 1;
    const cavityRight = this.gridW - this.sideWidth - 2;
    const insideFirebox = gx >= cavityLeft && gx <= cavityRight && gy <= this.hearthY + 1;

    if (!insideFirebox) {
      this.grabbedLogId = null;
      return { insideFirebox: false, hitWood: false, crackedWood: false, grabbedLog: false };
    }

    // Only hook & drag logs when the Black Iron Fire Poker is equipped
    if (this.poker.getTool() !== 'poker') {
      this.grabbedLogId = null;
      return { insideFirebox: true, hitWood: false, crackedWood: false, grabbedLog: false };
    }

    const hit = this.hitTestLogs(gx, gy, 0.5);
    if (hit) {
      const seg = this.getLogSegment(hit.log);
      this.grabbedLogId = hit.log.id;
      this.grabOffsetX = seg.midX - gx;
      this.grabOffsetY = seg.midY - gy;
      // Stop momentum immediately while held by the poker hook
      hit.log.vx = 0;
      hit.log.vy = 0;
      hit.log.vSlope = 0;
      return { insideFirebox: true, hitWood: true, crackedWood: false, grabbedLog: true };
    }

    this.grabbedLogId = null;
    return { insideFirebox: true, hitWood: false, crackedWood: false, grabbedLog: false };
  }

  /**
   * Moves the iron poker during click-and-hold; if a log or log part is grabbed, drags it smoothly.
   */
  public dragPokerTo(normX: number, normY: number, dragActive: boolean): { movedLog: boolean } {
    this.unattendedSec = 0;
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    this.pointerGridX = gx;
    this.pointerGridY = gy;

    const dx = gx - this.lastDragGridX;
    const dy = gy - this.lastDragGridY;
    this.lastDragGridX = gx;
    this.lastDragGridY = gy;

    let movedLog = false;

    if (dragActive && this.grabbedLogId !== null) {
      const log = this.stackedLogs.find((l) => l.id === this.grabbedLogId);
      if (log) {
        const { cavityW, center, baseY } = this.getCavityMetrics();
        const halfMargin = log.length * 0.46;
        const desiredMidX = gx + this.grabOffsetX;
        const desiredMidY = gy + this.grabOffsetY;

        const nextCx = clamp((desiredMidX - center) / cavityW, -0.45 + halfMargin, 0.45 - halfMargin);
        const nextYFromBase = clamp(baseY - desiredMidY, 0.9, Math.max(10, this.hearthY - 12));

        const moveDist = Math.hypot(dx, dy);
        log.cx = lerp(log.cx, nextCx, 0.72);
        log.yFromBase = lerp(log.yFromBase, nextYFromBase, 0.72);
        log.vx = (dx / Math.max(1, cavityW)) * 18;
        log.vy = -dy * 14;
        // Natural slight tilt as the iron poker pulls a log sideways
        log.slope = clamp(log.slope + dx * 0.14, -5.2, 5.2);
        log.vSlope = 0;

        if (moveDist > 0.12) {
          movedLog = true;
          this.careScore += 0.08;
          this.nudgeOverlappingLogs(log, dx, dy);
          this.rebuildLogMask();

          // Moving glowing wood stirs up sparks & airflow heat
          if (Math.random() < 0.42) {
            this.embers.emitBurst(desiredMidX, Math.min(desiredMidY + 1, this.hearthY - 1.5), 2, this.getEmberBounds());
          }
          this.flareBoost = clamp(this.flareBoost + 0.015, 0, 0.74);
        }
      }
    }

    this.poker.moveTo(normX, normY, movedLog || (dragActive && this.grabbedLogId !== null));
    return { movedLog };
  }

  /**
   * Ends poker interaction: either releases a dragged log or executes a crisp stoke nudge jab.
   */
  public endPokerInteraction(normX: number, normY: number, wasDrag: boolean): PokerActionResult {
    this.unattendedSec = 0;
    const grabbedId = this.grabbedLogId;
    this.grabbedLogId = null;

    if (this.poker.getTool() !== 'poker') {
      // Gently retract roasting stick after hover/click without knocking logs
      this.poker.release();
      return { insideFirebox: true, hitWood: false, crackedWood: false, grabbedLog: false };
    }

    if (wasDrag && grabbedId !== null) {
      const log = this.stackedLogs.find((l) => l.id === grabbedId);
      if (log) {
        this.careScore += 2.2;
        // Clamp carry velocity gently so dropped log settles cleanly
        log.vx = clamp(log.vx * 0.35, -0.45, 0.45);
        log.vy = clamp(log.vy * 0.25, -6, 7);
        const seg = this.getLogSegment(log);
        this.embers.emitBurst(seg.midX, seg.midY, 7, this.getEmberBounds());
      }
      this.poker.release();
      return { insideFirebox: true, hitWood: true, crackedWood: false, grabbedLog: true };
    }

    // Quick click: execute iron fire poker stoke jab & physical wood nudge!
    this.poker.triggerJab();
    const res = this.stokeAt(normX, normY);
    this.poker.release();
    return res;
  }

  private nudgeOverlappingLogs(mover: StackedLog, dx: number, dy: number): void {
    const { cavityW } = this.getCavityMetrics();
    const mSeg = this.getLogSegment(mover);

    for (let i = 0; i < this.stackedLogs.length; i++) {
      const other = this.stackedLogs[i];
      if (other.id === mover.id) continue;
      const oSeg = this.getLogSegment(other);
      const distX = oSeg.midX - mSeg.midX;
      const distY = oSeg.midY - mSeg.midY;
      const overlapX = mSeg.halfLen + oSeg.halfLen - Math.abs(distX);
      const overlapY = mSeg.radius + oSeg.radius - Math.abs(distY);

      if (overlapX > 0.6 && overlapY > 0.2) {
        const pushDir = distX >= 0 ? 1 : -1;
        other.vx = clamp(other.vx + (dx / Math.max(1, cavityW)) * 4.5 + pushDir * 0.08, -0.5, 0.5);
        other.vy = clamp(other.vy + Math.max(0.5, -dy * 0.4), -4, 5);
        other.vSlope = clamp(other.vSlope + pushDir * 2.2, -9, 9);
      }
    }
  }

  /**
   * Interactively stokes the fire: nudges hit wood logs/parts physically, can split
   * heavily charred logs into movable parts, boosts localized heat, and scatters embers.
   */
  public stokeAt(normX: number, normY: number): PokerActionResult {
    this.unattendedSec = 0;
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    const cavityLeft = this.sideWidth + 1;
    const cavityRight = this.gridW - this.sideWidth - 2;

    if (gx < cavityLeft || gx > cavityRight || gy > this.hearthY + 1) {
      return { insideFirebox: false, hitWood: false, crackedWood: false, grabbedLog: false };
    }

    // Localized flame surge around the iron poker tip
    const radius = 5;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = Math.round(gx) + dx;
        const y = Math.round(gy) + dy;
        if (x < cavityLeft || x > cavityRight || y < 2 || y >= this.hearthY) continue;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius) {
          const boost = (1 - dist / radius) * 0.62;
          const idx = y * this.gridW + x;
          this.heat[idx] = Math.min(1.2, this.heat[idx] + boost);
        }
      }
    }

    let hitWood = false;
    let crackedWood = false;
    const { cavityW } = this.getCavityMetrics();

    // Exact oriented-hitbox check for direct wood nudge
    const directHit = this.hitTestLogs(gx, gy, 0.75);
    if (directHit) {
      hitWood = true;
      const log = directHit.log;

      // Fracture heavily charred whole logs when poked firmly near their span!
      if (!log.isPart && log.charAge > 0.52 && log.length >= 0.24 && Math.abs(directHit.hitT) < 0.72 && this.stackedLogs.length < 11) {
        crackedWood = true;
        this.splitLogIntoParts(directHit.index, directHit.hitT);
      } else {
        // Apply physical nudge impulse + rotational torque based on where along the log hitbox it was poked
        const pokePushX = (gx > this.gridW * 0.5 ? -1 : 1) * 0.14 + (Math.random() - 0.5) * 0.22;
        log.vx = clamp(log.vx + pokePushX - directHit.hitT * 0.14, -0.65, 0.65);
        log.vy = clamp(log.vy + 5.2 + Math.random() * 2.8, -6, 9.5);
        log.vSlope = clamp(log.vSlope + directHit.hitT * 11 + (Math.random() - 0.5) * 3.5, -16, 16);
      }
    }

    // Sympathy nudge to any nearby wood logs within reach of the iron poker jab
    for (let i = 0; i < this.stackedLogs.length; i++) {
      const log = this.stackedLogs[i];
      if (directHit && log.id === directHit.log.id) continue;
      const seg = this.getLogSegment(log);
      const dist = Math.hypot(seg.midX - gx, seg.midY - gy);
      if (dist < seg.halfLen + 4.5) {
        hitWood = true;
        const falloff = clamp(1 - dist / (seg.halfLen + 5), 0.15, 1);
        const dirX = seg.midX >= gx ? 1 : -1;
        log.vx = clamp(log.vx + (dirX * 1.4 * falloff) / Math.max(1, cavityW) * 6, -0.5, 0.5);
        log.vy = clamp(log.vy + 2.8 * falloff, -5, 6);
        log.vSlope = clamp(log.vSlope + dirX * 4.5 * falloff, -12, 12);
      }
    }

    this.rebuildLogMask();
    this.careScore += hitWood ? 3.2 : 2.2;
    this.flareBoost = clamp(this.flareBoost + (hitWood ? 0.26 : 0.18), 0, 0.78);
    this.embers.emitBurst(gx, Math.min(gy, this.hearthY - 1.5), crackedWood ? 24 : hitWood ? 18 : 13, this.getEmberBounds());

    return { insideFirebox: true, hitWood, crackedWood, grabbedLog: false };
  }

  /**
   * Splits a charred log cleanly into two smaller glowing movable log parts.
   */
  private splitLogIntoParts(index: number, hitT: number): void {
    const parent = this.stackedLogs[index];
    if (!parent) return;

    const splitRatio = clamp(0.5 + hitT * 0.18, 0.36, 0.64);
    const leftLen = clamp(parent.length * splitRatio * 0.92, 0.12, 0.24);
    const rightLen = clamp(parent.length * (1 - splitRatio) * 0.92, 0.12, 0.24);

    const leftPart: StackedLog = {
      id: this.nextLogId++,
      kind: parent.kind === 'birch_split' ? 'birch_split' : 'log_chunk',
      isPart: true,
      cx: clamp(parent.cx - parent.length * 0.26, -0.38, 0.34),
      yFromBase: parent.yFromBase + 0.6,
      vx: -0.26 - Math.random() * 0.16,
      vy: 4.5 + Math.random() * 2.5,
      length: leftLen,
      thickness: clamp(parent.thickness * 0.82, 1.0, 1.8),
      slope: clamp(parent.slope * 0.5 - 1.5, -4.5, 4.5),
      vSlope: -9 - Math.random() * 5,
      endSide: 1,
      seed: parent.seed + 17,
      charAge: clamp(parent.charAge * 0.9, 0.45, 0.92),
      resource: parent.resource * splitRatio * 0.95,
      burnRate: WOOD_BURN_RATES.log_chunk,
    };

    const rightPart: StackedLog = {
      id: this.nextLogId++,
      kind: 'log_chunk',
      isPart: true,
      cx: clamp(parent.cx + parent.length * 0.26, -0.34, 0.38),
      yFromBase: parent.yFromBase + 0.6,
      vx: 0.26 + Math.random() * 0.16,
      vy: 4.8 + Math.random() * 2.5,
      length: rightLen,
      thickness: clamp(parent.thickness * 0.82, 1.0, 1.8),
      slope: clamp(parent.slope * 0.5 + 1.5, -4.5, 4.5),
      vSlope: 9 + Math.random() * 5,
      endSide: -1,
      seed: parent.seed + 31,
      charAge: clamp(parent.charAge * 0.9, 0.45, 0.92),
      resource: parent.resource * (1 - splitRatio) * 0.95,
      burnRate: WOOD_BURN_RATES.log_chunk,
    };

    this.stackedLogs.splice(index, 1, leftPart, rightPart);
  }

  /**
   * Updates rigid-body settling, collisions, and per-log resource burn physics.
   */
  private updateLogsPhysics(dt: number): boolean {
    let dirty = false;
    const { cavityW, center, baseY } = this.getCavityMetrics();

    // Sort by height so lower logs provide physical support for upper logs
    const sortedIndices = this.stackedLogs
      .map((l, idx) => ({ y: l.yFromBase, idx }))
      .sort((a, b) => a.y - b.y)
      .map((item) => item.idx);

    for (let s = 0; s < sortedIndices.length; s++) {
      const idx = sortedIndices[s];
      const log = this.stackedLogs[idx];
      if (!log) continue;

      const isGrabbed = log.id === this.grabbedLogId;

      // 1. Sample local fire heat at the log's position to drive realistic per-wood burn rate
      const gx = clamp(Math.round(center + log.cx * cavityW), this.sideWidth + 1, this.gridW - this.sideWidth - 2);
      const gy = clamp(Math.round(baseY - log.yFromBase), 2, this.hearthY - 1);
      const localHeat = clamp(this.heat[gy * this.gridW + gx] + 0.35, 0.35, 1.25);

      const prevCharBucket = Math.floor(log.charAge * 12);
      const prevResBucket = Math.floor(log.resource * 12);

      // Consume log wood resource proportional to wood archetype burn rate, local heat, and fire speed
      const resourceDelta = 0.0052 * log.burnRate * localHeat * (0.45 + this.speed * 0.55) * dt;
      log.resource = Math.max(0, log.resource - resourceDelta);
      log.charAge = Math.min(1.0, log.charAge + resourceDelta * 1.45);

      if (Math.floor(log.charAge * 12) !== prevCharBucket || Math.floor(log.resource * 12) !== prevResBucket) {
        dirty = true;
      }

      if (isGrabbed) continue;

      // 2. Compute resting support height from hearth floor + logs physically underneath
      const effThick = log.thickness * (0.68 + 0.32 * clamp(log.resource, 0, 1));
      let supportY = Math.max(0.85, effThick * 0.52);

      for (let k = 0; k < s; k++) {
        const below = this.stackedLogs[sortedIndices[k]];
        if (!below || below.id === this.grabbedLogId) continue;
        const horizGap = Math.abs(log.cx - below.cx);
        const spanSum = (log.length + below.length) * 0.38;
        if (horizGap < spanSum) {
          const overlapRatio = 1 - horizGap / Math.max(0.05, spanSum);
          const belowThick = below.thickness * (0.68 + 0.32 * clamp(below.resource, 0, 1));
          const candidateY = below.yFromBase + (belowThick + effThick) * (0.48 + overlapRatio * 0.16);
          if (candidateY > supportY) {
            supportY = Math.min(candidateY, 10.5);
          }
        }
      }

      // 3. Integrate gravity, velocity, friction, wall bounds, and rotational settling
      const moving =
        Math.abs(log.vx) > 0.003 ||
        Math.abs(log.vy) > 0.04 ||
        Math.abs(log.vSlope) > 0.05 ||
        Math.abs(log.yFromBase - supportY) > 0.08;

      if (moving) {
        dirty = true;
        log.vy -= 36 * dt; // Gravity pulling down toward hearth floor
        log.cx += log.vx * dt;
        log.yFromBase += log.vy * dt;
        log.slope = clamp(log.slope + log.vSlope * dt, -5.4, 5.4);

        // Keep inside firebox side walls
        const margin = log.length * 0.48;
        const minCx = -0.45 + margin;
        const maxCx = 0.45 - margin;
        if (log.cx < minCx) {
          log.cx = minCx;
          log.vx = Math.abs(log.vx) * 0.32;
        } else if (log.cx > maxCx) {
          log.cx = maxCx;
          log.vx = -Math.abs(log.vx) * 0.32;
        }

        // Land & settle on supporting wood or glowing ember floor
        if (log.yFromBase <= supportY) {
          if (log.vy < -5.5) {
            // Tiny landing ember scatter when a nudged/dropped log hits the coals
            const seg = this.getLogSegment(log);
            this.embers.emitBurst(seg.midX, seg.midY + 0.5, 4, this.getEmberBounds());
          }
          log.yFromBase = supportY;
          log.vy = log.vy < -2.2 ? -log.vy * 0.16 : 0;
          log.vx *= Math.max(0, 1 - dt * 11);
          log.vSlope *= Math.max(0, 1 - dt * 9);
          // Gently relax extreme slopes when resting on the floor
          if (supportY < 1.6 && Math.abs(log.slope) > 2.2) {
            log.slope = lerp(log.slope, Math.sign(log.slope) * 1.8, clamp(dt * 3.5, 0, 1));
          }
        } else {
          // Slight air damping
          log.vx *= Math.max(0, 1 - dt * 1.6);
          log.vSlope *= Math.max(0, 1 - dt * 3.0);
        }
      }
    }

    // 4. Burn completely consumed logs down into the coal bed (keep at least 2 smoldering chunks)
    for (let i = this.stackedLogs.length - 1; i >= 0; i--) {
      const log = this.stackedLogs[i];
      if (log.id === this.grabbedLogId) continue;
      if (log.resource <= 0.04 && this.stackedLogs.length > 2) {
        const seg = this.getLogSegment(log);
        this.embers.emitBurst(seg.midX, seg.midY, 8, this.getEmberBounds());
        this.stackedLogs.splice(i, 1);
        dirty = true;
      } else if (log.resource <= 0.04) {
        // Keep final basal embers smoldering warmly
        log.resource = 0.06;
      }
    }

    return dirty;
  }

  /**
   * Rasterizes the glowing coal bed and every stacked whole log, split log, and log part.
   */
  private rebuildLogMask(): void {
    const w = this.gridW;
    this.logMask.fill(0);
    this.logCharMap.fill(0);

    const { cavityW, center, baseY } = this.getCavityMetrics();

    const setPixel = (x: number, y: number, mat: number, charAge: number) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix <= this.sideWidth || ix >= w - 1 - this.sideWidth) return;
      if (iy < 4 || iy >= this.hearthY) return;
      const idx = iy * w + ix;
      this.logMask[idx] = mat;
      this.logCharMap[idx] = charAge;
    };

    // 1. Glowing uneven ember/coal bed along the hearth floor
    const bedHalf = Math.round(cavityW * 0.45);
    for (let dx = -bedHalf; dx <= bedHalf; dx++) {
      const x = Math.round(center + dx);
      const edgeFade = 1 - Math.abs(dx) / Math.max(1, bedHalf);
      const coalH = edgeFade > 0.22 ? (hash2(x, 3) > 0.42 ? 2 : 1) : 1;
      for (let dy = 0; dy < coalH; dy++) {
        setPixel(x, baseY - dy, dy === 0 ? 1 : hash2(x * 3, dy) > 0.35 ? 1 : 6, 0.9);
      }
    }

    // 2. Render each stacked log & log part bottom-to-top
    const sorted = [...this.stackedLogs].sort((a, b) => a.yFromBase - b.yFromBase);

    for (let i = 0; i < sorted.length; i++) {
      const log = sorted[i];
      const seg = this.getLogSegment(log);
      const effThick = log.thickness * (0.68 + 0.32 * clamp(log.resource, 0, 1));
      const steps = Math.max(Math.abs(seg.x1 - seg.x0), Math.abs(seg.y1 - seg.y0)) * 2;

      for (let s = 0; s <= steps; s++) {
        const f = s / Math.max(1, steps);
        const px = lerp(seg.x0, seg.x1, f);
        const py = lerp(seg.y0, seg.y1, f);

        const isNearCutEnd = (log.endSide === -1 && f < 0.17) || (log.endSide === 1 && f > 0.83);
        const isFarTip = (log.endSide === -1 && f > 0.92) || (log.endSide === 1 && f < 0.08);

        let localHalfH = effThick;
        if (log.kind === 'split_wedge') {
          localHalfH = effThick * (0.76 + 0.34 * (log.endSide === -1 ? 1 - f : f));
        } else if (log.kind === 'charred_knot') {
          localHalfH = effThick * (0.84 + 0.26 * Math.sin(f * Math.PI * 2.5 + log.seed));
        } else if (log.kind === 'log_chunk') {
          localHalfH = effThick * (0.8 + 0.28 * Math.sin(f * Math.PI));
        } else if (isFarTip) {
          localHalfH *= 0.72;
        }

        const rTop = Math.round(-localHalfH);
        const rBot = Math.round(localHalfH);

        for (let ty = rTop; ty <= rBot; ty++) {
          const vNorm = rBot === rTop ? 0 : (ty - rTop) / (rBot - rTop);
          const ix = Math.round(px);
          const iy = Math.round(py + ty);
          const grain = hash2(ix * 3 + log.seed, iy * 5 + log.id);

          let mat = 3;

          if (isNearCutEnd && ty > rTop && ty < rBot) {
            mat = 5;
          } else if (vNorm >= 0.84) {
            mat = grain > 0.35 ? 1 : 6;
          } else if (log.kind === 'split_wedge') {
            if (ty === rTop) {
              mat = log.charAge > 0.65 ? 2 : 4;
            } else if (vNorm < 0.56) {
              mat = 4;
            } else if (vNorm < 0.76) {
              mat = grain > 0.72 ? 6 : 2;
            } else {
              mat = 6;
            }
          } else if (log.kind === 'split_plank') {
            if (ty === rTop) {
              mat = 2;
            } else if (vNorm < 0.68) {
              mat = grain > 0.82 ? 3 : 4;
            } else {
              mat = 6;
            }
          } else if (log.kind === 'birch_split') {
            if (ty === rTop) {
              mat = grain > 0.68 ? 2 : 7;
            } else if (vNorm < 0.55) {
              const isLenticel = grain > 0.78 && (ix + log.seed) % 3 !== 0;
              mat = isLenticel ? 2 : 7;
            } else if (vNorm < 0.78) {
              mat = 4;
            } else {
              mat = 6;
            }
          } else if (log.kind === 'charred_knot') {
            const isCrack = hash2(ix + log.seed, Math.floor(iy / 2)) > 0.75;
            if (ty === rTop) {
              mat = 2;
            } else if (isCrack && vNorm > 0.25) {
              mat = 6;
            } else {
              mat = vNorm < 0.52 ? 2 : 3;
            }
          } else if (log.kind === 'log_chunk') {
            // Broken glowing split wood piece with exposed heartwood & hot ember fissures
            if (ty === rTop) {
              mat = 2;
            } else if (vNorm < 0.48) {
              mat = log.charAge > 0.72 ? 2 : 4;
            } else {
              mat = grain > 0.45 ? 6 : 3;
            }
          } else {
            // round_oak
            if (ty === rTop) {
              mat = 2;
            } else if (vNorm < 0.45) {
              mat = grain > 0.55 ? 2 : 3;
            } else if (vNorm < 0.78) {
              mat = grain > 0.82 ? 6 : 3;
            } else {
              mat = 6;
            }
          }

          setPixel(ix, iy, mat, log.charAge);
        }
      }
    }
  }

  public update(realDt: number): FireStats {
    const safeDt = Math.min(realDt, 0.08);

    // Track unattended time & automatically add a fresh log when unattended and burning low
    this.unattendedSec += safeDt;
    if (this.autoLogCooldownSec > 0) {
      this.autoLogCooldownSec = Math.max(0, this.autoLogCooldownSec - safeDt);
    }

    // Active fire-care progression: steadily reward keeping a tended, healthy fire burning
    if (this.unattendedSec < 22 && this.fuel >= 0.44) {
      this.careScore += safeDt * 0.48;
    }

    const shouldAutoReplenish =
      this.autoLogCooldownSec <= 0 &&
      this.fallingLogs.length === 0 &&
      ((this.unattendedSec >= 18 && (this.fuel < 0.48 || this.stackedLogs.length <= 3)) ||
        (this.unattendedSec >= 38 && this.fuel < 0.64 && this.stackedLogs.length < 6));

    if (shouldAutoReplenish) {
      this.addWood(true);
      this.autoLogCooldownSec = 14;
      this.unattendedSec = 10;
      this.onAutoLogDrop?.();
    }

    // Update wood hitbox physics, settling, and per-log resource burn rates
    const logsDirty = this.updateLogsPhysics(safeDt);

    // Couple fireplace fuel smoothly to actual remaining wood resources
    const targetFuel = this.computeFuelFromWoodResources();
    this.fuel = lerp(this.fuel, targetFuel, clamp(safeDt * 1.4, 0, 1));

    // Decay temporary flare boost from log drop / stoke
    this.flareBoost = Math.max(0, this.flareBoost - safeDt * 0.30);

    // Update falling logs in real-time
    let landedAny = false;
    for (let i = this.fallingLogs.length - 1; i >= 0; i--) {
      const fl = this.fallingLogs[i];
      fl.vy += 98 * safeDt;
      fl.y += fl.vy * safeDt;
      if (fl.y >= fl.targetY) {
        fl.y = fl.targetY;
        this.embers.emitBurst(fl.x, fl.targetY - 1, 20, this.getEmberBounds());

        if (this.stackedLogs.length >= 10) {
          // Retire the most depleted non-grabbed log to keep the hearth stack clean
          let lowestIdx = 0;
          let lowestRes = Infinity;
          for (let j = 0; j < this.stackedLogs.length; j++) {
            const candidate = this.stackedLogs[j];
            if (candidate.id === this.grabbedLogId) continue;
            if (candidate.resource < lowestRes) {
              lowestRes = candidate.resource;
              lowestIdx = j;
            }
          }
          this.stackedLogs.splice(lowestIdx, 1);
        }

        // Slight landing jostle on existing logs below
        fl.spec.vy = -2.0;
        fl.spec.vSlope = (Math.random() - 0.5) * 3.5;
        this.stackedLogs.push(fl.spec);
        landedAny = true;

        // Localized flame surge on landing
        const gx = Math.round(fl.x);
        const gy = Math.round(fl.targetY);
        for (let dy = -4; dy <= 2; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            const x = gx + dx;
            const y = gy + dy;
            if (x > this.sideWidth && x < this.gridW - 1 - this.sideWidth && y >= 4 && y < this.hearthY) {
              this.heat[y * this.gridW + x] = Math.min(1.22, this.heat[y * this.gridW + x] + 0.58);
            }
          }
        }
        this.fallingLogs.splice(i, 1);
      }
    }

    // Update fluttering & burning paper kindling (newspapers, sales flyers, overdue bills)
    const emberBounds = this.getEmberBounds();
    for (let i = this.burningPapers.length - 1; i >= 0; i--) {
      const p = this.burningPapers[i];
      if (!p.landed) {
        p.vy = Math.min(22, p.vy + 16 * safeDt);
        const flutterX = Math.sin(this.simTime * 5.2 + p.phase) * 7.5;
        p.x = clamp(p.x + (p.vx + flutterX) * safeDt, emberBounds.cavityLeft + 3, emberBounds.cavityRight - 3);
        p.y += p.vy * safeDt;
        if (p.y >= p.targetY) {
          p.y = p.targetY;
          p.landed = true;
          this.flareBoost = clamp(this.flareBoost + 0.28, 0, 0.85);
          // Glossy sales flyers flash colorful ink sparks when igniting!
          if (p.kind === 'flyer') {
            const inkColor: [number, number, number] = Math.random() < 0.5 ? [72, 244, 182] : [92, 198, 255];
            this.embers.emitBurst(p.x, p.y - 1, 14, emberBounds, inkColor);
          } else {
            this.embers.emitBurst(p.x, p.y - 1, 10, emberBounds);
          }
        }
      } else {
        const burnSpeed = p.kind === 'bills' ? 0.34 : p.kind === 'flyer' ? 0.28 : 0.24;
        p.burnProgress += safeDt * burnSpeed * (0.55 + this.speed * 0.45);
        // Inject intense brief flame surge around burning paper
        const gx = Math.round(p.x);
        const gy = Math.round(p.y);
        for (let dy = -2; dy <= 1; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const hx = gx + dx;
            const hy = gy + dy;
            if (hx > this.sideWidth && hx < this.gridW - 1 - this.sideWidth && hy >= 2 && hy < this.hearthY) {
              this.heat[hy * this.gridW + hx] = Math.min(1.24, this.heat[hy * this.gridW + hx] + safeDt * 1.9);
            }
          }
        }
        // Emit curling dark burnt paper ash flakes
        if (Math.random() < safeDt * 7.5) {
          this.embers.emitPaperAsh(p.x, p.y - 1, 2, emberBounds);
        }
        if (p.kind === 'flyer' && Math.random() < safeDt * 4.2) {
          const inkFlash: [number, number, number] = Math.random() < 0.5 ? [64, 245, 165] : [255, 92, 210];
          this.embers.emitBurst(p.x, p.y - 1, 2, emberBounds, inkFlash);
        }
        if (p.burnProgress >= 1.0) {
          this.embers.emitPaperAsh(p.x, p.y - 1, 8, emberBounds);
          this.burningPapers.splice(i, 1);
        }
      }
    }

    if (logsDirty || landedAny) {
      this.rebuildLogMask();
    }

    // Fixed-timestep fire physics scaled smoothly by user's fire speed
    const fixedStep = 1 / 30;
    this.accumulator += safeDt * this.speed;
    let steps = 0;
    while (this.accumulator >= fixedStep && steps < 6) {
      this.stepPhysics(fixedStep);
      this.accumulator -= fixedStep;
      steps++;
    }

    // Update rising glowing embers, sparks, magic sparkles & burnt paper ash
    this.embers.update(
      safeDt * this.speed,
      this.fuel,
      this.flareBoost,
      this.heat,
      emberBounds,
      this.sparklesEnabled
    );

    // Update pixelated iron fire poker / roasting stick animation, tip heating & roasting FX
    const tipNorm = this.poker.getNormalizedTip();
    const pxGrid = clamp(Math.round(tipNorm.x * this.gridW), 0, this.gridW - 1);
    const pyGrid = clamp(Math.round(tipNorm.y * this.gridH), 0, this.gridH - 1);
    const tipLocalHeat = this.heat[pyGrid * this.gridW + pxGrid] || 0;
    const { roastDelta, isHot } = this.poker.update(safeDt, tipLocalHeat);

    const activeTool = this.poker.getTool();
    if (activeTool !== 'poker' && isHot && roastDelta > 0) {
      this.careScore += roastDelta * 4.2;
      const pan = clamp((tipNorm.x - 0.5) * 1.4, -0.8, 0.8);

      if (activeTool === 'voodoo') {
        if (Math.random() < safeDt * 8.5) {
          this.embers.emitMagicSparkles(pxGrid, pyGrid, 2, emberBounds, [224, 96, 255]);
        }
        if (Math.random() < safeDt * 2.2) {
          this.onStickFx?.('voodoo', pan);
        }
      } else if (activeTool === 'one_ring') {
        if (Math.random() < safeDt * 9.0) {
          this.embers.emitMagicSparkles(pxGrid, pyGrid, 2, emberBounds, [255, 198, 56]);
        }
        if (Math.random() < safeDt * 2.0) {
          this.onStickFx?.('one_ring', pan);
        }
      } else {
        // Marshmallow, wiener, s'mores, rat sizzle over the flames!
        if (Math.random() < safeDt * 4.5) {
          this.onStickFx?.('sizzle', pan);
        }
        if (this.poker.getRoastLevel() > 0.96 && Math.random() < safeDt * 6.5) {
          this.embers.emitBurst(pxGrid, pyGrid, 1, emberBounds);
        }
      }
    }

    this.computeLightMap();
    return this.getStats();
  }

  private stepPhysics(dt: number): void {
    this.simTime += dt;
    const w = this.gridW;
    const cavityLeft = this.sideWidth + 1;
    const cavityRight = w - this.sideWidth - 2;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const center = (cavityLeft + cavityRight) * 0.5;

    const effectiveFuel = clamp(this.fuel + this.flareBoost * 0.55, 0.2, 1.2);

    // 1. Inject dynamic high-contrast thermal plumes along coals & stacked logs
    for (let x = cavityLeft; x <= cavityRight; x++) {
      const nx = (x - center) / (cavityW * 0.5);
      const edgeFalloff = clamp(1 - Math.pow(Math.abs(nx), 2.4), 0.14, 1.0);

      let plumeEnergy = 0;
      for (let p = 0; p < this.plumes.length; p++) {
        const pl = this.plumes[p];
        const wander = pl.baseOffset + Math.sin(this.simTime * pl.freq + pl.phase) * 0.13;
        const dist = nx - wander;
        const width = 0.17 + 0.05 * Math.sin(this.simTime * 1.8 + pl.phase);
        const pulse = 0.65 + 0.45 * smoothNoise2D(this.simTime * 3.3 + pl.phase * 3, p * 4.7);
        plumeEnergy += Math.exp(-(dist * dist) / (width * width)) * pl.weight * pulse;
      }

      const noiseJitter = fbm2D(x * 0.26, this.simTime * 3.8);
      const baseHeat = clamp(
        (0.42 + effectiveFuel * 0.62) * edgeFalloff * (0.48 + plumeEnergy * 0.56) * (0.76 + noiseJitter * 0.44),
        0,
        1.25
      );

      const yBase = this.hearthY - 1;
      const idxBase = yBase * w + x;
      this.heat[idxBase] = Math.max(this.heat[idxBase], baseHeat);

      for (let y = Math.max(6, this.hearthY - 18); y < this.hearthY; y++) {
        const idx = y * w + x;
        const mask = this.logMask[idx];
        if (mask === 1 || mask === 6) {
          const emberPulse = 0.72 + 0.36 * smoothNoise2D(x * 0.36 + this.simTime * 1.6, y * 0.36);
          this.heat[idx] = Math.max(this.heat[idx], clamp((0.68 + effectiveFuel * 0.48) * emberPulse, 0, 1.2));
        } else if (mask !== 0) {
          if (y > 2 && this.logMask[(y - 1) * w + x] === 0) {
            const topHeat = baseHeat * (mask === 2 ? 0.94 : 1.02);
            this.heat[(y - 1) * w + x] = Math.max(this.heat[(y - 1) * w + x], topHeat);
          }
        }
      }
    }

    // 2. Advect heat upward with crisp horizontal definition & strong turbulent contrast
    this.heatNext.fill(0);
    let heatSum = 0;
    let heatCount = 0;

    const baseCooling = lerp(0.072, 0.025, clamp((effectiveFuel - 0.2) / 0.85, 0, 1));

    for (let y = 0; y < this.hearthY; y++) {
      const heightFrac = 1 - y / Math.max(1, this.hearthY);
      const chimneyPull = heightFrac * 0.14;

      for (let x = cavityLeft; x <= cavityRight; x++) {
        const nx = (x - center) / (cavityW * 0.5);

        const nSwirl = fbm2D(x * 0.15 + 3.1, y * 0.14 + this.simTime * 2.6) - 0.5;
        const nGust = Math.sin(this.simTime * 1.85 + y * 0.21) * 0.19;
        const swayX = nSwirl * 1.5 + nGust - nx * chimneyPull;

        const rise = 0.92 + fbm2D(x * 0.21, y * 0.18 + this.simTime * 3.2) * 0.52;

        const srcX = clamp(x - swayX, cavityLeft, cavityRight);
        const srcY = clamp(y + rise, 0, this.hearthY - 1);

        const x0 = Math.floor(srcX);
        const y0 = Math.floor(srcY);
        const x1 = Math.min(cavityRight, x0 + 1);
        const y1 = Math.min(this.hearthY - 1, y0 + 1);
        const fx = srcX - x0;
        const fy = srcY - y0;

        const h00 = this.heat[y0 * w + x0];
        const h10 = this.heat[y0 * w + x1];
        const h01 = this.heat[y1 * w + x0];
        const h11 = this.heat[y1 * w + x1];

        let advected =
          h00 * (1 - fx) * (1 - fy) +
          h10 * fx * (1 - fy) +
          h01 * (1 - fx) * fy +
          h11 * fx * fy;

        const leftH = x > cavityLeft ? this.heat[y0 * w + (x - 1)] : 0;
        const rightH = x < cavityRight ? this.heat[y0 * w + (x + 1)] : 0;
        advected = advected * 0.94 + (leftH + rightH) * 0.03;

        const wallMargin = Math.min(x - cavityLeft, cavityRight - x);
        const wallCool = wallMargin < 2 ? (2 - wallMargin) * 0.042 : 0;

        const patchCool = smoothNoise2D(x * 0.29 + 9.4, y * 0.27 + this.simTime * 4.4);
        const cooling =
          baseCooling *
            (0.45 + patchCool * 1.35) *
            (0.72 + heightFrac * 0.98) +
          wallCool;

        const nextVal =
          y === this.hearthY - 1
            ? Math.max(advected, this.heat[y * w + x] * 0.92)
            : Math.max(0, advected - cooling);
        this.heatNext[y * w + x] = nextVal;

        if (y > 4 && y < this.hearthY - 4) {
          heatSum += Math.min(1, nextVal);
          heatCount++;
        }
      }
    }

    const tmp = this.heat;
    this.heat = this.heatNext;
    this.heatNext = tmp;

    const avgHeat = heatCount > 0 ? clamp((heatSum / heatCount) * 2.4, 0.15, 1.0) : this.fuel;
    this.liveHeat = lerp(this.liveHeat, avgHeat, 0.12);
  }

  private computeLightMap(): void {
    const w = this.gridW;
    const h = this.gridH;
    const radX = 7;
    const radY = 6;

    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let cnt = 0;
        const xMin = Math.max(0, x - radX);
        const xMax = Math.min(w - 1, x + radX);
        for (let sx = xMin; sx <= xMax; sx++) {
          sum += Math.min(1.0, this.heat[rowOff + sx]);
          cnt++;
        }
        this.lightTemp[rowOff + x] = sum / cnt;
      }
    }

    for (let y = 0; y < h; y++) {
      const yMin = Math.max(0, y - radY);
      const yMax = Math.min(h - 1, y + radY);
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let cnt = 0;
        for (let sy = yMin; sy <= yMax; sy++) {
          sum += this.lightTemp[sy * w + x];
          cnt++;
        }
        this.lightMap[y * w + x] = clamp((sum / cnt) * 1.85, 0, 1);
      }
    }
  }

  /**
   * Renders the crisp pixel-art hearth, varied whole & split logs, high-contrast flames,
   * rising glowing embers, pixelated black iron fire poker, and subtle corner framing.
   */
  public render(ctx: CanvasRenderingContext2D, displayW: number, displayH: number): void {
    const w = this.gridW;
    const h = this.gridH;
    const pData = this.pixelImageData.data;
    const bData = this.bloomImageData.data;
    bData.fill(0);

    const cavityLeft = this.sideWidth + 1;
    const cavityRight = w - this.sideWidth - 2;
    const globalFlicker = 0.94 + 0.08 * Math.sin(this.simTime * 7.3) + 0.04 * Math.sin(this.simTime * 13.9);
    const themeLight = getThemeLightRGB(this.magicTheme, this.simTime);
    const lightR = themeLight[0] / 232;
    const lightG = themeLight[1] / 118;
    const lightB = themeLight[2] / 42;
    const isClassic = this.magicTheme === 'classic';

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const pIdx = idx * 4;
        const light = clamp(this.lightMap[idx] * globalFlicker, 0, 1);

        let r = 11;
        let g = 7;
        let b = 9;

        if (y >= this.hearthY) {
          const isTopLip = y === this.hearthY;
          const underGlow = y === this.hearthY ? light * 0.68 : light * 0.22;
          const seam = x % 9 === 0 ? 0.68 : 1.0;
          r = (isTopLip ? 32 : 18) * seam + underGlow * (isClassic ? 165 : themeLight[0] * 0.72);
          g = (isTopLip ? 15 : 9) * seam + underGlow * (isClassic ? 58 : themeLight[1] * 0.62);
          b = (isTopLip ? 14 : 10) * seam + underGlow * (isClassic ? 14 : themeLight[2] * 0.58);
        } else if (x < this.sideWidth || x >= w - this.sideWidth) {
          const isLeft = x < this.sideWidth;
          const d = isLeft ? x : w - 1 - x;
          const depthFrac = d / Math.max(1, this.sideWidth - 1);

          const slantedY = y + Math.floor(d * 0.58);
          const courseH = 6;
          const courseRow = Math.floor(slantedY / courseH);
          const inRow = ((slantedY % courseH) + courseH) % courseH;

          const brickStep = 4;
          const stagger = (courseRow % 2) * 2;
          const inBrick = (d + stagger) % brickStep;

          const isHorizMortar = inRow === 0;
          const isVertMortar = inBrick === 0 && inRow >= 1;
          const isInnerRecess =
            !isHorizMortar &&
            !isVertMortar &&
            inRow >= 2 &&
            inRow <= 4 &&
            (inBrick === 2 || (inRow === 3 && inBrick >= 1 && inBrick <= 3));

          const fireProximity = this.lightMap[y * w + (isLeft ? cavityLeft + 1 : cavityRight - 1)];
          const sideIllum = clamp(
            (0.22 + depthFrac * 0.58) * (0.4 + fireProximity * 1.15) * globalFlicker,
            0.08,
            1.15
          );
          const brickVar = 0.88 + hash2(courseRow * 3 + Math.floor((d + stagger) / brickStep), isLeft ? 1 : 2) * 0.24;

          if (isHorizMortar || isVertMortar) {
            r = 18 + sideIllum * (isClassic ? 34 : themeLight[0] * 0.16);
            g = 11 + sideIllum * (isClassic ? 15 : themeLight[1] * 0.14);
            b = 14 + sideIllum * (isClassic ? 13 : themeLight[2] * 0.16);
          } else if (isInnerRecess) {
            r = (44 + sideIllum * (isClassic ? 92 : themeLight[0] * 0.42)) * brickVar;
            g = (24 + sideIllum * (isClassic ? 41 : themeLight[1] * 0.38)) * brickVar;
            b = (25 + sideIllum * (isClassic ? 20 : themeLight[2] * 0.36)) * brickVar;
          } else {
            const rimBoost = d === this.sideWidth - 1 ? 1.2 : inRow === 1 ? 1.12 : 1.0;
            r = (62 + sideIllum * (isClassic ? 145 : themeLight[0] * 0.64)) * brickVar * rimBoost;
            g = (33 + sideIllum * (isClassic ? 72 : themeLight[1] * 0.60)) * brickVar * rimBoost;
            b = (29 + sideIllum * (isClassic ? 28 : themeLight[2] * 0.56)) * brickVar * rimBoost;
          }

          const outerShade = 0.66 + depthFrac * 0.36;
          r *= outerShade;
          g *= outerShade;
          b *= outerShade;
        } else if (x === this.sideWidth || x === w - 1 - this.sideWidth) {
          const adjHeat = this.heat[y * w + (x === this.sideWidth ? cavityLeft : cavityRight)];
          const rim = clamp(light * 0.52 + adjHeat * 0.62, 0, 1);
          r = 13 + rim * (isClassic ? 88 : themeLight[0] * 0.38);
          g = 8 + rim * (isClassic ? 30 : themeLight[1] * 0.34);
          b = 11 + rim * (isClassic ? 8 : themeLight[2] * 0.34);
        } else {
          const brickH = 4;
          const brickW = 7;
          const row = Math.floor(y / brickH);
          const inRow = y % brickH;
          const colX = x + (row % 2) * 3;
          const col = Math.floor(colX / brickW);
          const inCol = colX % brickW;

          const isMortar = inRow === 0 || inCol === 0;
          const brickSeed = hash2(col, row);
          const sootTop = clamp(y / 12, 0.32, 1.0);

          if (isMortar) {
            r = 8 + light * (isClassic ? 32 : themeLight[0] * 0.14) * sootTop;
            g = 5 + light * (isClassic ? 11 : themeLight[1] * 0.12) * sootTop;
            b = 7 + light * (isClassic ? 6 : themeLight[2] * 0.12) * sootTop;
          } else {
            const clay = 0.78 + brickSeed * 0.38;
            const topBevel = inRow === 1 ? 1.15 : 1.0;
            r = (16 + light * (isClassic ? 94 : themeLight[0] * 0.42) * sootTop) * clay * topBevel;
            g = (10 + light * (isClassic ? 33 : themeLight[1] * 0.36) * sootTop) * clay * topBevel;
            b = (12 + light * (isClassic ? 13 : themeLight[2] * 0.34) * sootTop) * clay * topBevel;
          }

          const cellHeat = this.heat[idx];
          const logMat = this.logMask[idx];
          const xNorm = x / Math.max(1, w - 1);

          if (logMat === 0) {
            if (cellHeat > 0.16) {
              const [fr, fg, fb, fa] = sampleFireColor(cellHeat, this.magicTheme, this.simTime, xNorm);
              r = lerp(r, fr, fa);
              g = lerp(g, fg, fa);
              b = lerp(b, fb, fa);

              if (cellHeat > 0.56) {
                const bloomStr = clamp((cellHeat - 0.54) * 1.4, 0, 1);
                bData[pIdx] = clamp(fr * bloomStr, 0, 255);
                bData[pIdx + 1] = clamp(fg * bloomStr * 0.9, 0, 255);
                bData[pIdx + 2] = clamp(fb * bloomStr * (isClassic ? 0.45 : 0.85), 0, 255);
                bData[pIdx + 3] = 255;
              }
            }
          } else {
            const charAge = this.logCharMap[idx];
            const emberNoise = smoothNoise2D(x * 0.44 + this.simTime * 1.6, y * 0.44 - this.simTime * 0.7);
            const coalIntensity = clamp(0.42 + this.fuel * 0.58 + emberNoise * 0.28, 0, 1.12);
            const tex = 0.86 + hash2(x * 7, y * 11) * 0.28;

            if (logMat === 1) {
              const emberHeat = clamp(0.56 + coalIntensity * 0.42 + (cellHeat - 0.5) * 0.18, 0.40, 0.98);
              const [er, eg, eb] = sampleFireColor(emberHeat, this.magicTheme, this.simTime, xNorm);
              r = er;
              g = eg;
              b = eb;
              bData[pIdx] = clamp(er * 0.72, 0, 255);
              bData[pIdx + 1] = clamp(eg * 0.62, 0, 255);
              bData[pIdx + 2] = clamp(eb * (isClassic ? 0.25 : 0.68), 0, 255);
              bData[pIdx + 3] = 255;
            } else if (logMat === 2) {
              const warmRim = clamp(light * 0.45 + coalIntensity * 0.25, 0, 0.7);
              r = (42 + warmRim * 64 * (isClassic ? 1 : lightR)) * tex;
              g = (15 + warmRim * 22 * (isClassic ? 1 : lightG)) * tex;
              b = (12 + warmRim * 8 * (isClassic ? 1 : lightB)) * tex;
            } else if (logMat === 3) {
              const charFade = 1 - charAge * 0.48;
              r = (114 * charFade + light * (isClassic ? 72 : themeLight[0] * 0.34)) * tex;
              g = (44 * charFade + light * (isClassic ? 28 : themeLight[1] * 0.28)) * tex;
              b = (20 * charFade + light * (isClassic ? 8 : themeLight[2] * 0.26)) * tex;
            } else if (logMat === 4) {
              const fresh = 1 - charAge * 0.56;
              const fireTint = clamp(light * 0.55 + 0.35, 0.35, 1.05);
              r = lerp(96, 212, fresh) * fireTint * tex;
              g = lerp(38, 134, fresh) * fireTint * tex;
              b = lerp(18, 66, fresh) * fireTint * tex;
            } else if (logMat === 5) {
              const ring = ((x + y) & 1) === 0 ? 1.08 : 0.88;
              const fresh = 1 - charAge * 0.45;
              const fireTint = clamp(light * 0.55 + 0.38, 0.38, 1.05);
              r = lerp(108, 224, fresh) * fireTint * ring;
              g = lerp(46, 146, fresh) * fireTint * ring;
              b = lerp(20, 74, fresh) * fireTint * ring;
            } else if (logMat === 6) {
              const crackHeat = clamp(0.38 + coalIntensity * 0.48 + emberNoise * 0.16, 0.32, 0.92);
              const [cr, cg, cb] = sampleFireColor(crackHeat, this.magicTheme, this.simTime, xNorm);
              r = cr;
              g = cg;
              b = cb;
            } else if (logMat === 7) {
              const fresh = 1 - charAge * 0.58;
              const fireTint = clamp(light * 0.5 + 0.42, 0.4, 1.06);
              r = lerp(88, 226, fresh) * fireTint * tex;
              g = lerp(42, 184, fresh) * fireTint * tex;
              b = lerp(28, 146, fresh) * fireTint * tex;
            }

            if (logMat !== 1 && cellHeat > 0.90) {
              const [fr, fg, fb] = sampleFireColor(cellHeat, this.magicTheme, this.simTime, xNorm);
              const lick = clamp((cellHeat - 0.90) * 3.8, 0, 0.52);
              r = lerp(r, fr, lick);
              g = lerp(g, fg, lick);
              b = lerp(b, fb, lick);
            }
          }
        }

        pData[pIdx] = clamp(Math.round(r), 0, 255);
        pData[pIdx + 1] = clamp(Math.round(g), 0, 255);
        pData[pIdx + 2] = clamp(Math.round(b), 0, 255);
        pData[pIdx + 3] = 255;
      }
    }

    // Draw falling logs with their true archetype colors
    for (let i = 0; i < this.fallingLogs.length; i++) {
      const fl = this.fallingLogs[i];
      const halfW = Math.floor(fl.widthPx * 0.5);
      const kind = fl.spec.kind;
      const slopeNorm = fl.spec.slope / Math.max(1, fl.widthPx);

      for (let dx = -halfW; dx <= halfW; dx++) {
        const px = Math.round(fl.x + dx);
        const py = Math.round(fl.y + dx * slopeNorm);
        const isCutEnd = (fl.spec.endSide === -1 && dx <= -halfW + 1) || (fl.spec.endSide === 1 && dx >= halfW - 1);

        for (let ty = -1; ty <= 1; ty++) {
          const iy = py + ty;
          if (px <= this.sideWidth || px >= w - 1 - this.sideWidth || iy < 0 || iy >= this.hearthY) continue;
          const pIdx = (iy * w + px) * 4;
          const shade = 0.88 + hash2(px, ty + fl.spec.seed) * 0.24;

          let lr = 128;
          let lg = 56;
          let lb = 28;
          if (isCutEnd && ty === 0) {
            lr = 216; lg = 144; lb = 74;
          } else if (kind === 'birch_split') {
            if (ty === 1) { lr = 198; lg = 128; lb = 66; }
            else { lr = 218; lg = 186; lb = 152; }
          } else if (kind === 'split_wedge' || kind === 'split_plank') {
            if (ty === -1 || ty === 0) { lr = 208; lg = 132; lb = 66; }
            else { lr = 78; lg = 32; lb = 18; }
          } else if (kind === 'charred_knot') {
            lr = ty === 1 ? 156 : 64; lg = ty === 1 ? 54 : 24; lb = 18;
          } else {
            lr = ty === -1 ? 82 : ty === 0 ? 124 : 158;
            lg = ty === -1 ? 34 : ty === 0 ? 54 : 70;
            lb = 24;
          }

          pData[pIdx] = clamp(Math.round(lr * shade), 0, 255);
          pData[pIdx + 1] = clamp(Math.round(lg * shade), 0, 255);
          pData[pIdx + 2] = clamp(Math.round(lb * shade), 0, 255);
          pData[pIdx + 3] = 255;
        }
      }
    }

    // Draw fluttering & igniting burnable papers (newspapers, glossy sales flyers, overdue bills)
    for (let i = 0; i < this.burningPapers.length; i++) {
      const bp = this.burningPapers[i];
      const hw = Math.floor(bp.widthPx * 0.5);
      const hh = Math.floor(bp.heightPx * 0.5);
      const shrink = clamp(1 - bp.burnProgress * 0.7, 0.25, 1.0);
      const curHw = Math.max(1, Math.round(hw * shrink));
      const curHh = Math.max(1, Math.round(hh * shrink));

      for (let dy = -curHh; dy <= curHh; dy++) {
        for (let dx = -curHw; dx <= curHw; dx++) {
          const px = Math.round(bp.x + dx);
          const py = Math.round(bp.y + dy);
          if (px <= this.sideWidth || px >= w - 1 - this.sideWidth || py < 0 || py >= this.hearthY) continue;

          const edgeDist = Math.max(
            Math.abs(dx) / Math.max(1, curHw),
            Math.abs(dy) / Math.max(1, curHh)
          );
          const burnEdge = bp.burnProgress + (1 - edgeDist) * 0.45 - 0.35;
          if (bp.landed && burnEdge > 0.85 && hash2(px + bp.seed, py) > 0.3) continue;

          const pIdx = (py * w + px) * 4;
          let pr = 228;
          let pg = 220;
          let pb = 204;

          if (bp.kind === 'newspaper') {
            // Off-white newsprint with dark pixel headline bar & column lines
            const isHeadline = dy === -curHh && Math.abs(dx) < curHw;
            const isTextLine = dy > -curHh && (dy & 1) === 0 && (dx + bp.seed) % 2 === 0;
            if (isHeadline) {
              pr = 44; pg = 40; pb = 42;
            } else if (isTextLine) {
              pr = 112; pg = 104; pb = 98;
            } else {
              pr = 224; pg = 214; pb = 194;
            }
          } else if (bp.kind === 'flyer') {
            // Bright glossy yellow & red bargain circular
            if (dy <= -curHh + 1) {
              pr = 236; pg = 48; pb = 44;
            } else if (dx === 0 && dy === 0) {
              pr = 36; pg = 128; pb = 236;
            } else {
              pr = 252; pg = 220; pb = 62;
            }
          } else {
            // Overdue bill: pale ledger paper with vivid red PAST DUE stamp bar
            if (dy === 0 && Math.abs(dx) <= 1) {
              pr = 228; pg = 34; pb = 42;
            } else if (dy === -curHh) {
              pr = 180; pg = 216; pb = 186;
            } else {
              pr = 236; pg = 242; pb = 232;
            }
          }

          // Char & incandescent glowing flame edge as paper burns
          if (bp.landed && bp.burnProgress > 0.05) {
            const isRim = Math.abs(dx) === curHw || Math.abs(dy) === curHh;
            if (isRim) {
              if (bp.kind === 'flyer' && (px + py + Math.floor(this.simTime * 12)) % 3 === 0) {
                pr = 74; pg = 246; pb = 178; // colorful glossy ink flare!
              } else {
                pr = 255; pg = 152; pb = 32;
              }
            } else {
              const charMix = clamp(bp.burnProgress * 1.15, 0, 0.88);
              pr = lerp(pr, 38, charMix);
              pg = lerp(pg, 22, charMix);
              pb = lerp(pb, 18, charMix);
            }
          }

          pData[pIdx] = clamp(Math.round(pr), 0, 255);
          pData[pIdx + 1] = clamp(Math.round(pg), 0, 255);
          pData[pIdx + 2] = clamp(Math.round(pb), 0, 255);
          pData[pIdx + 3] = 255;
        }
      }
    }

    this.pixelCtx.putImageData(this.pixelImageData, 0, 0);
    this.bloomCtx.putImageData(this.bloomImageData, 0, 0);

    // Pass 1: Upscale chunky pixel-art hearth with razor-sharp nearest-neighbor edges
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.pixelCanvas, 0, 0, displayW, displayH);
    ctx.restore();

    // Pass 2: Minimal, tight core radiance
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.globalCompositeOperation = 'screen';
    const blurPx = Math.max(4, Math.round(Math.min(displayW, displayH) * 0.01));
    ctx.filter = `blur(${blurPx}px)`;
    ctx.globalAlpha = clamp(0.08 + this.liveHeat * 0.08, 0.07, 0.16);
    ctx.drawImage(this.bloomCanvas, 0, 0, displayW, displayH);
    ctx.restore();

    // Pass 3: Unlockable seasonal & fun pixel hearth decorations
    this.decorRenderer.render(
      ctx,
      displayW,
      displayH,
      {
        gridW: this.gridW,
        gridH: this.gridH,
        sideWidth: this.sideWidth,
        hearthY: this.hearthY,
      },
      this.decorState,
      this.simTime,
      this.liveHeat
    );

    // Pass 4: Rising glowing embers, micro-sparks, magic sparkles & burnt paper ash
    this.embers.render(ctx, displayW, displayH, this.getEmberBounds(), this.magicTheme);

    // Pass 5: Pixelated iron fire poker or roasting-stick item
    const cellSize = Math.min(displayW / this.gridW, displayH / this.gridH);
    this.poker.render(ctx, displayW, displayH, cellSize, this.liveHeat, themeLight);

    // Pass 6: Subtle warm corner vignette
    const cx = displayW * 0.5;
    const cy = displayH * 0.62;
    const outerR = Math.hypot(displayW, displayH) * 0.65;
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.38, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(6, 2, 4, 0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, displayW, displayH);
  }
}
