/**
 * Procedurally generated pixel-art fireplace simulation and renderer.
 * Features a dynamic chunky pixel grid, perspective beveled brick side walls,
 * soot-stained back masonry with real-time dynamic firelight radiance,
 * varied whole logs, split logs, and breakable log parts with oriented hitbox
 * geometry, per-wood resource burn rates, interactive iron fire poker nudging
 * and click-and-hold dragging, automatic unattended wood replenishment,
 * high-contrast advected flame physics, and rising glowing pixel embers.
 */

import { DecorPivotTransform, HearthDecorRenderer } from './decorRenderer';
import { EmberContextBounds, EmberParticleSystem } from './emberParticles';
import { IronFirePoker } from './ironPoker';
import { FallingDropKind, FallingDropManager } from './fallingDrops';
import { FlameTechniqueId, ProceduralFlameEngine } from './proceduralFlames';
import {
  BagStorage,
  BurnedVisitorsMap,
  CatGiftId,
  ConsumableStock,
  ConsumableToolId,
  createEmptyBagStorage,
  createEmptyConsumableStock,
  DecorItemId,
  DecorOffsets,
  DEFAULT_DECOR_STATE,
  findAutoTriageVictim,
  getStreakTier,
  HearthDecorState,
  isConsumableTool,
  isStockingSeason,
  ITEMS_PER_BAG,
  MagicFireTheme,
  MAX_EXTRA_BAGS,
  PaperKind,
  PinnedVisitorsMap,
  SMILE_FOOD_IDS,
  SmileFoodId,
  SMILES_FOR_GILDED_TOOLS,
  SMILES_FOR_GRAND_MANTEL,
  SMILES_TO_UNLOCK_EXTRA_BAGS,
  StickToolKind,
  StorableItemId,
  VisitorId,
  WOOD_PROFILES,
  WoodChoice,
} from './progression';
import { ChimneyVisitorManager, VisitorAudioEvent } from './chimneyVisitors';
import { CatAudioEvent, HearthCat } from './hearthCat';

export interface FireStats {
  fuel: number;        // 0.0 (off) .. 0.20 (smoldering embers) .. 1.0 (roaring blaze)
  logCount: number;    // visual logs & log parts stacked
  liveHeat: number;    // smoothed average heat output (0..1) for audio coupling
  crackleMult: number; // active wood-type crackle density multiplier for audio
  careScore: number;   // cumulative fire-care progression points
  roastLevel: number;  // 0..1.25 current stick roast / heat level
  fireLit: boolean;    // whether the fireplace fire is currently lit
  oneRingPower: number;// 0..1 active One Ring dark/heat-draw power
}

export type StickFxKind = 'sizzle' | 'voodoo' | 'one_ring' | 'burn';

export interface DropEventPayload {
  type: 'landed' | 'stashed' | 'burned' | 'hung_bag' | 'stashed_coal_bundle';
  kind: FallingDropKind;
  triagedOut?: StorableItemId;
  pan: number;
}

export interface PokerActionResult {
  insideFirebox: boolean;
  hitWood: boolean;
  crackedWood: boolean;
  grabbedLog: boolean;
  grabbedDecor: boolean;
  grabbedVisitor: boolean;
  grabbedDrop?: boolean;
  grabbedCat?: boolean;
  wrongStickVisitor?: boolean;
}

type LogKind =
  | 'round_oak'
  | 'split_wedge'
  | 'split_plank'
  | 'birch_split'
  | 'charred_knot'
  | 'coal'
  | 'golden_coal'
  | 'log_chunk';

export type BurnStage =
  | 'log'
  | 'charred_log'
  | 'thirds_on_fire'
  | 'separate_thirds'
  | 'embers_third'
  | 'ash_third';

interface StackedLog {
  id: number;
  kind: LogKind;
  isPart: boolean;
  burnStage: BurnStage;
  cx: number;         // normalized offset within firebox cavity (-0.42..0.42)
  yFromBase: number;  // pixel height above hearth floor (0.8..20)
  vx: number;         // normalized cavity units / sec
  vy: number;         // grid pixels / sec (positive = upward)
  length: number;     // normalized fraction of cavity width (0.09..0.44)
  thickness: number;  // half-height in virtual pixels (0.9..2.5)
  slope: number;      // vertical delta from left to right (-5.5..5.5)
  vSlope: number;     // rotational tilt velocity
  endSide: -1 | 1;    // which end shows cut cross-section / split face
  seed: number;
  charAge: number;    // 0 = freshly dropped wood, 1 = deeply charred glowing log
  resource: number;   // remaining burnable wood mass (1.0 full -> 0 consumed -> null)
  burnRate: number;       // archetype-specific resource burn multiplier
  heatMult: number;       // archetype-specific radiant heat multiplier
  brightnessMult: number; // archetype-specific visible flame/room luminance multiplier
  sparkMult: number;      // archetype-specific spark/ember emission multiplier
  crackleMult: number;    // archetype-specific audio crackle multiplier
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

function getKindProfile(kind: LogKind) {
  if (kind === 'log_chunk') {
    return { burnRate: 1.38, heatMult: 1.06, brightnessMult: 1.0, sparkMult: 1.25, crackleMult: 1.15 };
  }
  if (kind === 'golden_coal') {
    return { burnRate: 0.14, heatMult: 1.72, brightnessMult: 1.15, sparkMult: 1.85, crackleMult: 0.55 };
  }
  const p = WOOD_PROFILES[kind];
  return {
    burnRate: p.burnRate,
    heatMult: p.heatMult,
    brightnessMult: p.brightnessMult,
    sparkMult: p.sparkMult,
    crackleMult: p.crackleMult,
  };
}

// Log pixel material codes stored in logMask:
// 0 = empty
// 1 = glowing incandescent coal / ember bed (also used for embers_third)
// 2 = dark charcoal / rough bark (predominant in charred_log)
// 3 = warm reddish-brown oak/cedar bark
// 4 = pale split heartwood (freshly split flat face)
// 5 = cut end-grain (concentric wood face on round/split log ends)
// 6 = glowing ember crack / hot fissure on burning bark
// 7 = pale birch bark (silvery cream with dark horizontal flecks)
// 8 = flaky grey-white spent wood ash (ash_third stage)
// 9 = active flaming thirds fracture seam / fire-engulfed wood (thirds_on_fire & separate_thirds)
// 10 = glossy jet-black anthracite Xmas coal chunk (heats to blinding crimson-white coals)

// Resource thresholds driving the 7-step wood burning lifecycle:
// 1. log             : !isPart && resource > 0.78
// 2. charred_log     : !isPart && 0.58 < resource <= 0.78
// 3. thirds_on_fire  : !isPart && 0.42 < resource <= 0.58
// 4. separate_thirds : breaks into 3 parts at resource <= 0.42; 0.24 < resource <= 0.42
// 5. embers_third    : isPart  && 0.11 < resource <= 0.24
// 6. ash_third       : isPart  && 0.00 < resource <= 0.11
// 7. null            : isPart  && resource <= 0.00 (deleted with ash puff)
const BURN_THRESHOLDS = {
  CHARRED_LOG: 0.78,
  THIRDS_ON_FIRE: 0.58,
  BREAK_INTO_THIRDS: 0.42,
  EMBERS_THIRD: 0.24,
  ASH_THIRD: 0.11,
} as const;

function computeBurnStage(isPart: boolean, resource: number): BurnStage {
  if (!isPart) {
    if (resource > BURN_THRESHOLDS.CHARRED_LOG) return 'log';
    if (resource > BURN_THRESHOLDS.THIRDS_ON_FIRE) return 'charred_log';
    return 'thirds_on_fire';
  }
  if (resource > BURN_THRESHOLDS.EMBERS_THIRD) return 'separate_thirds';
  if (resource > BURN_THRESHOLDS.ASH_THIRD) return 'embers_third';
  return 'ash_third';
}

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

  private proceduralFlames = new ProceduralFlameEngine();
  private flameTechnique: FlameTechniqueId = 'hybrid';
  private embers = new EmberParticleSystem();
  private poker = new IronFirePoker();
  private decorRenderer = new HearthDecorRenderer();
  private visitors = new ChimneyVisitorManager();

  private viewportW = 1280;
  private viewportH = 720;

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
  private decorOffsets: DecorOffsets = {};
  private decorBurnProgress: Partial<Record<DecorItemId, number>> = {};
  private selectedWood: WoodChoice = 'mixed';
  private careScore = 0;
  private fireLit = true;

  // Interactive click-and-hold poker, Monkey Hand & visitor dragging state (with gravity pivot from grab origin)
  private grabbedLogId: number | null = null;
  private grabLogHitT = 0;       // -1 (left end) .. +1 (right end) where poker hooked the log
  private grabLogAngle = 0;      // current gravity-pivoted angle in radians
  private grabLogAngularVel = 0;
  private grabLogDragVelX = 0;
  private grabLogDragVelY = 0;

  private grabbedDecorId: DecorItemId | null = null;
  private grabDecorAnchorX = 0;
  private grabDecorAnchorY = 0;
  private grabDecorStartDx = 0;
  private grabDecorStartDy = 0;
  private decorPivots: Partial<
    Record<
      DecorItemId,
      {
        localGrabNormX: number; // grab origin offset relative to box center in normalized coords
        localGrabNormY: number;
        pivotNormX: number;
        pivotNormY: number;
        lastPivotNormX: number;
        lastPivotNormY: number;
        velX: number;
        velY: number;
        angle: number;
        angularVel: number;
      }
    >
  > = {};

  private grabOffsetX = 0;
  private grabOffsetY = 0;
  private lastDragGridX = 0;
  private lastDragGridY = 0;
  private pointerGridX = 0;
  private pointerGridY = 0;

  // Unattended auto-log replenishment timer & audio/gameplay callbacks
  private unattendedSec = 0;
  private autoLogCooldownSec = 0;
  private onAutoLogDrop?: () => void;
  private onStickFx?: (kind: StickFxKind, pan: number) => void;
  private onWoodBreak?: (pan: number) => void;
  private onDecorOffsetsChange?: (offsets: DecorOffsets) => void;
  private onDecorBurned?: (id: DecorItemId) => void;
  private onVisitorAudio?: (event: VisitorAudioEvent, pan: number) => void;
  private onVisitorSpawned?: (spawnedAtMs: number) => void;
  private onPinnedVisitorsChange?: (pinned: PinnedVisitorsMap) => void;
  private onVisitorBurned?: (id: VisitorId) => void;
  private onToolBurned?: (tool: ConsumableToolId, pan: number) => void;
  private onDropEvent?: (ev: DropEventPayload) => void;
  private onVoodooGhost?: (pan: number) => void;
  private onPerfectCook?: (food: SmileFoodId, pan: number) => void;
  private onCatAudio?: (event: CatAudioEvent, pan: number) => void;
  private onCatFavorGain?: (delta: number) => void;
  private onCatGiftReceived?: (gift: CatGiftId) => void;
  private onFeedCatStickRat?: () => void;

  // Enormous fat hearth cat: zooms in/out, plays with wand & spring, gives rare gifts at high favor!
  private hearthCat = new HearthCat();

  // Falling item drops (1/2 regular, 1/10 goblin One Ring, Dubbi bags, Santa coal) & seasonal stocking/burlap sack count
  private drops = new FallingDropManager();
  private unlockedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>> = [];
  private depletedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>> = [];
  private toolStock: ConsumableStock = createEmptyConsumableStock();
  private sackStorage: BagStorage = createEmptyBagStorage();
  private sackItemCount = 0;
  private extraBags = 0;
  private maxBagCapacity = ITEMS_PER_BAG * 2;
  private smileCount = 0;
  private roastStreak = 0;
  private doubleDropActive = false;

  private fuel = 0.64;
  private speed = 1.0;
  private simTime = 0;
  private accumulator = 0;
  private flareBoost = 0;
  private liveHeat = 0.64;
  private activeHeatMult = 1.0;
  private activeBrightnessMult = 1.0;
  private coalFraction = 0;
  private activeCrackleMult = 1.0;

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

  public setWoodBreakCallback(cb?: (pan: number) => void): void {
    this.onWoodBreak = cb;
  }

  public setDecorCallbacks(
    onOffsetsChange?: (offsets: DecorOffsets) => void,
    onBurned?: (id: DecorItemId) => void
  ): void {
    this.onDecorOffsetsChange = onOffsetsChange;
    this.onDecorBurned = onBurned;
  }

  public setVisitorCallbacks(
    onAudio?: (event: VisitorAudioEvent, pan: number) => void,
    onSpawned?: (spawnedAtMs: number) => void,
    onPinnedChange?: (pinned: PinnedVisitorsMap) => void,
    onBurned?: (id: VisitorId) => void
  ): void {
    this.onVisitorAudio = onAudio;
    this.onVisitorSpawned = onSpawned;
    this.onPinnedVisitorsChange = onPinnedChange;
    this.onVisitorBurned = onBurned;
  }

  public setVisitorPersistedState(
    lastVisitorSpawnMs: number,
    pinnedVisitors: PinnedVisitorsMap,
    burnedVisitorsByDate: BurnedVisitorsMap
  ): void {
    this.visitors.setPersistedState(lastVisitorSpawnMs, pinnedVisitors, burnedVisitorsByDate);
  }

  public setDropCallbacks(
    onToolBurned?: (tool: ConsumableToolId, pan: number) => void,
    onDropEvent?: (ev: DropEventPayload) => void,
    onVoodooGhost?: (pan: number) => void,
    onPerfectCook?: (food: SmileFoodId, pan: number) => void
  ): void {
    this.onToolBurned = onToolBurned;
    this.onDropEvent = onDropEvent;
    this.onVoodooGhost = onVoodooGhost;
    this.onPerfectCook = onPerfectCook;
  }

  public setConsumableState(
    unlockedRegular: Array<Exclude<ConsumableToolId, 'one_ring'>>,
    depletedRegular: Array<Exclude<ConsumableToolId, 'one_ring'>>,
    sackItemCount: number,
    toolStock: ConsumableStock,
    extraBags = 0,
    maxBagCapacity = ITEMS_PER_BAG * 2,
    smileCount = 0,
    sackStorage?: BagStorage
  ): void {
    this.unlockedRegularConsumables = unlockedRegular;
    this.depletedRegularConsumables = depletedRegular;
    this.sackItemCount = sackItemCount;
    this.toolStock = { ...toolStock };
    if (sackStorage) {
      this.sackStorage = { ...sackStorage };
    }
    this.extraBags = extraBags;
    this.maxBagCapacity = maxBagCapacity;
    this.smileCount = smileCount;
    this.poker.setGilded(smileCount >= SMILES_FOR_GILDED_TOOLS);
  }

  public setCatAudioCallback(cb?: (event: CatAudioEvent, pan: number) => void): void {
    this.onCatAudio = cb;
  }

  public setCatMetaCallbacks(
    onFavorGain?: (delta: number) => void,
    onGiftReceived?: (gift: CatGiftId) => void,
    onFeedCatStickRat?: () => void
  ): void {
    this.onCatFavorGain = onFavorGain;
    this.onCatGiftReceived = onGiftReceived;
    this.onFeedCatStickRat = onFeedCatStickRat;
  }

  public setCatFavor(favor: number): void {
    this.hearthCat.setFavor(favor);
  }

  public setRoastStreak(streak: number): void {
    this.roastStreak = Math.max(0, streak);
  }

  public setDoubleDropActive(active: boolean): void {
    this.doubleDropActive = active;
  }

  public tossCatSpring(): { tossed: boolean; pan: number } {
    const res = this.hearthCat.tossSpring();
    this.onCatAudio?.('boing', res.pan);
    this.drops.addCallout('TOSSED SPRING TOY!', 0.5, 0.72, '#78f0e8');
    return res;
  }

  public triggerGoblinLure(): boolean {
    const ok = this.visitors.triggerGoblinLure();
    if (ok) {
      this.drops.addCallout('GOBLIN LURE SET! ROLF INCOMING!', 0.5, 0.24, '#9aff78');
    }
    return ok;
  }

  public isPointOverCat(normX: number, normY: number): boolean {
    return this.hearthCat.hitTest(normX, normY);
  }

  public isPointOverDrop(normX: number, normY: number): boolean {
    return this.drops.hitTest(normX, normY) !== null;
  }

  public setCareScore(score: number): void {
    this.careScore = Math.max(this.careScore, Math.max(0, score));
  }

  public addCareBonus(delta: number): void {
    if (delta > 0) {
      this.careScore += delta;
    }
  }

  public setMagicTheme(theme: MagicFireTheme): void {
    this.magicTheme = theme;
  }

  public setFlameTechnique(technique: FlameTechniqueId): void {
    this.flameTechnique = technique;
  }

  public getFlameTechnique(): FlameTechniqueId {
    return this.flameTechnique;
  }

  public setSparklesEnabled(enabled: boolean): void {
    this.sparklesEnabled = enabled;
  }

  public setSelectedWood(choice: WoodChoice): void {
    this.selectedWood = choice;
  }

  public setDecorState(decor: HearthDecorState): void {
    this.decorState = { ...decor };
    // Clear burn progress for any disabled decor
    (Object.keys(this.decorBurnProgress) as DecorItemId[]).forEach((id) => {
      if (!decor[id]) {
        delete this.decorBurnProgress[id];
        if (this.grabbedDecorId === id) {
          this.grabbedDecorId = null;
        }
      }
    });
  }

  public setDecorOffsets(offsets: DecorOffsets): void {
    this.decorOffsets = { ...offsets };
  }

  public setFireLit(lit: boolean): void {
    if (this.fireLit === lit) return;
    this.fireLit = lit;
    this.visitors.notifyFireToggled(lit);
    if (lit) {
      this.flareBoost = 0.55;
      if (this.stackedLogs.filter((l) => l.burnStage !== 'ash_third').length === 0) {
        this.addWood(false);
      }
    } else {
      this.flareBoost = 0;
    }
  }

  public isFireLit(): boolean {
    return this.fireLit;
  }

  public setStickTool(tool: StickToolKind): void {
    this.poker.setTool(tool);
    if (tool !== 'poker') {
      this.grabbedLogId = null;
    }
    if (tool !== 'monkey_hand') {
      this.grabbedDecorId = null;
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
    const mk = (
      kind: LogKind,
      isPart: boolean,
      burnStage: BurnStage,
      cx: number,
      yFromBase: number,
      length: number,
      thickness: number,
      slope: number,
      endSide: -1 | 1,
      seed: number,
      charAge: number,
      resource: number
    ): StackedLog => {
      const prof = getKindProfile(kind);
      return {
        id: this.nextLogId++,
        kind,
        isPart,
        burnStage,
        cx,
        yFromBase,
        vx: 0,
        vy: 0,
        length,
        thickness,
        slope,
        vSlope: 0,
        endSide,
        seed,
        charAge,
        resource,
        burnRate: prof.burnRate,
        heatMult: prof.heatMult,
        brightnessMult: prof.brightnessMult,
        sparkMult: prof.sparkMult,
        crackleMult: prof.crackleMult,
      };
    };

    this.stackedLogs = [
      mk('log_chunk', true, 'ash_third', -0.30, 0.9, 0.13, 1.2, 0.4, -1, 7, 1.0, 0.085),
      mk('log_chunk', true, 'embers_third', 0.27, 1.15, 0.14, 1.35, -0.7, 1, 91, 0.96, 0.19),
      mk('charred_knot', false, 'thirds_on_fire', -0.14, 1.75, 0.37, 2.15, 1.4, -1, 11, 0.82, 0.50),
      mk('round_oak', false, 'charred_log', 0.16, 2.0, 0.38, 2.2, -1.6, 1, 27, 0.62, 0.68),
      mk('split_wedge', false, 'log', -0.05, 3.9, 0.35, 1.8, -2.4, -1, 43, 0.16, 0.92),
      mk('birch_split', false, 'log', 0.08, 4.8, 0.33, 1.6, 2.6, 1, 59, 0.08, 0.98),
      mk('split_plank', false, 'log', -0.10, 5.6, 0.31, 1.35, -1.9, 1, 73, 0.05, 1.0),
    ];
  }

  public resize(viewportW: number, viewportH: number): void {
    const safeW = Math.max(320, viewportW);
    const safeH = Math.max(240, viewportH);
    this.viewportW = safeW;
    this.viewportH = safeH;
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
    this.lightMap = new Float32Array(total);
    this.lightTemp = new Float32Array(total);
    this.logMask = new Uint8Array(total);
    this.logCharMap = new Float32Array(total);
    this.proceduralFlames.resize(nextW, nextH);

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
   * Computes burn-stage-aware visual/physical thickness and length scaling.
   */
  private getEffectiveDimensions(log: StackedLog): { effThickness: number; effLength: number } {
    switch (log.burnStage) {
      case 'ash_third': {
        const ashFrac = clamp(log.resource / BURN_THRESHOLDS.ASH_THIRD, 0, 1);
        return {
          effThickness: Math.max(0.65, log.thickness * (0.48 + 0.16 * ashFrac)),
          effLength: log.length * (0.68 + 0.16 * ashFrac),
        };
      }
      case 'embers_third':
        return {
          effThickness: Math.max(0.82, log.thickness * 0.74),
          effLength: log.length * 0.88,
        };
      case 'separate_thirds':
        return {
          effThickness: Math.max(0.92, log.thickness * 0.90),
          effLength: log.length,
        };
      case 'thirds_on_fire':
        return {
          effThickness: log.thickness * 0.90,
          effLength: log.length,
        };
      case 'charred_log':
        return {
          effThickness: log.thickness * 0.95,
          effLength: log.length,
        };
      default:
        return {
          effThickness: log.thickness,
          effLength: log.length,
        };
    }
  }

  /**
   * Computes exact oriented hitbox endpoints in virtual grid space for a stacked log or log third.
   */
  private getLogSegment(log: StackedLog) {
    const { cavityW, center, baseY } = this.getCavityMetrics();
    const { effThickness, effLength } = this.getEffectiveDimensions(log);
    const halfLen = clamp(cavityW * effLength * 0.5, 1.8, 16);
    const midX = center + log.cx * cavityW;
    const midY = baseY - log.yFromBase;
    return {
      x0: midX - halfLen,
      y0: midY - log.slope * 0.5,
      x1: midX + halfLen,
      y1: midY + log.slope * 0.5,
      midX,
      midY,
      halfLen,
      radius: effThickness + 0.8,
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

  public isPointOverDecor(normX: number, normY: number): boolean {
    return (
      this.decorRenderer.hitTest(
        normX,
        normY,
        this.viewportW,
        this.viewportH,
        {
          gridW: this.gridW,
          gridH: this.gridH,
          sideWidth: this.sideWidth,
          hearthY: this.hearthY,
        },
        this.decorState,
        this.decorOffsets
      ) !== null
    );
  }

  public isPointOverVisitor(normX: number, normY: number): boolean {
    const cellSize = Math.min(this.viewportW / Math.max(1, this.gridW), this.viewportH / Math.max(1, this.gridH));
    return this.visitors.isPointOverCatchable(
      normX,
      normY,
      this.poker.getTool(),
      this.viewportW,
      this.viewportH,
      cellSize
    );
  }

  public setSpeed(nextSpeed: number): void {
    this.speed = clamp(nextSpeed, 0.25, 2.5);
  }

  public getSpeed(): number {
    return this.speed;
  }

  public getStats(): FireStats {
    return {
      fuel: this.fireLit ? this.fuel : 0,
      logCount: this.stackedLogs.length,
      liveHeat: this.fireLit ? this.liveHeat : 0,
      crackleMult: this.activeCrackleMult,
      careScore: this.careScore,
      roastLevel: this.poker.getRoastLevel(),
      fireLit: this.fireLit,
      oneRingPower: this.poker.getOneRingPower(),
    };
  }

  private computeFuelFromWoodResources(): number {
    let totalMass = 0;
    let heatWeightSum = 0;
    let brightnessWeightSum = 0;
    let crackleWeightSum = 0;
    let coalWeightSum = 0;
    let activeWeight = 0;

    for (let i = 0; i < this.stackedLogs.length; i++) {
      const log = this.stackedLogs[i];
      let contrib = 0;
      if (log.burnStage === 'ash_third') {
        contrib = 0.03 * clamp(log.resource / BURN_THRESHOLDS.ASH_THIRD, 0, 1);
      } else if (log.burnStage === 'embers_third') {
        contrib = clamp(log.resource, 0, 1) * 0.68;
      } else if (log.burnStage === 'separate_thirds') {
        contrib = clamp(log.resource, 0, 1) * (log.kind === 'coal' ? 0.92 : 0.54);
      } else {
        contrib = clamp(log.resource, 0, 1.25);
      }
      totalMass += contrib;
      if (log.burnStage !== 'ash_third' && contrib > 0.02) {
        heatWeightSum += log.heatMult * contrib;
        brightnessWeightSum += log.brightnessMult * contrib;
        crackleWeightSum += log.crackleMult * contrib;
        if (log.kind === 'coal') coalWeightSum += contrib;
        activeWeight += contrib;
      }
    }

    if (activeWeight > 0.05) {
      this.activeHeatMult = clamp(heatWeightSum / activeWeight, 0.82, 1.58);
      this.activeBrightnessMult = clamp(brightnessWeightSum / activeWeight, 0.36, 1.2);
      this.activeCrackleMult = clamp(crackleWeightSum / activeWeight, 0.35, 1.85);
      this.coalFraction = clamp(coalWeightSum / activeWeight, 0, 1);
    } else {
      this.activeHeatMult = 1.0;
      this.activeBrightnessMult = 1.0;
      this.activeCrackleMult = 1.0;
      this.coalFraction = 0;
    }

    // Map ~0..5.8 units of wood resource onto cozy fuel range 0.20..1.0
    return clamp(0.20 + (totalMass / 5.8) * 0.80, 0.20, 1.0);
  }

  private generateNextLogSpec(forcedKind?: LogKind): StackedLog {
    let kind: LogKind;
    if (forcedKind) {
      kind = forcedKind;
    } else if (this.selectedWood === 'mixed') {
      const idx = (this.logKindCursor + (Math.random() < 0.25 ? 1 : 0)) % LOG_ROTATION.length;
      this.logKindCursor = (this.logKindCursor + 1) % LOG_ROTATION.length;
      kind = LOG_ROTATION[idx];
    } else {
      kind = this.selectedWood;
    }

    const prof = getKindProfile(kind);
    const stackDepth = Math.min(this.stackedLogs.length, 7);
    const tierY = 2.6 + Math.min(stackDepth, 5) * 0.85 + (Math.random() - 0.5) * 1.1;
    const sideBias = (this.nextLogId % 2 === 0 ? -1 : 1) * (0.04 + Math.random() * 0.2);
    const slopeSign = sideBias > 0 ? -1 : 1;

    const base = {
      id: this.nextLogId++,
      kind,
      isPart: kind === 'coal' || kind === 'golden_coal',
      burnStage: (kind === 'coal' || kind === 'golden_coal' ? 'separate_thirds' : 'log') as BurnStage,
      vx: 0,
      vy: 0,
      vSlope: 0,
      endSide: (Math.random() < 0.5 ? -1 : 1) as -1 | 1,
      seed: Math.floor(Math.random() * 1000),
      charAge: kind === 'charred_knot' ? 0.14 : kind === 'coal' || kind === 'golden_coal' ? 0.2 : 0.0,
      resource:
        kind === 'golden_coal'
          ? 0.52
          : kind === 'coal'
          ? 0.42
          : kind === 'round_oak'
          ? 1.12
          : kind === 'charred_knot'
          ? 1.08
          : 1.0,
      burnRate: prof.burnRate,
      heatMult: prof.heatMult,
      brightnessMult: prof.brightnessMult,
      sparkMult: prof.sparkMult,
      crackleMult: prof.crackleMult,
    };

    if (kind === 'coal' || kind === 'golden_coal') {
      return {
        ...base,
        cx: clamp(sideBias * 1.15, -0.32, 0.32),
        yFromBase: clamp(1.6 + Math.random() * 2.2, 1.3, 4.4),
        length: 0.11 + Math.random() * 0.055,
        thickness: 1.45 + Math.random() * 0.42,
        slope: slopeSign * (0.4 + Math.random() * 1.1),
      };
    }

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
   * Drops fresh wood (or a small scoop of Xmas coal lumps) onto the fire.
   */
  public addWood(isAutomatic = false): FireStats {
    if (!isAutomatic) {
      this.unattendedSec = 0;
      this.careScore += 4.0;
      if (!this.fireLit) {
        this.fireLit = true;
        this.visitors.notifyFireToggled(true);
      }
    }
    this.flareBoost = clamp(this.flareBoost + 0.44, 0, 0.78);

    const dropCount = this.selectedWood === 'coal' ? 2 : 1;
    const { cavityW, center } = this.getCavityMetrics();

    for (let d = 0; d < dropCount; d++) {
      const spec = this.generateNextLogSpec();
      const dropX = center + spec.cx * cavityW;
      const targetY = this.hearthY - 1 - spec.yFromBase;

      this.fallingLogs.push({
        spec,
        x: dropX,
        y: Math.max(4, targetY - 15 - d * 4),
        targetY,
        vy: 15,
        widthPx: clamp(Math.round(cavityW * spec.length), 5, 22),
      });
    }

    this.fuel = clamp(Math.max(this.fuel + 0.14, this.computeFuelFromWoodResources() + 0.1), 0.20, 1.0);
    return this.getStats();
  }

  /**
   * Drops one or more slow-burning, high-heat, dim holiday coal lumps directly into the firebox
   * (used when tossing bagged coal or dragging Santa's coal drop straight into the flames).
   */
  public tossCoalFromBag(count = 1): FireStats {
    this.unattendedSec = 0;
    this.careScore += 2.6 * Math.min(4, count);
    if (!this.fireLit) {
      this.fireLit = true;
      this.visitors.notifyFireToggled(true);
    }
    // Coal smolders deeply without big bright flare-ups
    this.flareBoost = clamp(this.flareBoost + 0.14, 0, 0.48);

    const safeCount = clamp(Math.round(count), 1, 6);
    const { cavityW, center } = this.getCavityMetrics();

    for (let d = 0; d < safeCount; d++) {
      const spec = this.generateNextLogSpec('coal');
      const dropX = center + spec.cx * cavityW;
      const targetY = this.hearthY - 1 - spec.yFromBase;

      this.fallingLogs.push({
        spec,
        x: dropX,
        y: Math.max(4, targetY - 14 - d * 3),
        targetY,
        vy: 15,
        widthPx: clamp(Math.round(cavityW * spec.length), 5, 16),
      });
    }

    this.fuel = clamp(Math.max(this.fuel + 0.08, this.computeFuelFromWoodResources() + 0.06), 0.20, 1.0);
    return this.getStats();
  }

  /**
   * Tosses a rare Cat-gifted Golden Coal into the firebox — burns ultra-slow with golden sparks & 2x Care gain!
   */
  public tossGoldenCoal(): FireStats {
    this.unattendedSec = 0;
    this.careScore += 6.0;
    if (!this.fireLit) {
      this.fireLit = true;
      this.visitors.notifyFireToggled(true);
    }
    this.flareBoost = clamp(this.flareBoost + 0.32, 0, 0.78);

    const { cavityW, center } = this.getCavityMetrics();
    const spec = this.generateNextLogSpec('golden_coal');
    const dropX = center + spec.cx * cavityW;
    const targetY = this.hearthY - 1 - spec.yFromBase;

    this.fallingLogs.push({
      spec,
      x: dropX,
      y: Math.max(4, targetY - 14),
      targetY,
      vy: 15,
      widthPx: clamp(Math.round(cavityW * spec.length), 6, 16),
    });

    this.drops.addCallout('GOLDEN COAL! 2X CARE!', 0.5, 0.56, '#ffe066');
    this.fuel = clamp(Math.max(this.fuel + 0.12, this.computeFuelFromWoodResources() + 0.1), 0.20, 1.0);
    return this.getStats();
  }

  /**
   * Activates the active stick tool at pointerdown:
   * - First checks the fat cat (Petting Hand or Monkey Paw pets it; Rat on a Stick feeds it!)
   * - Then falling drops (Pointy Stick), chimney visitors, Monkey Hand decor, or Iron Poker logs.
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

    const tool = this.poker.getTool();
    const cellSize = Math.min(this.viewportW / Math.max(1, this.gridW), this.viewportH / Math.max(1, this.gridH));

    // -1. Check the really fat hearth cat along the bottom rim FIRST
    const catGrab = this.hearthCat.tryGrab(normX, normY, tool);
    if (catGrab.grabbed) {
      this.grabbedLogId = null;
      this.grabbedDecorId = null;
      this.onCatAudio?.('meow', catGrab.pan);
      if (catGrab.creepyRubs) {
        this.drops.addCallout('CREEPY GOOD RUBS~', normX, 0.74, '#ffd180');
      }
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        grabbedDrop: false,
        grabbedCat: true,
      };
    }
    if (catGrab.fedRat) {
      this.grabbedLogId = null;
      this.grabbedDecorId = null;
      this.poker.release();
      this.onCatAudio?.('snatch', catGrab.pan);
      this.onFeedCatStickRat?.();
      if (catGrab.favorGain) this.onCatFavorGain?.(catGrab.favorGain);
      if (catGrab.gift) {
        this.onCatAudio?.('gift', catGrab.pan);
        this.onCatGiftReceived?.(catGrab.gift);
      }
      this.drops.addCallout('FED RAT TO CAT! +22 FAVOR!', normX, 0.72, '#ffe066');
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        grabbedDrop: false,
        grabbedCat: true,
      };
    }
    if (catGrab.rejectedTool && tool !== 'cat_wand') {
      this.drops.addCallout('USE PETTING HAND OR MONKEY PAW!', normX, 0.74, '#ffae66');
      this.onCatAudio?.('leave', catGrab.pan);
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        grabbedDrop: false,
        grabbedCat: false,
      };
    }

    // 0. Check falling/hearth collectible items first (requires Pointy Stick to pick up; cannot pick up stockings/bags!)
    const hitDrop = this.drops.hitTest(normX, normY);
    if (hitDrop) {
      this.grabbedLogId = null;
      this.grabbedDecorId = null;
      if (tool === 'pointy_stick') {
        const dropGrab = this.drops.tryGrab(normX, normY);
        if (dropGrab.grabbed) {
          this.poker.moveTo(normX, normY, true);
          return {
            insideFirebox: true,
            hitWood: false,
            crackedWood: false,
            grabbedLog: false,
            grabbedDecor: false,
            grabbedVisitor: false,
            grabbedDrop: true,
          };
        }
      } else {
        this.drops.addCallout('USE POINTY STICK!', normX, Math.max(0.18, normY - 0.05), '#ffd166');
        return {
          insideFirebox: false,
          hitWood: false,
          crackedWood: false,
          grabbedLog: false,
          grabbedDecor: false,
          grabbedVisitor: false,
          grabbedDrop: false,
        };
      }
    }

    // 0b. Pointy Stick can pick up items, but explicitly CANNOT pick up hung stockings or burlap sacks!
    if (tool === 'pointy_stick') {
      const decorBounds = {
        gridW: this.gridW,
        gridH: this.gridH,
        sideWidth: this.sideWidth,
        hearthY: this.hearthY,
      };
      const hitDecor = this.decorRenderer.hitTest(
        normX,
        normY,
        this.viewportW,
        this.viewportH,
        decorBounds,
        this.decorState,
        this.decorOffsets
      );
      const extraBagBoxes = this.decorRenderer.getExtraBagHitBoxes(
        this.viewportW,
        this.viewportH,
        decorBounds,
        this.extraBags
      );
      const hitExtraBag = extraBagBoxes.some(
        (b) =>
          normX >= b.x - 0.018 &&
          normX <= b.x + b.w + 0.018 &&
          normY >= b.y - 0.018 &&
          normY <= b.y + b.h + 0.018
      );
      if (
        hitExtraBag ||
        (hitDecor && (hitDecor.id === 'stocking_left' || hitDecor.id === 'stocking_right'))
      ) {
        this.drops.addCallout(
          isStockingSeason() ? "CAN'T PICK UP STOCKING" : "CAN'T PICK UP BAG",
          normX,
          Math.max(0.18, normY - 0.05),
          '#ff9c7a'
        );
        return {
          insideFirebox: false,
          hitWood: false,
          crackedWood: false,
          grabbedLog: false,
          grabbedDecor: false,
          grabbedVisitor: false,
          grabbedDrop: false,
        };
      }
    }

    // 1. Check chimney visitors (active roamers & pinned hearth visitors) with the currently equipped stick!
    const visitorGrab = this.visitors.tryGrab(normX, normY, tool, this.viewportW, this.viewportH, cellSize);
    if (visitorGrab.status === 'caught') {
      this.grabbedLogId = null;
      this.grabbedDecorId = null;
      this.poker.moveTo(normX, normY, true);
      this.onVisitorAudio?.('catch', visitorGrab.pan);
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: true,
      };
    }
    if (visitorGrab.status === 'wrong_stick') {
      this.grabbedLogId = null;
      this.grabbedDecorId = null;
      this.onVisitorAudio?.('dodge', visitorGrab.pan);
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        wrongStickVisitor: true,
      };
    }

    // 2. Monkey Hand on a Stick grabs & moves individual decorations with gravity pivot around grab origin!
    if (tool === 'monkey_hand') {
      this.grabbedLogId = null;
      const hitDecor = this.decorRenderer.hitTest(
        normX,
        normY,
        this.viewportW,
        this.viewportH,
        {
          gridW: this.gridW,
          gridH: this.gridH,
          sideWidth: this.sideWidth,
          hearthY: this.hearthY,
        },
        this.decorState,
        this.decorOffsets
      );
      if (hitDecor) {
        this.grabbedDecorId = hitDecor.id;
        this.grabDecorAnchorX = normX;
        this.grabDecorAnchorY = normY;
        const curOff = this.decorOffsets[hitDecor.id] ?? { dx: 0, dy: 0 };
        this.grabDecorStartDx = curOff.dx;
        this.grabDecorStartDy = curOff.dy;

        const prevAngle = this.decorPivots[hitDecor.id]?.angle ?? 0;
        this.decorPivots[hitDecor.id] = {
          localGrabNormX: normX - hitDecor.cx,
          localGrabNormY: normY - hitDecor.cy,
          pivotNormX: normX,
          pivotNormY: normY,
          lastPivotNormX: normX,
          lastPivotNormY: normY,
          velX: 0,
          velY: 0,
          angle: prevAngle,
          angularVel: 0,
        };

        this.poker.moveTo(normX, normY, true);
        return {
          insideFirebox: true,
          hitWood: false,
          crackedWood: false,
          grabbedLog: false,
          grabbedDecor: true,
          grabbedVisitor: false,
        };
      }
      this.grabbedDecorId = null;
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    const cavityLeft = this.sideWidth + 1;
    const cavityRight = this.gridW - this.sideWidth - 2;
    const insideFirebox = gx >= cavityLeft && gx <= cavityRight && gy <= this.hearthY + 1;

    if (!insideFirebox) {
      this.grabbedLogId = null;
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    if (tool !== 'poker') {
      this.grabbedLogId = null;
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    // 3. Iron Poker hooks a burning log/third at exact hitT for gravity-pivoted dragging!
    const hit = this.hitTestLogs(gx, gy, 0.5);
    if (hit) {
      const seg = this.getLogSegment(hit.log);
      this.grabbedLogId = hit.log.id;
      this.grabLogHitT = clamp(hit.hitT, -0.95, 0.95);
      this.grabLogAngle = Math.atan2(hit.log.slope, Math.max(2, seg.halfLen * 2));
      this.grabLogAngularVel = 0;
      this.grabLogDragVelX = 0;
      this.grabLogDragVelY = 0;
      this.grabOffsetX = seg.midX - gx;
      this.grabOffsetY = seg.midY - gy;
      hit.log.vx = 0;
      hit.log.vy = 0;
      hit.log.vSlope = 0;
      return {
        insideFirebox: true,
        hitWood: true,
        crackedWood: false,
        grabbedLog: true,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    this.grabbedLogId = null;
    return {
      insideFirebox: true,
      hitWood: false,
      crackedWood: false,
      grabbedLog: false,
      grabbedDecor: false,
      grabbedVisitor: false,
    };
  }

  /**
   * Moves the active stick during click-and-hold; drags caught visitors, decorations (Monkey Hand),
   * or logs (Poker) — all pivoting under gravity from the exact grab origin!
   */
  public dragPokerTo(
    normX: number,
    normY: number,
    dragActive: boolean
  ): {
    movedLog: boolean;
    movedDecor: boolean;
    movedVisitor: boolean;
    movedDrop: boolean;
    pettedCat?: boolean;
    scrapedFirebox: boolean;
  } {
    this.unattendedSec = 0;
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    this.pointerGridX = gx;
    this.pointerGridY = gy;

    const dx = gx - this.lastDragGridX;
    const dy = gy - this.lastDragGridY;
    this.lastDragGridX = gx;
    this.lastDragGridY = gy;

    // -1. Stroking the fat hearth cat while it lays on you!
    if (this.hearthCat.isBeingPetted()) {
      this.hearthCat.strokeTo(normX, normY);
      this.poker.moveTo(normX, normY, true);
      return {
        movedLog: false,
        movedDecor: false,
        movedVisitor: false,
        movedDrop: false,
        pettedCat: true,
        scrapedFirebox: false,
      };
    }

    // 0. Dragging a falling/hearth collectible item (gravity-pivoted from grab origin!)
    if (this.drops.isDraggingDrop()) {
      this.drops.dragTo(normX, normY);
      this.poker.moveTo(normX, normY, true);
      return { movedLog: false, movedDecor: false, movedVisitor: false, movedDrop: true, scrapedFirebox: false };
    }

    // 1. Dragging a caught chimney visitor
    if (this.visitors.getGrabbedVisitorId() !== null) {
      this.visitors.dragGrabbedTo(normX, normY);
      this.poker.moveTo(normX, normY, true);
      return { movedLog: false, movedDecor: false, movedVisitor: true, movedDrop: false, scrapedFirebox: false };
    }

    let movedLog = false;
    let movedDecor = false;
    let scrapedFirebox = false;

    // 2. Dragging a hearth decoration with Monkey Hand (gravity-pivoted around grab origin!)
    if (this.poker.getTool() === 'monkey_hand' && this.grabbedDecorId !== null) {
      const nextDx = clamp(this.grabDecorStartDx + (normX - this.grabDecorAnchorX), -0.62, 0.62);
      const nextDy = clamp(this.grabDecorStartDy + (normY - this.grabDecorAnchorY), -0.62, 0.62);
      this.decorOffsets = {
        ...this.decorOffsets,
        [this.grabbedDecorId]: { dx: nextDx, dy: nextDy },
      };
      const piv = this.decorPivots[this.grabbedDecorId];
      if (piv) {
        piv.pivotNormX = clamp(normX, 0.02, 0.98);
        piv.pivotNormY = clamp(normY, 0.02, 0.98);
      }
      movedDecor = true;
      this.poker.moveTo(normX, normY, true);
      return { movedLog: false, movedDecor: true, movedVisitor: false, movedDrop: false, scrapedFirebox: false };
    }

    // 3. Dragging a burning log/third with Iron Poker (gravity-pivoted around grab origin!)
    if (dragActive && this.grabbedLogId !== null) {
      const log = this.stackedLogs.find((l) => l.id === this.grabbedLogId);
      if (log) {
        const { cavityW, center, baseY } = this.getCavityMetrics();
        const { effLength } = this.getEffectiveDimensions(log);
        const halfLen = clamp(cavityW * effLength * 0.5, 1.8, 16);
        const halfMargin = effLength * 0.46;

        // Track drag acceleration so whipping the poker swings the hanging end naturally!
        const ax = clamp(dx - this.grabLogDragVelX, -4, 4);
        this.grabLogDragVelX = dx * 0.65;
        this.grabLogDragVelY = dy * 0.65;

        // Lever arm from grab origin to log center of mass along the log axis
        const lever = -this.grabLogHitT * halfLen;
        const cosA = Math.cos(this.grabLogAngle);
        const sinA = Math.sin(this.grabLogAngle);
        const comDx = lever * cosA;
        const comDy = lever * sinA;

        // Gravity torque pulls the heavier un-held end downward around the grab origin (+comDx => clockwise +angle)
        const gravTorque = comDx * 0.62;
        const inertiaTorque = ax * 0.18 * (Math.abs(lever) > 0.5 ? Math.sign(lever) * Math.max(0.4, Math.abs(sinA)) : 0.8);
        this.grabLogAngularVel = (this.grabLogAngularVel + gravTorque * 0.045 + inertiaTorque) * 0.86;
        this.grabLogAngle = clamp(this.grabLogAngle + this.grabLogAngularVel * 0.16, -0.78, 0.78);

        // Compute log midpoint strictly from the grab origin (gx, gy) + rotated lever arm!
        const newCos = Math.cos(this.grabLogAngle);
        const newSin = Math.sin(this.grabLogAngle);
        const desiredMidX = gx + lever * newCos;
        const desiredMidY = gy + lever * newSin;

        const nextCx = clamp((desiredMidX - center) / cavityW, -0.45 + halfMargin, 0.45 - halfMargin);
        const nextYFromBase = clamp(baseY - desiredMidY, 0.9, Math.max(10, this.hearthY - 12));

        const moveDist = Math.hypot(dx, dy);
        log.cx = lerp(log.cx, nextCx, 0.78);
        log.yFromBase = lerp(log.yFromBase, nextYFromBase, 0.78);
        log.vx = (dx / Math.max(1, cavityW)) * 18;
        log.vy = -dy * 14;
        log.slope = clamp(Math.tan(this.grabLogAngle) * halfLen * 2, -5.4, 5.4);
        log.vSlope = clamp(this.grabLogAngularVel * 4.5, -12, 12);

        if (moveDist > 0.12 || Math.abs(this.grabLogAngularVel) > 0.08) {
          movedLog = true;
          this.careScore += 0.08;
          this.nudgeOverlappingLogs(log, dx, dy);
          this.rebuildLogMask();

          if (this.fireLit && Math.random() < 0.42) {
            this.embers.emitBurst(desiredMidX, Math.min(desiredMidY + 1, this.hearthY - 1.5), 2, this.getEmberBounds());
          }
          if (this.fireLit) {
            this.flareBoost = clamp(this.flareBoost + 0.015, 0, 0.74);
          }
        }
      }
    } else if (dragActive && this.poker.getTool() === 'poker' && this.grabbedLogId === null) {
      // Scraping the wrought-iron poker across the firebox embers, grate, or hearth stone
      const cavityLeft = this.sideWidth + 1;
      const cavityRight = this.gridW - this.sideWidth - 2;
      const inScrapeZone = gx >= cavityLeft && gx <= cavityRight && gy >= this.hearthY - 14 && gy <= this.hearthY + 2;
      if (inScrapeZone && Math.hypot(dx, dy) > 0.28) {
        scrapedFirebox = true;
        if (this.fireLit && Math.random() < 0.35) {
          this.embers.emitBurst(gx, Math.min(gy, this.hearthY - 1.2), 1, this.getEmberBounds());
        }
      }
    }

    this.poker.moveTo(normX, normY, movedLog || (dragActive && this.grabbedLogId !== null));
    return { movedLog, movedDecor, movedVisitor: false, movedDrop: false, scrapedFirebox };
  }

  /**
   * Ends pointer interaction: resolves dragged drop, pins caught visitor, releases grabbed decor, releases dragged log, or executes a poker stoke jab.
   */
  public endPokerInteraction(normX: number, normY: number, wasDrag: boolean): PokerActionResult {
    this.unattendedSec = 0;

    // -1. Releasing the fat hearth cat -> stretches and leaves (dozes peacefully if petted enough!)
    if (this.hearthCat.isBeingPetted()) {
      const catRel = this.hearthCat.release();
      if (!catRel.satisfied) {
        this.onCatAudio?.('leave', catRel.pan);
      }
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        grabbedCat: true,
      };
    }

    // 0. Release grabbed falling item -> stash into Xmas Stocking / Burlap Sack (4 per bag), hang Dubbi bag, or burn in fire!
    if (this.drops.isDraggingDrop()) {
      const decorBounds = {
        gridW: this.gridW,
        gridH: this.gridH,
        sideWidth: this.sideWidth,
        hearthY: this.hearthY,
      };
      const allBoxes = this.decorRenderer.getHitBoxes(
        this.viewportW,
        this.viewportH,
        decorBounds,
        this.decorState,
        this.decorOffsets
      );
      const extraBagBoxes = this.decorRenderer.getExtraBagHitBoxes(
        this.viewportW,
        this.viewportH,
        decorBounds,
        this.extraBags
      );
      const sackBoxes = [
        ...allBoxes.filter((b) => b.id === 'stocking_left' || b.id === 'stocking_right'),
        ...extraBagBoxes,
      ];
      const res = this.drops.releaseGrabbed(
        wasDrag,
        sackBoxes,
        this.fireLit,
        (nx, ny) => {
          const vx = clamp(Math.round(nx * this.gridW), 0, this.gridW - 1);
          const vy = clamp(Math.round(ny * this.gridH), 0, this.gridH - 1);
          const insideFirebox =
            vx > this.sideWidth &&
            vx < this.gridW - 1 - this.sideWidth &&
            vy > 5 &&
            vy < this.hearthY;
          return { heat: this.heat[vy * this.gridW + vx] || 0, insideFirebox };
        },
        (kind) => (this.toolStock[kind] || 0) <= 0,
        this.sackItemCount < this.maxBagCapacity,
        this.extraBags < MAX_EXTRA_BAGS,
        this.smileCount >= SMILES_TO_UNLOCK_EXTRA_BAGS,
        (kind) => findAutoTriageVictim(this.sackStorage, kind),
        (nx, ny) => ny >= 0.78 && (this.hearthCat.hitTest(nx, ny) || this.hearthCat.isVisibleOnRim())
      );
      if (res.action === 'fed_cat') {
        const fed = this.hearthCat.feedRat(normX);
        this.onCatAudio?.('snatch', fed.pan);
        this.onCatFavorGain?.(fed.favorGain);
        if (fed.gift) {
          this.onCatAudio?.('gift', fed.pan);
          this.onCatGiftReceived?.(fed.gift);
        }
      } else if (res.action !== 'none' && res.kind) {
        if (res.action === 'burned') {
          const bx = clamp(Math.round(normX * this.gridW), 2, this.gridW - 3);
          const by = clamp(Math.round(normY * this.gridH), 3, this.hearthY - 2);
          if (res.kind === 'coal') {
            this.tossCoalFromBag(1);
            this.embers.emitBurst(bx, by, 8, this.getEmberBounds(), [215, 58, 28]);
          } else if (res.kind === 'coal_bundle_16') {
            this.tossCoalFromBag(4);
            this.embers.emitBurst(bx, by, 14, this.getEmberBounds(), [215, 58, 28]);
          } else {
            this.embers.emitBurst(bx, by, 14, this.getEmberBounds());
            this.embers.emitPaperAsh(bx, by, 8, this.getEmberBounds());
            this.flareBoost = clamp(this.flareBoost + 0.2, 0, 0.85);
            if (res.kind === 'voodoo') {
              this.embers.emitMagicSparkles(bx, by, 14, this.getEmberBounds(), [224, 110, 255]);
              this.onVoodooGhost?.(res.pan);
            }
          }
        }
        this.onDropEvent?.({ type: res.action, kind: res.kind, triagedOut: res.triagedOut, pan: res.pan });
      }
      this.poker.release();
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
        grabbedDrop: true,
      };
    }

    // 1. Release caught visitor -> pins them right onto the hearth at the grab origin!
    const pinnedRes = this.visitors.releaseGrabbed();
    if (pinnedRes) {
      this.onPinnedVisitorsChange?.(pinnedRes.pinned);
      this.onVisitorAudio?.('pin', pinnedRes.pan);
      this.poker.release();
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: true,
      };
    }

    const grabbedId = this.grabbedLogId;
    const grabbedDecor = this.grabbedDecorId;
    this.grabbedLogId = null;
    this.grabbedDecorId = null;

    if (this.poker.getTool() === 'monkey_hand') {
      if (grabbedDecor !== null) {
        this.onDecorOffsetsChange?.({ ...this.decorOffsets });
      }
      this.poker.release();
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: grabbedDecor !== null,
        grabbedVisitor: false,
      };
    }

    if (this.poker.getTool() !== 'poker') {
      this.poker.release();
      return {
        insideFirebox: true,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    if (wasDrag && grabbedId !== null) {
      const log = this.stackedLogs.find((l) => l.id === grabbedId);
      if (log) {
        this.careScore += 2.2;
        log.vx = clamp(log.vx * 0.35, -0.45, 0.45);
        log.vy = clamp(log.vy * 0.25, -6, 7);
        if (this.fireLit) {
          const seg = this.getLogSegment(log);
          this.embers.emitBurst(seg.midX, seg.midY, 7, this.getEmberBounds());
        }
      }
      this.poker.release();
      return {
        insideFirebox: true,
        hitWood: true,
        crackedWood: false,
        grabbedLog: true,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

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
      return {
        insideFirebox: false,
        hitWood: false,
        crackedWood: false,
        grabbedLog: false,
        grabbedDecor: false,
        grabbedVisitor: false,
      };
    }

    // Localized flame surge around the iron poker tip
    const radius = 5;
    this.proceduralFlames.injectImpulse(gx, gy, radius, 0.72);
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

      // Poking an ash third crumbles it cleanly into ash flakes -> null!
      if (log.burnStage === 'ash_third') {
        const seg = this.getLogSegment(log);
        this.embers.emitPaperAsh(seg.midX, seg.midY, 9, this.getEmberBounds());
        log.resource = Math.max(0, log.resource - 0.07);
        if (log.resource <= 0.001) {
          this.stackedLogs.splice(directHit.index, 1);
        }
      } else if (
        // Fracture charred logs or burning-thirds logs cleanly into 3 separate thirds on fire!
        !log.isPart &&
        (log.burnStage === 'thirds_on_fire' || log.burnStage === 'charred_log') &&
        log.length >= 0.22 &&
        this.stackedLogs.length < 16
      ) {
        crackedWood = true;
        this.breakLogIntoThirds(directHit.index, true);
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
    this.embers.emitBurst(gx, Math.min(gy, this.hearthY - 1.5), crackedWood ? 26 : hitWood ? 18 : 13, this.getEmberBounds());

    return {
      insideFirebox: true,
      hitWood,
      crackedWood,
      grabbedLog: false,
      grabbedDecor: false,
      grabbedVisitor: false,
    };
  }

  /**
   * Step 4 of the wood burning lifecycle:
   * Breaks a whole log down into three separate burning thirds (`separate_thirds`),
   * each independently movable, glowing, and burning down through embers -> ash -> null.
   */
  private breakLogIntoThirds(index: number, fromPoke: boolean): void {
    const parent = this.stackedLogs[index];
    if (!parent) return;

    const seg = this.getLogSegment(parent);
    const thirdLen = clamp((parent.length / 3) * 0.94, 0.095, 0.155);
    const thirdThick = clamp(parent.thickness * 0.84, 1.05, 1.75);
    const offsetStep = parent.length * 0.315;
    const popScale = fromPoke ? 1.0 : 0.55;

    const offsets = [-1, 0, 1] as const;
    const parts: StackedLog[] = offsets.map((slot, idx) => {
      // Slight organic resource stagger so the 3 separate thirds transition naturally
      const startRes = clamp(
        Math.min(parent.resource, BURN_THRESHOLDS.BREAK_INTO_THIRDS) - 0.01 - idx * 0.012 + (Math.random() - 0.5) * 0.025,
        BURN_THRESHOLDS.EMBERS_THIRD + 0.08,
        BURN_THRESHOLDS.BREAK_INTO_THIRDS
      );

      const slotYOffset = -slot * parent.slope * 0.31;
      const vxImpulse = slot === 0
        ? (Math.random() - 0.5) * 0.12 * popScale
        : slot * (0.20 + Math.random() * 0.12) * popScale;
      const vyImpulse = (slot === 0 ? 3.2 : 2.4 + Math.random() * 1.6) * popScale;

      return {
        id: this.nextLogId++,
        kind: 'log_chunk',
        isPart: true,
        burnStage: 'separate_thirds',
        cx: clamp(parent.cx + slot * offsetStep, -0.40, 0.40),
        yFromBase: Math.max(1.0, parent.yFromBase + slotYOffset + 0.35),
        vx: vxImpulse,
        vy: vyImpulse,
        length: thirdLen * (0.94 + Math.random() * 0.12),
        thickness: thirdThick * (0.92 + Math.random() * 0.14),
        slope: clamp(parent.slope * 0.38 + slot * (0.9 + Math.random() * 0.8), -4.5, 4.5),
        vSlope: (slot === 0 ? (Math.random() - 0.5) * 6 : slot * (6.5 + Math.random() * 4)) * popScale,
        endSide: (slot <= 0 ? 1 : -1) as -1 | 1,
        seed: parent.seed + 17 * (idx + 1),
        charAge: clamp(Math.max(parent.charAge, 0.84), 0.84, 0.96),
        resource: startRes,
        burnRate: clamp(parent.burnRate * 1.28, 0.65, 1.75) * (0.92 + Math.random() * 0.16),
        heatMult: parent.heatMult,
        brightnessMult: parent.brightnessMult,
        sparkMult: parent.sparkMult,
        crackleMult: parent.crackleMult,
      };
    });

    this.stackedLogs.splice(index, 1, ...parts);

    // Emit sparks from both fracture seams along the breaking log
    const bounds = this.getEmberBounds();
    const seam1X = lerp(seg.x0, seg.x1, 1 / 3);
    const seam1Y = lerp(seg.y0, seg.y1, 1 / 3);
    const seam2X = lerp(seg.x0, seg.x1, 2 / 3);
    const seam2Y = lerp(seg.y0, seg.y1, 2 / 3);
    this.embers.emitBurst(seam1X, seam1Y, fromPoke ? 12 : 8, bounds);
    this.embers.emitBurst(seam2X, seam2Y, fromPoke ? 12 : 8, bounds);
    this.flareBoost = clamp(this.flareBoost + (fromPoke ? 0.16 : 0.10), 0, 0.82);

    // Trigger natural wood-crack audio when a burning log breaks into thirds on its own
    if (!fromPoke) {
      const pan = clamp(parent.cx * 1.8, -0.8, 0.8);
      this.onWoodBreak?.(pan);
    }
  }

  /**
   * Updates rigid-body settling, collisions, and the 7-step wood combustion lifecycle:
   * log -> charred_log -> thirds_on_fire -> separate_thirds -> embers_third -> ash_third -> null.
   */
  private updateLogsPhysics(dt: number): boolean {
    let dirty = false;
    const { cavityW, center, baseY } = this.getCavityMetrics();
    const emberBounds = this.getEmberBounds();

    // Sort by height so lower logs provide physical support for upper logs
    const sortedIndices = this.stackedLogs
      .map((l, idx) => ({ y: l.yFromBase, idx }))
      .sort((a, b) => a.y - b.y)
      .map((item) => item.idx);

    const indicesToBreakIntoThirds: number[] = [];

    for (let s = 0; s < sortedIndices.length; s++) {
      const idx = sortedIndices[s];
      const log = this.stackedLogs[idx];
      if (!log) continue;

      const isGrabbed = log.id === this.grabbedLogId;

      // 1. Sample local fire heat at the log's position to drive realistic per-wood burn rate
      const gx = clamp(Math.round(center + log.cx * cavityW), this.sideWidth + 1, this.gridW - this.sideWidth - 2);
      const gy = clamp(Math.round(baseY - log.yFromBase), 2, this.hearthY - 1);
      const localHeat = this.fireLit ? clamp(this.heat[gy * this.gridW + gx] + 0.38, 0.38, 1.32) : 0;

      const prevCharBucket = Math.floor(log.charAge * 14);
      const prevResBucket = Math.floor(log.resource * 24);
      const prevStage = log.burnStage;

      if (this.fireLit) {
        // Consume wood resource steadily through all 7 burning stages;
        // The ONE Ring makes the fire burn much hotter and consumes wood over 3x faster!
        const ringBurnBoost = 1 + this.poker.getOneRingPower() * 2.35;
        const stageSpeedMult =
          log.burnStage === 'ash_third' ? 0.72 :
          log.burnStage === 'embers_third' ? 0.85 :
          log.burnStage === 'thirds_on_fire' ? 1.08 : 1.0;

        const resourceDelta =
          0.0092 * log.burnRate * stageSpeedMult * ringBurnBoost * localHeat * (0.45 + this.speed * 0.55) * dt;
        log.resource = Math.max(0, log.resource - resourceDelta);
        log.charAge = Math.min(1.0, log.charAge + resourceDelta * 1.65);

        // Advance burnStage cleanly along the 7-step lifecycle
        if (!log.isPart && log.resource <= BURN_THRESHOLDS.BREAK_INTO_THIRDS && !isGrabbed) {
          indicesToBreakIntoThirds.push(idx);
        } else {
          log.burnStage = computeBurnStage(log.isPart, log.resource);
        }

        if (
          log.burnStage !== prevStage ||
          Math.floor(log.charAge * 14) !== prevCharBucket ||
          Math.floor(log.resource * 24) !== prevResBucket
        ) {
          dirty = true;
        }

        // Stage & wood-type specific ambient particles (Pine/Birch shower bright sparks, Ash sheds flakes)
        if (log.burnStage === 'ash_third' && Math.random() < dt * 1.6 * this.speed) {
          const seg = this.getLogSegment(log);
          this.embers.emitPaperAsh(seg.midX + (Math.random() - 0.5) * seg.halfLen, seg.midY - 0.5, 1, emberBounds);
        } else if (
          (log.burnStage === 'thirds_on_fire' || log.burnStage === 'separate_thirds' || log.sparkMult > 1.5) &&
          Math.random() < dt * 1.15 * log.sparkMult * this.speed
        ) {
          const seg = this.getLogSegment(log);
          this.embers.emitBurst(seg.midX + (Math.random() - 0.5) * seg.halfLen, seg.midY - 0.5, 1, emberBounds);
        }
      }

      if (isGrabbed) continue;

      // 2. Compute resting support height from hearth floor + logs physically underneath
      const { effThickness: effThick, effLength } = this.getEffectiveDimensions(log);
      let supportY = Math.max(0.7, effThick * 0.52);

      for (let k = 0; k < s; k++) {
        const below = this.stackedLogs[sortedIndices[k]];
        if (!below || below.id === this.grabbedLogId) continue;
        const belowDims = this.getEffectiveDimensions(below);
        const horizGap = Math.abs(log.cx - below.cx);
        const spanSum = (effLength + belowDims.effLength) * 0.38;
        if (horizGap < spanSum) {
          const overlapRatio = 1 - horizGap / Math.max(0.05, spanSum);
          const candidateY = below.yFromBase + (belowDims.effThickness + effThick) * (0.48 + overlapRatio * 0.16);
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
        const margin = effLength * 0.48;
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
            const seg = this.getLogSegment(log);
            if (log.burnStage === 'ash_third') {
              this.embers.emitPaperAsh(seg.midX, seg.midY, 4, emberBounds);
            } else {
              this.embers.emitBurst(seg.midX, seg.midY + 0.5, 4, emberBounds);
            }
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

    // 4. Execute automatic Step 4 breakdown (from highest index down so splicing stays aligned)
    if (indicesToBreakIntoThirds.length > 0) {
      indicesToBreakIntoThirds.sort((a, b) => b - a);
      for (let i = 0; i < indicesToBreakIntoThirds.length; i++) {
        this.breakLogIntoThirds(indicesToBreakIntoThirds[i], false);
      }
      dirty = true;
    }

    // 5. Step 7 (null): Completely consumed ash thirds vanish cleanly into gentle ash flakes
    for (let i = this.stackedLogs.length - 1; i >= 0; i--) {
      const log = this.stackedLogs[i];
      if (log.id === this.grabbedLogId) continue;
      if (log.isPart && log.resource <= 0.001) {
        const seg = this.getLogSegment(log);
        this.embers.emitPaperAsh(seg.midX, seg.midY, 7, emberBounds);
        this.stackedLogs.splice(i, 1);
        dirty = true;
      }
    }

    return dirty;
  }

  /**
   * Rasterizes the glowing coal bed and every stacked log / third across all 6 visual burn stages:
   * log -> charred_log -> thirds_on_fire -> separate_thirds -> embers_third -> ash_third (-> null).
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

    // 2. Render each stacked log & log third bottom-to-top
    const sorted = [...this.stackedLogs].sort((a, b) => a.yFromBase - b.yFromBase);

    for (let i = 0; i < sorted.length; i++) {
      const log = sorted[i];
      const seg = this.getLogSegment(log);
      const { effThickness: effThick } = this.getEffectiveDimensions(log);
      const steps = Math.max(Math.abs(seg.x1 - seg.x0), Math.abs(seg.y1 - seg.y0)) * 2;
      const stage = log.burnStage;

      for (let s = 0; s <= steps; s++) {
        const f = s / Math.max(1, steps);
        const px = lerp(seg.x0, seg.x1, f);
        const py = lerp(seg.y0, seg.y1, f);

        const isNearCutEnd = (log.endSide === -1 && f < 0.17) || (log.endSide === 1 && f > 0.83);
        const isFarTip = (log.endSide === -1 && f > 0.92) || (log.endSide === 1 && f < 0.08);

        let localHalfH = effThick;
        if (stage === 'ash_third') {
          // Low crumbly mounded ash profile
          localHalfH = effThick * (0.62 + 0.46 * Math.sin(f * Math.PI));
        } else if (stage === 'embers_third') {
          localHalfH = effThick * (0.72 + 0.34 * Math.sin(f * Math.PI));
        } else if (log.kind === 'split_wedge') {
          localHalfH = effThick * (0.76 + 0.34 * (log.endSide === -1 ? 1 - f : f));
        } else if (log.kind === 'charred_knot') {
          localHalfH = effThick * (0.84 + 0.26 * Math.sin(f * Math.PI * 2.5 + log.seed));
        } else if (log.kind === 'log_chunk') {
          localHalfH = effThick * (0.8 + 0.28 * Math.sin(f * Math.PI));
        } else if (isFarTip) {
          localHalfH *= 0.72;
        }

        // Slight notch at the two 1/3 fracture seams when in thirds_on_fire
        const distToSeam1 = Math.abs(f - 1 / 3);
        const distToSeam2 = Math.abs(f - 2 / 3);
        const minSeamDist = Math.min(distToSeam1, distToSeam2);
        if (stage === 'thirds_on_fire' && minSeamDist < 0.055) {
          localHalfH *= 0.84;
        }

        const rTop = Math.round(-localHalfH);
        const rBot = Math.round(localHalfH);

        for (let ty = rTop; ty <= rBot; ty++) {
          const vNorm = rBot === rTop ? 0 : (ty - rTop) / (rBot - rTop);
          const ix = Math.round(px);
          const iy = Math.round(py + ty);
          const grain = hash2(ix * 3 + log.seed, iy * 5 + log.id);

          let mat = 3;

          if (stage === 'ash_third') {
            // Step 6: Pale flaky grey-white ash third with faint dying ember core while resource > 0.045
            const ashFrac = clamp(log.resource / BURN_THRESHOLDS.ASH_THIRD, 0, 1);
            // Crumble away edges as ash approaches 0 -> null
            if (ashFrac < 0.45 && grain > ashFrac * 2.15 + 0.12) {
              continue;
            }
            if (ashFrac > 0.48 && vNorm > 0.55 && grain > 0.80) {
              mat = 6; // faint final glowing fleck underneath cooling ash
            } else {
              mat = 8; // crisp pale flaky grey-white ash
            }
          } else if (stage === 'embers_third') {
            // Step 5: Glowing incandescent ember third pulsing across the whole chunk
            const emberFrac = clamp(
              (log.resource - BURN_THRESHOLDS.ASH_THIRD) /
                (BURN_THRESHOLDS.EMBERS_THIRD - BURN_THRESHOLDS.ASH_THIRD),
              0,
              1
            );
            if (emberFrac < 0.35 && ty === rTop && grain > 0.52) {
              mat = 8; // white ash dust beginning to coat top of dying ember
            } else if (grain > 0.78 && ty === rTop) {
              mat = 2; // sparse blackened char fleck
            } else if (vNorm > 0.42 || grain > 0.34) {
              mat = 1; // bright glowing incandescent coal core
            } else {
              mat = 6; // intense orange-red ember fissure
            }
          } else if (stage === 'separate_thirds') {
            if (log.kind === 'golden_coal') {
              // Rare Cat Gift Golden Coal: gleaming radiant gold coal chunk with bright ember veins
              const coalHeatProg = clamp((0.42 - log.resource) / 0.18, 0, 1);
              if (vNorm >= 0.78 || (grain > 0.78 - coalHeatProg * 0.3)) {
                mat = grain > 0.55 ? 1 : 11;
              } else {
                mat = 11;
              }
            } else if (log.kind === 'coal') {
              // Xmas lump coal: glossy jet-black anthracite heating up into searing orange-red veins
              const coalHeatProg = clamp((0.42 - log.resource) / 0.18, 0, 1);
              if (vNorm >= 0.72 || (grain > 0.72 - coalHeatProg * 0.44)) {
                mat = grain > 0.5 ? 1 : 6;
              } else {
                mat = 10; // glossy black anthracite lump coal
              }
            } else {
              // Step 4: Broken separate wood third actively engulfed in flames!
              const isEndEdge = f < 0.18 || f > 0.82;
              if (ty === rTop && grain > 0.32) {
                mat = 9;
              } else if (isEndEdge && grain > 0.28) {
                mat = grain > 0.58 ? 9 : 6;
              } else if (vNorm >= 0.74) {
                mat = grain > 0.36 ? 1 : 9;
              } else if (grain > 0.62) {
                mat = 6;
              } else {
                mat = 2;
              }
            }
          } else if (stage === 'thirds_on_fire') {
            // Step 3: Whole log visibly split into three blazing thirds along 1/3 and 2/3 fracture seams
            const isSeamCore = minSeamDist < 0.052;
            const isSeamBorder = minSeamDist < 0.10;
            if (isSeamCore) {
              mat = 9; // intense incandescent flame seam carving the log into thirds
            } else if (isSeamBorder && grain > 0.32) {
              mat = grain > 0.62 ? 9 : 6;
            } else if (ty === rTop && grain > 0.48) {
              mat = 9; // flames dancing along top of all three thirds
            } else if (vNorm >= 0.76) {
              mat = grain > 0.38 ? 1 : 6;
            } else if (grain > 0.66) {
              mat = 6; // bright ember fissures spreading through each third
            } else {
              mat = 2; // blackened charcoal skin
            }
          } else if (stage === 'charred_log') {
            // Step 2: Deeply blackened alligator-charcoal whole log with hot underside cracks
            const charDepth = clamp(
              (BURN_THRESHOLDS.CHARRED_LOG - log.resource) /
                (BURN_THRESHOLDS.CHARRED_LOG - BURN_THRESHOLDS.THIRDS_ON_FIRE),
              0,
              1
            );
            if (vNorm >= 0.82) {
              mat = grain > 0.42 ? 1 : 6;
            } else if (vNorm >= 0.56 && grain > 0.68 - charDepth * 0.22) {
              mat = 6; // smoldering orange crack creeping upward
            } else if (isNearCutEnd && ty > rTop && ty < rBot && charDepth < 0.55) {
              mat = grain > 0.5 ? 2 : 5;
            } else if (charDepth < 0.45 && grain > 0.72 && vNorm < 0.45) {
              mat = log.kind === 'birch_split' ? 7 : 3; // last remnants of scorched bark
            } else {
              mat = 2; // dark charcoal crust
            }
          } else {
            // Step 1: Fresh intact whole / split log (log)
            if (isNearCutEnd && ty > rTop && ty < rBot) {
              mat = 5;
            } else if (vNorm >= 0.86) {
              mat = grain > 0.42 ? 1 : 6;
            } else if (log.kind === 'split_wedge') {
              if (ty === rTop) {
                mat = 4;
              } else if (vNorm < 0.58) {
                mat = 4;
              } else if (vNorm < 0.78) {
                mat = grain > 0.76 ? 6 : 2;
              } else {
                mat = 6;
              }
            } else if (log.kind === 'split_plank') {
              if (ty === rTop) {
                mat = 2;
              } else if (vNorm < 0.70) {
                mat = grain > 0.82 ? 3 : 4;
              } else {
                mat = 6;
              }
            } else if (log.kind === 'birch_split') {
              if (ty === rTop) {
                mat = grain > 0.72 ? 2 : 7;
              } else if (vNorm < 0.58) {
                const isLenticel = grain > 0.78 && (ix + log.seed) % 3 !== 0;
                mat = isLenticel ? 2 : 7;
              } else if (vNorm < 0.80) {
                mat = 4;
              } else {
                mat = 6;
              }
            } else if (log.kind === 'charred_knot') {
              const isCrack = hash2(ix + log.seed, Math.floor(iy / 2)) > 0.78;
              if (ty === rTop) {
                mat = 2;
              } else if (isCrack && vNorm > 0.35) {
                mat = 6;
              } else {
                mat = vNorm < 0.52 ? 2 : 3;
              }
            } else {
              // round_oak
              if (ty === rTop) {
                mat = 2;
              } else if (vNorm < 0.48) {
                mat = grain > 0.55 ? 2 : 3;
              } else if (vNorm < 0.80) {
                mat = grain > 0.84 ? 6 : 3;
              } else {
                mat = 6;
              }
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
    // Golden Coal doubles Care gain while actively burning in the hearth!
    const hasGoldenCoal = this.stackedLogs.some((l) => l.kind === 'golden_coal' && l.burnStage !== 'ash_third');
    if (this.fireLit && this.unattendedSec < 22 && this.fuel >= 0.44) {
      this.careScore += safeDt * 0.48 * (hasGoldenCoal ? 2.0 : 1.0);
    }

    const activeWoodCount = this.stackedLogs.filter((l) => l.burnStage !== 'ash_third').length;
    const shouldAutoReplenish =
      this.fireLit &&
      this.autoLogCooldownSec <= 0 &&
      this.fallingLogs.length === 0 &&
      ((activeWoodCount === 0 && this.unattendedSec >= 5) ||
        (this.unattendedSec >= 18 && (this.fuel < 0.48 || activeWoodCount <= 3)) ||
        (this.unattendedSec >= 38 && this.fuel < 0.64 && activeWoodCount < 6));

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

        if (this.stackedLogs.length >= 18) {
          // Prefer retiring ash_third or lowest-resource non-grabbed piece to keep stack clean
          let lowestIdx = 0;
          let lowestScore = Infinity;
          for (let j = 0; j < this.stackedLogs.length; j++) {
            const candidate = this.stackedLogs[j];
            if (candidate.id === this.grabbedLogId) continue;
            const score = candidate.burnStage === 'ash_third' ? candidate.resource - 1 : candidate.resource;
            if (score < lowestScore) {
              lowestScore = score;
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
        this.proceduralFlames.injectImpulse(gx, gy, 6, 0.65);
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
        if (Math.random() < safeDt * 6) {
          this.proceduralFlames.injectImpulse(gx, gy, 4, 0.52);
        }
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
    const { roastDelta, isHot, burnedUp, perfectCooked } = this.poker.update(
      safeDt,
      tipLocalHeat,
      this.activeHeatMult
    );

    const activeTool = this.poker.getTool();
    if (perfectCooked) {
      const pan = clamp((tipNorm.x - 0.5) * 1.4, -0.8, 0.8);
      this.careScore += 2.5;
      this.drops.spawnSmileyFace(tipNorm.x, tipNorm.y);
      this.embers.emitMagicSparkles(pxGrid, pyGrid, 10, emberBounds, [255, 224, 92]);
      this.onPerfectCook?.(perfectCooked, pan);
    }

    if (burnedUp && isConsumableTool(activeTool)) {
      const pan = clamp((tipNorm.x - 0.5) * 1.4, -0.8, 0.8);
      this.embers.emitBurst(
        pxGrid,
        pyGrid,
        16,
        emberBounds,
        activeTool === 'one_ring'
          ? [255, 206, 56]
          : activeTool === 'voodoo'
          ? [224, 110, 255]
          : undefined
      );
      this.embers.emitPaperAsh(pxGrid, pyGrid, 10, emberBounds);
      this.flareBoost = clamp(this.flareBoost + 0.25, 0, 0.88);
      if (activeTool === 'voodoo') {
        this.drops.spawnVoodooGhost(tipNorm.x, tipNorm.y);
        this.embers.emitMagicSparkles(pxGrid, pyGrid, 16, emberBounds, [224, 110, 255]);
        this.onVoodooGhost?.(pan);
      } else {
        this.drops.addCallout(
          activeTool === 'one_ring' ? 'ONE RING BURNED! ROAST GOBLIN' : 'BURNED! WAIT FOR DROP',
          tipNorm.x,
          Math.max(0.2, tipNorm.y - 0.06),
          '#ff8060'
        );
      }
      this.onToolBurned?.(activeTool, pan);
    }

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
        if (Math.random() < safeDt * 12.0) {
          this.embers.emitMagicSparkles(pxGrid, pyGrid, 2, emberBounds, [255, 178, 40]);
        }
        if (Math.random() < safeDt * 2.2) {
          this.onStickFx?.('one_ring', pan);
        }
      } else if (activeTool !== 'monkey_hand') {
        // Marshmallow, wiener, s'mores, rat sizzle & burn over the flames!
        if (this.poker.getRoastLevel() > 0.72 && Math.random() < safeDt * 4.2) {
          this.onStickFx?.('burn', pan);
        } else if (Math.random() < safeDt * 4.5) {
          this.onStickFx?.('sizzle', pan);
        }
        if (this.poker.getRoastLevel() > 0.96 && Math.random() < safeDt * 6.5) {
          this.embers.emitBurst(pxGrid, pyGrid, 1, emberBounds);
        }
      }
    }

    // Monkey Hand decoration burning: any decoration held OR placed directly inside active flames chars & burns to zero!
    // Step gravity-pivot pendulum physics for currently dragged & settling decorations!
    const pivotKeys = Object.keys(this.decorPivots) as DecorItemId[];
    for (const id of pivotKeys) {
      const piv = this.decorPivots[id];
      if (!piv) continue;

      if (this.grabbedDecorId === id) {
        const vx = ((piv.pivotNormX - piv.lastPivotNormX) * this.viewportW) / Math.max(0.004, safeDt);
        const vy = ((piv.pivotNormY - piv.lastPivotNormY) * this.viewportH) / Math.max(0.004, safeDt);
        const ax = clamp((vx - piv.velX) / Math.max(0.012, safeDt), -4000, 4000);
        const ay = clamp((vy - piv.velY) / Math.max(0.012, safeDt), -4000, 4000);
        piv.velX = vx * 0.72;
        piv.velY = vy * 0.72;
        piv.lastPivotNormX = piv.pivotNormX;
        piv.lastPivotNormY = piv.pivotNormY;

        // Vector from grab origin to decoration center-of-mass in pixels
        const rx = -piv.localGrabNormX * this.viewportW;
        const baseRy = -piv.localGrabNormY * this.viewportH;
        const ry = Math.hypot(rx, baseRy) < 8 ? baseRy + 16 : baseRy;
        const rSq = Math.max(260, rx * rx + ry * ry);

        const cos = Math.cos(piv.angle);
        const sin = Math.sin(piv.angle);
        const worldRx = rx * cos - ry * sin;
        const worldRy = rx * sin + ry * cos;

        // Gravity pulls COM straight down (+Y) around grab origin + drag inertia whip
        const gravAlpha = (1350 * worldRx) / rSq;
        const dragAlpha = (ax * worldRy - ay * worldRx) / (rSq * 1.4);
        piv.angularVel = (piv.angularVel + (gravAlpha + dragAlpha) * safeDt) * Math.exp(-3.4 * safeDt);
        piv.angularVel = clamp(piv.angularVel, -14, 14);
        piv.angle += piv.angularVel * safeDt;
        while (piv.angle > Math.PI) piv.angle -= Math.PI * 2;
        while (piv.angle < -Math.PI) piv.angle += Math.PI * 2;
      } else {
        // Gently spring back upright & damp cleanly once placed on the wall/mantel
        const restoreAlpha = -24 * piv.angle;
        piv.angularVel = (piv.angularVel + restoreAlpha * safeDt) * Math.exp(-6.5 * safeDt);
        piv.angle += piv.angularVel * safeDt;
        if (Math.abs(piv.angle) < 0.006 && Math.abs(piv.angularVel) < 0.02) {
          delete this.decorPivots[id];
        }
      }
    }

    // Step continuous gravity-pivot swing when holding a log stationary off-center with Iron Poker
    if (this.grabbedLogId !== null) {
      const heldLog = this.stackedLogs.find((l) => l.id === this.grabbedLogId);
      if (heldLog && Math.abs(this.grabLogHitT) > 0.08) {
        const { cavityW, center, baseY } = this.getCavityMetrics();
        const { effLength } = this.getEffectiveDimensions(heldLog);
        const halfLen = clamp(cavityW * effLength * 0.5, 1.8, 16);
        const lever = -this.grabLogHitT * halfLen;
        const comDx = lever * Math.cos(this.grabLogAngle);
        const gravAlpha = comDx * 1.6;
        this.grabLogAngularVel = (this.grabLogAngularVel + gravAlpha * safeDt) * Math.exp(-3.8 * safeDt);
        this.grabLogAngle = clamp(this.grabLogAngle + this.grabLogAngularVel * safeDt, -0.78, 0.78);
        heldLog.slope = clamp(Math.tan(this.grabLogAngle) * halfLen * 2, -5.4, 5.4);
        const desiredMidX = this.pointerGridX + lever * Math.cos(this.grabLogAngle);
        const desiredMidY = this.pointerGridY + lever * Math.sin(this.grabLogAngle);
        const halfMargin = effLength * 0.46;
        heldLog.cx = lerp(heldLog.cx, clamp((desiredMidX - center) / cavityW, -0.45 + halfMargin, 0.45 - halfMargin), 0.25);
        heldLog.yFromBase = lerp(heldLog.yFromBase, clamp(baseY - desiredMidY, 0.9, Math.max(10, this.hearthY - 12)), 0.25);
        this.rebuildLogMask();
      }
    }

    // Monkey Hand decoration burning logic: any moved/held decoration inside active flames burns toward 0!
    if (this.fireLit && this.liveHeat > 0.20) {
      const boxes = this.decorRenderer.getHitBoxes(
        this.viewportW,
        this.viewportH,
        {
          gridW: this.gridW,
          gridH: this.gridH,
          sideWidth: this.sideWidth,
          hearthY: this.hearthY,
        },
        this.decorState,
        this.decorOffsets
      );

      for (const box of boxes) {
        const isBeingHeld = this.grabbedDecorId === box.id;
        const hasBeenMoved = Boolean(this.decorOffsets[box.id]);
        if (!isBeingHeld && !hasBeenMoved) continue;

        // Account for gravity-pivot swing so fire burns where the hanging body actually sits!
        let sampleCx = box.cx;
        let sampleCy = box.cy;
        const piv = this.decorPivots[box.id];
        if (piv && Math.abs(piv.angle) > 0.01) {
          const rx = -piv.localGrabNormX * this.viewportW;
          const ry = -piv.localGrabNormY * this.viewportH;
          const cos = Math.cos(piv.angle);
          const sin = Math.sin(piv.angle);
          sampleCx = (piv.pivotNormX * this.viewportW + rx * cos - ry * sin) / Math.max(1, this.viewportW);
          sampleCy = (piv.pivotNormY * this.viewportH + rx * sin + ry * cos) / Math.max(1, this.viewportH);
        }

        const dgx = clamp(Math.round(sampleCx * this.gridW), 0, this.gridW - 1);
        const dgy = clamp(Math.round(sampleCy * this.gridH), 0, this.gridH - 1);
        const decorLocalHeat = this.heat[dgy * this.gridW + dgx] || 0;
        const inFireCavity =
          dgx > this.sideWidth &&
          dgx < this.gridW - 1 - this.sideWidth &&
          dgy > 5 &&
          dgy < this.hearthY;

        if (inFireCavity && decorLocalHeat > 0.22) {
          const prevBurn = this.decorBurnProgress[box.id] ?? 0;
          const nextBurn = prevBurn + safeDt * (0.28 + decorLocalHeat * 0.26);
          this.decorBurnProgress[box.id] = nextBurn;

          if (Math.random() < safeDt * 10) {
            this.embers.emitBurst(dgx, dgy, 2, emberBounds);
            this.embers.emitPaperAsh(dgx, dgy - 1, 1, emberBounds);
          }
          if (Math.random() < safeDt * 4.0) {
            this.onStickFx?.('burn', clamp((sampleCx - 0.5) * 1.4, -0.8, 0.8));
          }

          if (nextBurn >= 1.0) {
            this.embers.emitBurst(dgx, dgy, 22, emberBounds);
            this.embers.emitPaperAsh(dgx, dgy, 14, emberBounds);
            this.flareBoost = clamp(this.flareBoost + 0.35, 0, 0.88);
            delete this.decorBurnProgress[box.id];
            delete this.decorPivots[box.id];
            const nextOffsets = { ...this.decorOffsets };
            delete nextOffsets[box.id];
            this.decorOffsets = nextOffsets;
            if (this.grabbedDecorId === box.id) {
              this.grabbedDecorId = null;
            }
            this.onDecorOffsetsChange?.(nextOffsets);
            this.onDecorBurned?.(box.id);
          }
        } else if (this.decorBurnProgress[box.id]) {
          this.decorBurnProgress[box.id] = Math.max(0, (this.decorBurnProgress[box.id] ?? 0) - safeDt * 0.08);
          if (this.decorBurnProgress[box.id] === 0) {
            delete this.decorBurnProgress[box.id];
          }
        }
      }
    }

    // Update unified hourly Chimney Visitors (accelerated by Roasting Streak & Goblin Lure!)
    const cellSize = Math.min(this.viewportW / Math.max(1, this.gridW), this.viewportH / Math.max(1, this.gridH));
    const catProwling = this.hearthCat.isProwlingThreat();
    const streakTier = getStreakTier(this.roastStreak);
    const visitorFx = this.visitors.update(
      safeDt,
      this.fireLit,
      this.liveHeat,
      this.viewportW,
      this.viewportH,
      cellSize,
      (nx, ny) => {
        const vx = clamp(Math.round(nx * this.gridW), 0, this.gridW - 1);
        const vy = clamp(Math.round(ny * this.gridH), 0, this.gridH - 1);
        const insideFirebox =
          vx > this.sideWidth &&
          vx < this.gridW - 1 - this.sideWidth &&
          vy > 5 &&
          vy < this.hearthY;
        return { heat: this.heat[vy * this.gridW + vx] || 0, insideFirebox };
      },
      catProwling,
      streakTier.speedMult
    );

    // If the unpetted prowling fat cat spotted a goblin/creature, trigger its giant shadow behind the fire!
    if (visitorFx.catScaredVisitor) {
      const scared = visitorFx.catScaredVisitor;
      this.hearthCat.triggerShadowAmbush(scared.xNorm, scared.yNorm, scared.id === 'rolf');
      this.onCatAudio?.('hiss', scared.pan);
      this.flareBoost = clamp(this.flareBoost + 0.16, 0, 0.92);
      const sx = clamp(Math.round(scared.xNorm * this.gridW), 2, this.gridW - 3);
      const sy = clamp(Math.round(scared.yNorm * this.gridH), 3, this.hearthY - 2);
      this.embers.emitBurst(sx, sy, 10, emberBounds, [255, 166, 72]);
    }

    // Update the really fat hearth cat (zoom-in snatch, spring chasing, wand play, favor & rare gifts!)
    const snatchCandidate = catProwling ? this.drops.getSnatchableDrop(1.8, 3.8) : null;
    const wandTip = this.poker.getWandFeatherNorm();
    const catRes = this.hearthCat.update(
      safeDt,
      snatchCandidate
        ? {
            id: snatchCandidate.id,
            kind: snatchCandidate.kind,
            xNorm: snatchCandidate.xNorm,
            yNorm: snatchCandidate.yNorm,
          }
        : null,
      (id) => this.drops.isDropStillStealable(id),
      { active: wandTip.active, xNorm: wandTip.x, yNorm: wandTip.y }
    );
    if (catRes.snatchedDropId !== null) {
      this.drops.stealDropById(catRes.snatchedDropId);
    }
    if (catRes.favorDelta > 0) {
      this.onCatFavorGain?.(catRes.favorDelta);
    }
    if (catRes.giftDrop) {
      this.onCatGiftReceived?.(catRes.giftDrop);
      this.drops.addCallout(
        catRes.giftDrop === 'golden_coal'
          ? 'CAT GIFT: GOLDEN COAL!'
          : catRes.giftDrop === 'double_drop_charm'
          ? 'CAT GIFT: 2X DROP CHARM!'
          : 'CAT GIFT: GOBLIN LURE!',
        0.5,
        0.64,
        '#ffe866'
      );
    }
    for (const ev of catRes.audioEvents) {
      this.onCatAudio?.(ev.type, ev.pan);
    }
    if (catRes.callout) {
      this.drops.addCallout(
        catRes.callout.text,
        catRes.callout.xNorm,
        catRes.callout.yNorm,
        catRes.callout.color
      );
    }

    if (visitorFx.flareBoost > 0) {
      this.flareBoost = clamp(this.flareBoost + visitorFx.flareBoost, 0, 0.96);
    }
    for (const burst of visitorFx.sparkBursts) {
      const bx = clamp(Math.round(burst.normX * this.gridW), 2, this.gridW - 3);
      const by = clamp(Math.round(burst.normY * this.gridH), 3, this.hearthY - 2);
      if (burst.color && burst.count <= 12) {
        this.embers.emitMagicSparkles(bx, by, burst.count, emberBounds, burst.color);
      } else {
        this.embers.emitBurst(bx, by, burst.count, emberBounds, burst.color);
      }
    }
    for (const ash of visitorFx.ashBursts) {
      const ax = clamp(Math.round(ash.normX * this.gridW), 2, this.gridW - 3);
      const ay = clamp(Math.round(ash.normY * this.gridH), 3, this.hearthY - 2);
      this.embers.emitPaperAsh(ax, ay, ash.count, emberBounds);
    }
    for (const ev of visitorFx.audioEvents) {
      this.onVisitorAudio?.(ev.type, ev.pan);
    }
    if (visitorFx.spawnedNowMs !== null) {
      this.onVisitorSpawned?.(visitorFx.spawnedNowMs);
    }
    if (visitorFx.pinnedChanged !== null) {
      this.onPinnedVisitorsChange?.(visitorFx.pinnedChanged);
    }
    if (visitorFx.santaDroppedCoal !== null) {
      this.drops.spawnDrop(
        visitorFx.santaDroppedCoal.kind,
        visitorFx.santaDroppedCoal.xNorm,
        visitorFx.santaDroppedCoal.yNorm
      );
    }
    if (visitorFx.dubbiDroppedBag !== null) {
      this.drops.spawnDrop('bag', visitorFx.dubbiDroppedBag.xNorm, visitorFx.dubbiDroppedBag.yNorm);
    }
    if (visitorFx.roamerDroppedFood !== null) {
      const foodPick = SMILE_FOOD_IDS[Math.floor(Math.random() * SMILE_FOOD_IDS.length)];
      this.drops.spawnDrop(foodPick, visitorFx.roamerDroppedFood.xNorm, visitorFx.roamerDroppedFood.yNorm);
    }
    if (visitorFx.burnedVisitorId !== null) {
      const burnedId = visitorFx.burnedVisitorId;
      this.onVisitorBurned?.(burnedId);

      // Categorized drop hierarchy on roasting:
      // - Rolf goblin: 1-in-10 chance to drop The ONE Ring (else 1/2 chance roastable food)
      // - Dubbi house elf: drops bags / Xmas stockings!
      // - Oswald, Phatto, Crispy, Sizzle: drop roastable food items!
      if (burnedId === 'rolf') {
        if (Math.random() < 0.1) {
          this.drops.spawnDrop('one_ring', 0.5, 0.42);
        } else if (Math.random() < 0.5) {
          const foodPick = SMILE_FOOD_IDS[Math.floor(Math.random() * SMILE_FOOD_IDS.length)];
          this.drops.spawnDrop(foodPick, 0.5, 0.4);
        }
      } else if (burnedId === 'dubbi' && Math.random() < 0.75) {
        this.drops.spawnDrop('bag', 0.5, 0.4);
      } else if (Math.random() < 0.7) {
        const foodPick = SMILE_FOOD_IDS[Math.floor(Math.random() * SMILE_FOOD_IDS.length)];
        this.drops.spawnDrop(foodPick, 0.5, 0.4);
      }
    }

    // Update falling & hearth collectible items (1/2 periodic drop roll + Double-Drop Charm!)
    const dropFx = this.drops.update(
      safeDt,
      this.unlockedRegularConsumables,
      this.depletedRegularConsumables,
      this.viewportW,
      this.viewportH,
      this.doubleDropActive
    );
    for (const landed of dropFx.landed) {
      this.onDropEvent?.({ type: 'landed', kind: landed.kind, pan: landed.pan });
    }
    for (const burned of dropFx.burned) {
      const bx = clamp(Math.round(burned.normX * this.gridW), 2, this.gridW - 3);
      const by = clamp(Math.round(burned.normY * this.gridH), 3, this.hearthY - 2);
      this.embers.emitBurst(bx, by, 14, emberBounds);
      this.embers.emitPaperAsh(bx, by, 8, emberBounds);
      this.flareBoost = clamp(this.flareBoost + 0.14, 0, 0.85);
      if (burned.kind === 'voodoo') {
        this.embers.emitMagicSparkles(bx, by, 14, emberBounds, [224, 110, 255]);
        this.onVoodooGhost?.(burned.pan);
      }
      this.onDropEvent?.({ type: 'burned', kind: burned.kind, pan: burned.pan });
    }
    for (const burst of dropFx.sparkBursts) {
      const bx = clamp(Math.round(burst.normX * this.gridW), 2, this.gridW - 3);
      const by = clamp(Math.round(burst.normY * this.gridH), 3, this.hearthY - 2);
      this.embers.emitMagicSparkles(bx, by, burst.count, emberBounds, burst.color ?? [255, 214, 72]);
    }

    this.computeLightMap();
    return this.getStats();
  }

  private stepPhysics(dt: number): void {
    this.simTime += dt;
    const w = this.gridW;
    const cavityLeft = this.sideWidth + 1;
    const cavityRight = w - this.sideWidth - 2;

    // When the fireplace is turned OFF, rapidly cool all heat cells to 0
    if (!this.fireLit) {
      for (let i = 0; i < this.heat.length; i++) {
        this.heat[i] = Math.max(0, this.heat[i] - dt * 2.8);
      }
      this.proceduralFlames.coolDown(dt);
      this.liveHeat = lerp(this.liveHeat, 0, clamp(dt * 4.5, 0, 1));
      return;
    }

    const ringPower = this.poker.getOneRingPower();
    const ringTip = this.poker.getNormalizedTip();
    const ringGX = clamp(ringTip.x * w, cavityLeft + 1, cavityRight - 1);
    const ringGY = clamp(ringTip.y * this.gridH, 4, this.hearthY - 2);

    // One Ring makes the fire burn noticeably hotter; wood profiles also shape flame intensity!
    const effectiveFuel = clamp(
      this.fuel * this.activeHeatMult + this.flareBoost * 0.55 + ringPower * 0.36,
      0.2,
      1.35
    );

    const avgHeat = this.proceduralFlames.step(this.heat, {
      dt,
      simTime: this.simTime,
      effectiveFuel,
      cavityLeft,
      cavityRight,
      hearthY: this.hearthY,
      logMask: this.logMask,
      ringPower,
      ringGX,
      ringGY,
      technique: this.flameTechnique,
      brightnessMult: this.activeBrightnessMult,
      coalFraction: this.coalFraction,
    });

    this.liveHeat = lerp(this.liveHeat, avgHeat, 0.14);
  }

  private computeLightMap(): void {
    const w = this.gridW;
    const h = this.gridH;
    const radX = 7;
    const radY = 6;
    // Coal releases intense radiant heat while emitting far less visible room light!
    const roomLightScale = clamp(lerp(1.0, this.activeBrightnessMult * 1.15, this.coalFraction), 0.36, 1.15);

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
        this.lightMap[y * w + x] = clamp((sum / cnt) * 1.85 * roomLightScale, 0, 1);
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
    const ringPower = this.poker.getOneRingPower();
    const roomDarkMult = 1 - ringPower * 0.72;
    const fireOffDim = this.fireLit ? 1.0 : 0.42;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const pIdx = idx * 4;
        const light = clamp(this.lightMap[idx] * globalFlicker * (1 - ringPower * 0.45), 0, 1);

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

          // Cast the giant looming fat cat shadow onto the back brick wall BEHIND the dancing fire!
          if (this.hearthCat.isShadowActive()) {
            const catShadow = this.hearthCat.sampleBackWallShadow(xNorm, y / Math.max(1, h - 1));
            if (catShadow > 0.01) {
              const shadowMult = 1 - catShadow * 0.88;
              r *= shadowMult;
              g *= shadowMult;
              b *= shadowMult;
            }
          }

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
            } else if (logMat === 8) {
              // Crisp flaky grey-white spent wood ash (ash_third) subtly catching ambient firelight
              const ashGrain = 0.78 + hash2(x * 13, y * 17) * 0.44;
              const flake = ((x + y * 2) % 3 === 0) ? 1.12 : 0.92;
              const baseAsh = 148 * ashGrain * flake;
              const ambientWarm = clamp(light * 0.24, 0, 0.26);
              r = baseAsh + ambientWarm * (isClassic ? 58 : themeLight[0] * 0.28);
              g = baseAsh * 0.97 + ambientWarm * (isClassic ? 32 : themeLight[1] * 0.26);
              b = baseAsh * 0.98 + ambientWarm * (isClassic ? 24 : themeLight[2] * 0.28);
            } else if (logMat === 9) {
              // Active flaming thirds fracture seam & fire-engulfed wood thirds
              const flameHeat = clamp(0.72 + coalIntensity * 0.32 + emberNoise * 0.22, 0.62, 1.06);
              const [fr, fg, fb] = sampleFireColor(flameHeat, this.magicTheme, this.simTime, xNorm);
              r = fr;
              g = fg;
              b = fb;
              bData[pIdx] = clamp(fr * 0.82, 0, 255);
              bData[pIdx + 1] = clamp(fg * 0.72, 0, 255);
              bData[pIdx + 2] = clamp(fb * (isClassic ? 0.32 : 0.76), 0, 255);
              bData[pIdx + 3] = 255;
            } else if (logMat === 10) {
              // Faceted jet-black anthracite coal chunk glowing with deep cherry-crimson internal heat (dim, very hot)
              const glint = hash2(x * 19, y * 23) > 0.8 ? 1.55 : 1.0;
              const coalRim = clamp(light * 0.28 + cellHeat * 0.22, 0, 0.55);
              const cherryVein = this.fireLit && emberNoise > 0.62 ? (emberNoise - 0.62) * 2.2 : 0;
              r = (16 * glint + coalRim * 36 + cherryVein * 145) * tex;
              g = (14 * glint + coalRim * 12 + cherryVein * 28) * tex;
              b = (19 * glint + coalRim * 9 + cherryVein * 10) * tex;
            } else if (logMat === 11) {
              // Radiant Golden Coal gifted by the fat cat!
              const pulse = 0.82 + 0.18 * Math.sin(this.simTime * 5 + x * 0.6);
              r = 255 * pulse;
              g = (196 + emberNoise * 42) * pulse;
              b = (48 + emberNoise * 36) * pulse;
              bData[pIdx] = 255;
              bData[pIdx + 1] = 200;
              bData[pIdx + 2] = 64;
              bData[pIdx + 3] = 255;
            }

            if (!this.fireLit && (logMat === 1 || logMat === 6 || logMat === 9)) {
              // Cooled dark charcoal when fire is turned OFF
              r = 24 * tex;
              g = 18 * tex;
              b = 20 * tex;
              bData[pIdx] = 0;
              bData[pIdx + 1] = 0;
              bData[pIdx + 2] = 0;
              bData[pIdx + 3] = 0;
            } else if (logMat !== 1 && logMat !== 8 && logMat !== 9 && cellHeat > 0.90) {
              const [fr, fg, fb] = sampleFireColor(cellHeat, this.magicTheme, this.simTime, xNorm);
              const lick = clamp((cellHeat - 0.90) * 3.8, 0, 0.52);
              r = lerp(r, fr, lick);
              g = lerp(g, fg, lick);
              b = lerp(b, fb, lick);
            }
          }
        }

        // Apply ambient room dimming when fire is OFF, or dramatic high-contrast Shadow World darkening for The ONE Ring!
        const isWallOrFloor = y >= this.hearthY || x <= this.sideWidth || x >= w - 1 - this.sideWidth;
        if (isWallOrFloor) {
          r *= roomDarkMult * fireOffDim;
          g *= roomDarkMult * fireOffDim;
          b *= roomDarkMult * fireOffDim;
        } else if (!this.fireLit) {
          r *= 0.65;
          g *= 0.65;
          b *= 0.72;
        }

        if (ringPower > 0.02) {
          // Crush shadows deeply while making bright fiery highlights blaze sharper (high contrast!)
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          const contrastScale = lum < 0.38
            ? 1 - ringPower * (0.68 * (1 - lum / 0.38))
            : 1 + ringPower * (0.36 * ((lum - 0.38) / 0.62));
          r *= contrastScale;
          g *= contrastScale * (1 - ringPower * 0.08);
          b *= contrastScale * (1 - ringPower * 0.16);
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
          } else if (kind === 'golden_coal') {
            lr = 250; lg = 202; lb = 58;
          } else if (kind === 'coal') {
            lr = 28; lg = 26; lb = 32;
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

    // Pass 2: Minimal, tight core radiance (dimmed cleanly for slow, high-heat coal beds!)
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.globalCompositeOperation = 'screen';
    const blurPx = Math.max(4, Math.round(Math.min(displayW, displayH) * 0.01));
    ctx.filter = `blur(${blurPx}px)`;
    const coalBloomScale = lerp(1.0, 0.36, this.coalFraction);
    ctx.globalAlpha = clamp((0.08 + this.liveHeat * 0.08) * coalBloomScale, 0.03, 0.16);
    ctx.drawImage(this.bloomCanvas, 0, 0, displayW, displayH);
    ctx.restore();

    const cellSize = Math.min(displayW / this.gridW, displayH / this.gridH);

    // Pass 3: Unlockable seasonal & fun pixel hearth decorations (with gravity-pivot from grab origin & burn FX)
    const decorPivotTransforms: Partial<Record<DecorItemId, DecorPivotTransform>> = {};
    for (const id of Object.keys(this.decorPivots) as DecorItemId[]) {
      const piv = this.decorPivots[id];
      if (piv) {
        decorPivotTransforms[id] = {
          pivotX: piv.pivotNormX * displayW,
          pivotY: piv.pivotNormY * displayH,
          angle: piv.angle,
        };
      }
    }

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
      this.decorOffsets,
      this.decorBurnProgress,
      this.grabbedDecorId,
      this.simTime,
      this.liveHeat,
      ringPower,
      decorPivotTransforms,
      this.sackItemCount,
      this.drops.isDraggingDrop(),
      this.extraBags,
      this.smileCount >= SMILES_FOR_GRAND_MANTEL
    );

    // Pass 4: Chimney Visitors (Dec 25 Santa, or Dubbi/Rolf/Oswald/Phatto/Crispy/Sizzle — roaming, grabbed, or pinned!)
    this.visitors.render(ctx, displayW, displayH, cellSize, ringPower);

    // Pass 4.5: Falling & Hearth-Collectible Items (click to collect or drag into Xmas Stocking / Burlap Sack!)
    this.drops.render(ctx, displayW, displayH, cellSize);

    // Pass 5: Rising glowing embers, micro-sparks, magic sparkles & burnt paper ash
    this.embers.render(ctx, displayW, displayH, this.getEmberBounds(), this.magicTheme);

    // Pass 6: Pixelated iron fire poker, Monkey Hand, or roasting-stick item
    this.poker.render(ctx, displayW, displayH, cellSize, this.liveHeat, themeLight);

    // Pass 6.5: Enormous fat hearth cat (bottom shark-fin tail, chunky back asking for rubs, fast snatching paw, lap petting!)
    this.hearthCat.render(ctx, displayW, displayH, cellSize, this.liveHeat, ringPower);

    // Pass 7: Warm corner vignette — plunges dramatically darker & tighter around The ONE Ring!
    const tipNorm = this.poker.getNormalizedTip();
    const cx = ringPower > 0.05 ? lerp(displayW * 0.5, tipNorm.x * displayW, ringPower * 0.85) : displayW * 0.5;
    const cy = ringPower > 0.05 ? lerp(displayH * 0.62, tipNorm.y * displayH, ringPower * 0.85) : displayH * 0.62;
    const outerR = Math.hypot(displayW, displayH) * lerp(0.65, 0.52, ringPower);
    const innerR = outerR * lerp(0.38, 0.14, ringPower);
    const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, `rgba(4, 1, 5, ${(0.45 + ringPower * 0.48 + (this.fireLit ? 0 : 0.22)).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, displayW, displayH);
  }
}
