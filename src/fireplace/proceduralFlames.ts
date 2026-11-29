/**
 * Multi-technique Procedural Flame Animation Engine for Feu Follet.
 * Replicates organic fire chaos without heavy Navier-Stokes fluid solvers using six
 * classic procedural techniques (selectable individually or blended in Hybrid mode):
 *
 * 1. Noise Texture Distortion: Triangle + semicircle droplet SDF displaced by 4D Simplex
 *    noise (W = time) with distortion amplitude scaling upward along flame height.
 * 2. Layered Color Proportions: Nested inner flame layers generated from the same
 *    triangle-and-semicircle base while clamping width, height, and mask bounds inside
 *    each enclosing outer layer to preserve hierarchy and proportion.
 * 3. Pixelation & UV Scrolling: Tileable Voronoi cell grid quantization paired with an
 *    upward-scrolling static fire texture masked cleanly inside the animated silhouette.
 * 4. Cylindrical Wrapping: 2D animated flame layers mapped onto a 3D cylinder (front &
 *    translucent back faces) with helical barber-pole rotational offset.
 * 5. Cellular Automaton Particles: Lightweight CPU cellular automaton grid coupled with
 *    ~240 custom-velocity/curl-path particles emitted from active logs & ember seams.
 * 6. Nesting Distortion Effects: Chained multi-pass pipeline (Particle Emitter ->
 *    Grow Edges dilation -> Temporal Echo -> Double Roughen Edges) merging discrete
 *    elements into continuous undulating flames.
 */

export type FlameTechniqueId =
  | 'hybrid'
  | 'noise_droplet'
  | 'layered_bounds'
  | 'voronoi_scroll'
  | 'cylinder_wrap'
  | 'ca_particles'
  | 'nested_fx';

export interface FlameTechniqueMeta {
  id: FlameTechniqueId;
  label: string;
  shortLabel: string;
  spec: string;
}

export const FLAME_TECHNIQUE_IDS: FlameTechniqueId[] = [
  'hybrid',
  'noise_droplet',
  'layered_bounds',
  'voronoi_scroll',
  'cylinder_wrap',
  'ca_particles',
  'nested_fx',
];

export const FLAME_TECHNIQUE_CATALOG: Record<FlameTechniqueId, FlameTechniqueMeta> = {
  hybrid: {
    id: 'hybrid',
    label: 'ALL 6 COMPOSITE',
    shortLabel: 'COMPOSITE',
    spec: '4D DROPLETS + CLAMPED LAYERS + VORONOI SCROLL + CYLINDER + CA + NESTED FX',
  },
  noise_droplet: {
    id: 'noise_droplet',
    label: '4D NOISE DROPLET',
    shortLabel: '4D NOISE',
    spec: 'TRIANGLE+SEMICIRCLE QUAD SILHOUETTE · 4D SIMPLEX (W=TIME) · HEIGHT-SCALED WARP',
  },
  layered_bounds: {
    id: 'layered_bounds',
    label: 'LAYERED BOUNDS',
    shortLabel: 'LAYERS',
    spec: '4 NESTED DROPLET LAYERS · INNER WIDTH & HEIGHT STRICTLY CLAMPED TO OUTER LAYER',
  },
  voronoi_scroll: {
    id: 'voronoi_scroll',
    label: 'VORONOI + UV SCROLL',
    shortLabel: 'VORONOI',
    spec: 'VORONOI PIXEL-GRID CELLS + UPWARD-SCROLLING STATIC FIRE TEXTURE IN SILHOUETTE',
  },
  cylinder_wrap: {
    id: 'cylinder_wrap',
    label: 'CYLINDER WRAP',
    shortLabel: 'CYLINDER',
    spec: '2D FLAME LAYERS WRAPPED ON 3D CYLINDER · BARBER-POLE HELICAL ROTATION',
  },
  ca_particles: {
    id: 'ca_particles',
    label: 'CA PARTICLES',
    shortLabel: 'CA SWARM',
    spec: 'CPU CELLULAR AUTOMATON + 240 CUSTOM VELOCITY & CURL-PATH PARTICLES',
  },
  nested_fx: {
    id: 'nested_fx',
    label: 'NESTED FX CHAIN',
    shortLabel: 'NESTED FX',
    spec: 'EMITTER -> GROW EDGES -> TEMPORAL ECHO -> 2x ROUGHEN EDGES COMPOSITE',
  },
};

export interface FlameStepParams {
  dt: number;
  simTime: number;
  effectiveFuel: number;
  cavityLeft: number;
  cavityRight: number;
  hearthY: number;
  logMask: Uint8Array;
  ringPower: number;
  ringGX: number;
  ringGY: number;
  technique: FlameTechniqueId;
  brightnessMult?: number;
  coalFraction?: number;
}

interface PlumeAnchor {
  baseOffset: number; // -0.4..0.4 of cavity half-width
  phase: number;
  freq: number;
  widthScale: number;
  heightScale: number;
  zSlice: number;
}

interface CAParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  heat: number;
  radius: number;
  curlPhase: number;
  curlFreq: number;
  curlAmp: number;
}

interface NestedParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  heat: number;
  wobblePhase: number;
}

interface ImpulseEvent {
  gx: number;
  gy: number;
  radius: number;
  strength: number;
  ttl: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// ---------------------------------------------------------------------------
// Fast 4D Simplex Noise (Gustavson / Perlin 5-corner simplex in 4D; W = time)
// ---------------------------------------------------------------------------
const F4 = (Math.sqrt(5) - 1) / 4;
const G4 = (5 - Math.sqrt(5)) / 20;

const GRAD4: ReadonlyArray<[number, number, number, number]> = [
  [0, 1, 1, 1], [0, 1, 1, -1], [0, 1, -1, 1], [0, 1, -1, -1],
  [0, -1, 1, 1], [0, -1, 1, -1], [0, -1, -1, 1], [0, -1, -1, -1],
  [1, 0, 1, 1], [1, 0, 1, -1], [1, 0, -1, 1], [1, 0, -1, -1],
  [-1, 0, 1, 1], [-1, 0, 1, -1], [-1, 0, -1, 1], [-1, 0, -1, -1],
  [1, 1, 0, 1], [1, 1, 0, -1], [1, -1, 0, 1], [1, -1, 0, -1],
  [-1, 1, 0, 1], [-1, 1, 0, -1], [-1, -1, 0, 1], [-1, -1, 0, -1],
  [1, 1, 1, 0], [1, 1, -1, 0], [1, -1, 1, 0], [1, -1, -1, 0],
  [-1, 1, 1, 0], [-1, 1, -1, 0], [-1, -1, 1, 0], [-1, -1, -1, 0],
];

const PERM = new Uint8Array(512);
const PERM_MOD32 = new Uint8Array(512);
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 0x9e3779b9;
  for (let i = 255; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) {
    PERM[i] = p[i & 255];
    PERM_MOD32[i] = PERM[i] & 31;
  }
})();

/**
 * Evaluates true 4D Simplex Noise in [-1, 1] where the W coordinate maps directly to time.
 */
export function simplex4D(x: number, y: number, z: number, w: number): number {
  const s = (x + y + z + w) * F4;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const k = Math.floor(z + s);
  const l = Math.floor(w + s);
  const t = (i + j + k + l) * G4;

  const x0 = x - (i - t);
  const y0 = y - (j - t);
  const z0 = z - (k - t);
  const w0 = w - (l - t);

  // Determine simplex traversal order by ranking coordinates
  let rankx = 0;
  let ranky = 0;
  let rankz = 0;
  let rankw = 0;
  if (x0 > y0) rankx++; else ranky++;
  if (x0 > z0) rankx++; else rankz++;
  if (x0 > w0) rankx++; else rankw++;
  if (y0 > z0) ranky++; else rankz++;
  if (y0 > w0) ranky++; else rankw++;
  if (z0 > w0) rankz++; else rankw++;

  const i1 = rankx >= 3 ? 1 : 0;
  const j1 = ranky >= 3 ? 1 : 0;
  const k1 = rankz >= 3 ? 1 : 0;
  const l1 = rankw >= 3 ? 1 : 0;

  const i2 = rankx >= 2 ? 1 : 0;
  const j2 = ranky >= 2 ? 1 : 0;
  const k2 = rankz >= 2 ? 1 : 0;
  const l2 = rankw >= 2 ? 1 : 0;

  const i3 = rankx >= 1 ? 1 : 0;
  const j3 = ranky >= 1 ? 1 : 0;
  const k3 = rankz >= 1 ? 1 : 0;
  const l3 = rankw >= 1 ? 1 : 0;

  const x1 = x0 - i1 + G4;
  const y1 = y0 - j1 + G4;
  const z1 = z0 - k1 + G4;
  const w1 = w0 - l1 + G4;

  const x2 = x0 - i2 + 2 * G4;
  const y2 = y0 - j2 + 2 * G4;
  const z2 = z0 - k2 + 2 * G4;
  const w2 = w0 - l2 + 2 * G4;

  const x3 = x0 - i3 + 3 * G4;
  const y3 = y0 - j3 + 3 * G4;
  const z3 = z0 - k3 + 3 * G4;
  const w3 = w0 - l3 + 3 * G4;

  const x4 = x0 - 1 + 4 * G4;
  const y4 = y0 - 1 + 4 * G4;
  const z4 = z0 - 1 + 4 * G4;
  const w4 = w0 - 1 + 4 * G4;

  const ii = i & 255;
  const jj = j & 255;
  const kk = k & 255;
  const ll = l & 255;

  let n0 = 0;
  let n1 = 0;
  let n2 = 0;
  let n3 = 0;
  let n4 = 0;

  let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0 - w0 * w0;
  if (t0 > 0) {
    const g = GRAD4[PERM_MOD32[ii + PERM[jj + PERM[kk + PERM[ll]]]]];
    t0 *= t0;
    n0 = t0 * t0 * (g[0] * x0 + g[1] * y0 + g[2] * z0 + g[3] * w0);
  }

  let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1 - w1 * w1;
  if (t1 > 0) {
    const g = GRAD4[PERM_MOD32[ii + i1 + PERM[jj + j1 + PERM[kk + k1 + PERM[ll + l1]]]]];
    t1 *= t1;
    n1 = t1 * t1 * (g[0] * x1 + g[1] * y1 + g[2] * z1 + g[3] * w1);
  }

  let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2 - w2 * w2;
  if (t2 > 0) {
    const g = GRAD4[PERM_MOD32[ii + i2 + PERM[jj + j2 + PERM[kk + k2 + PERM[ll + l2]]]]];
    t2 *= t2;
    n2 = t2 * t2 * (g[0] * x2 + g[1] * y2 + g[2] * z2 + g[3] * w2);
  }

  let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3 - w3 * w3;
  if (t3 > 0) {
    const g = GRAD4[PERM_MOD32[ii + i3 + PERM[jj + j3 + PERM[kk + k3 + PERM[ll + l3]]]]];
    t3 *= t3;
    n3 = t3 * t3 * (g[0] * x3 + g[1] * y3 + g[2] * z3 + g[3] * w3);
  }

  let t4 = 0.6 - x4 * x4 - y4 * y4 - z4 * z4 - w4 * w4;
  if (t4 > 0) {
    const g = GRAD4[PERM_MOD32[ii + 1 + PERM[jj + 1 + PERM[kk + 1 + PERM[ll + 1]]]]];
    t4 *= t4;
    n4 = t4 * t4 * (g[0] * x4 + g[1] * y4 + g[2] * z4 + g[3] * w4);
  }

  return clamp(27.0 * (n0 + n1 + n2 + n3 + n4), -1, 1);
}

/**
 * Signed distance field of a mathematical flame droplet constructed from:
 * - A lower semicircle of radius `radius` centered at (0, 0) for dy >= 0
 * - An upper isosceles triangle rising from (-radius, 0)..(+radius, 0) to apex (0, -height) for dy < 0
 * Returns <= 0 inside the droplet silhouette, > 0 outside.
 */
function dropletSDF(dx: number, dy: number, radius: number, height: number): number {
  const safeR = Math.max(0.5, radius);
  const safeH = Math.max(1.0, height);
  const ax = Math.abs(dx);

  if (dy >= 0) {
    // Semicircle base
    return Math.hypot(ax, dy) - safeR;
  }

  // Upper triangle portion (dy < 0 means upward toward tip at y = -safeH)
  const up = -dy;
  if (up >= safeH) {
    return Math.hypot(ax, up - safeH);
  }

  const halfWAtY = safeR * (1 - up / safeH);
  const invLen = 1 / Math.hypot(safeH, safeR);
  // Exact signed distance to the slanted triangle leg
  return (ax - halfWAtY) * safeH * invLen;
}

// ---------------------------------------------------------------------------
// Precomputed Tileable Voronoi Cell Grid + Upward-Scrolling Static Fire Texture
// ---------------------------------------------------------------------------
const TEX_SIZE = 64;

interface StaticTextureBank {
  fireTex: Float32Array;       // 64x64 seamless tileable static fire texture
  voronoiCellU: Float32Array;  // 64x64 quantized cell center U in [0, 1)
  voronoiCellV: Float32Array;  // 64x64 quantized cell center V in [0, 1)
  voronoiEdge: Float32Array;   // 64x64 cell border factor (0 = seam, 1 = cell core)
}

function createStaticTextureBank(): StaticTextureBank {
  const total = TEX_SIZE * TEX_SIZE;
  const fireTex = new Float32Array(total);
  const voronoiCellU = new Float32Array(total);
  const voronoiCellV = new Float32Array(total);
  const voronoiEdge = new Float32Array(total);

  // 1. Tileable 2D static fire texture using 4D torus projection into simplex4D (perfect seamless wrapping!)
  const twoPi = Math.PI * 2;
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    const av = v * twoPi;
    const cy = Math.cos(av);
    const sy = Math.sin(av);
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const au = u * twoPi;
      const cx = Math.cos(au);
      const sx = Math.sin(au);

      // Multi-octave seamless ridged flame texture stretched vertically for flame streaks
      const n1 = simplex4D(cx * 1.45, sx * 1.45, cy * 0.95, sy * 0.95);
      const n2 = simplex4D(cx * 3.1 + 5.2, sx * 3.1 - 2.1, cy * 1.9 + 1.4, sy * 1.9 + 3.7);
      const ridge = 1 - Math.abs(n1);
      const detail = 0.5 + 0.5 * n2;
      const streaks = 0.5 + 0.5 * Math.sin(u * twoPi * 5 + n1 * 2.4);
      fireTex[y * TEX_SIZE + x] = clamp(ridge * 0.56 + detail * 0.28 + streaks * 0.24, 0, 1);
    }
  }

  // 2. Tileable Voronoi cellular pixel-grid pattern (12 x 9 jittered feature points wrapped toroidally)
  const cols = 12;
  const rows = 9;
  const siteU = new Float32Array(cols * rows);
  const siteV = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const jx = 0.18 + hash2(c * 17 + 3, r * 31 + 7) * 0.64;
      const jy = 0.18 + hash2(c * 29 + 11, r * 13 + 19) * 0.64;
      siteU[idx] = (c + jx) / cols;
      siteV[idx] = (r + jy) / rows;
    }
  }

  for (let y = 0; y < TEX_SIZE; y++) {
    const v = (y + 0.5) / TEX_SIZE;
    const baseR = Math.floor(v * rows);
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = (x + 0.5) / TEX_SIZE;
      const baseC = Math.floor(u * cols);

      let bestD1 = 999;
      let bestD2 = 999;
      let bestU = u;
      let bestV = v;

      for (let dr = -1; dr <= 1; dr++) {
        const rr = ((baseR + dr) % rows + rows) % rows;
        for (let dc = -1; dc <= 1; dc++) {
          const cc = ((baseC + dc) % cols + cols) % cols;
          const sIdx = rr * cols + cc;
          let du = siteU[sIdx] - u;
          let dv = siteV[sIdx] - v;
          // Toroidal shortest distance wrap
          if (du > 0.5) du -= 1;
          else if (du < -0.5) du += 1;
          if (dv > 0.5) dv -= 1;
          else if (dv < -0.5) dv += 1;

          const d = Math.hypot(du * cols, dv * rows);
          if (d < bestD1) {
            bestD2 = bestD1;
            bestD1 = d;
            bestU = siteU[sIdx];
            bestV = siteV[sIdx];
          } else if (d < bestD2) {
            bestD2 = d;
          }
        }
      }

      const outIdx = y * TEX_SIZE + x;
      voronoiCellU[outIdx] = bestU;
      voronoiCellV[outIdx] = bestV;
      voronoiEdge[outIdx] = clamp((bestD2 - bestD1) * 2.4, 0, 1);
    }
  }

  return { fireTex, voronoiCellU, voronoiCellV, voronoiEdge };
}

export class ProceduralFlameEngine {
  private gridW = 74;
  private gridH = 42;

  private textures: StaticTextureBank;

  // Technique 5: Cellular Automaton + ~240 custom-path particles
  private caGrid!: Float32Array;
  private caNext!: Float32Array;
  private caParticles: CAParticle[] = [];
  private readonly maxCAParticles = 240;

  // Technique 6: Nested FX chained compositing buffers
  private emitBuf!: Float32Array;
  private growBuf!: Float32Array;
  private echoBuf!: Float32Array;
  private roughBufA!: Float32Array;
  private roughBufB!: Float32Array;
  private nestedParticles: NestedParticle[] = [];
  private readonly maxNestedParticles = 165;

  // Scratch buffers for hybrid blending
  private scratchA!: Float32Array;
  private scratchB!: Float32Array;
  private scratchC!: Float32Array;

  // Log-derived dynamic emitter column heights (base Y of top burning wood surface per x)
  private columnBaseY!: Float32Array;
  private columnBoost!: Float32Array;

  // Interactive poker / log-drop / paper flare impulses
  private impulses: ImpulseEvent[] = [];

  // Multi-plume anchors along the log bed
  private plumes: PlumeAnchor[] = [
    { baseOffset: -0.58, phase: 0.4,  freq: 1.18, widthScale: 0.72, heightScale: 0.74, zSlice: 0.5 },
    { baseOffset: -0.28, phase: 2.05, freq: 0.94, widthScale: 0.96, heightScale: 0.94, zSlice: 1.9 },
    { baseOffset:  0.02, phase: 3.9,  freq: 1.08, widthScale: 1.14, heightScale: 1.08, zSlice: 3.3 },
    { baseOffset:  0.30, phase: 1.35, freq: 0.89, widthScale: 0.98, heightScale: 0.96, zSlice: 4.7 },
    { baseOffset:  0.58, phase: 5.1,  freq: 1.24, widthScale: 0.74, heightScale: 0.76, zSlice: 6.1 },
  ];

  constructor(gridW = 74, gridH = 42) {
    this.textures = createStaticTextureBank();
    this.resize(gridW, gridH);
  }

  public resize(gridW: number, gridH: number): void {
    this.gridW = gridW;
    this.gridH = gridH;
    const total = gridW * gridH;

    this.caGrid = new Float32Array(total);
    this.caNext = new Float32Array(total);

    this.emitBuf = new Float32Array(total);
    this.growBuf = new Float32Array(total);
    this.echoBuf = new Float32Array(total);
    this.roughBufA = new Float32Array(total);
    this.roughBufB = new Float32Array(total);

    this.scratchA = new Float32Array(total);
    this.scratchB = new Float32Array(total);
    this.scratchC = new Float32Array(total);

    this.columnBaseY = new Float32Array(gridW);
    this.columnBoost = new Float32Array(gridW);

    this.caParticles.length = 0;
    this.nestedParticles.length = 0;
    this.impulses.length = 0;
  }

  /**
   * Injects a localized interactive burst (from poker stoke, log landing, or burning paper)
   * directly into the CA particles, Nested FX emitter, and flame distortion field.
   */
  public injectImpulse(gx: number, gy: number, radius = 5, strength = 0.65): void {
    this.impulses.push({
      gx,
      gy,
      radius,
      strength,
      ttl: 0.42,
    });
    if (this.impulses.length > 10) {
      this.impulses.shift();
    }

    // Burst of CPU CA particles + Nested FX plasma droplets right at the poke/impact point
    const burstCount = Math.min(24, Math.round(10 + strength * 16));
    for (let i = 0; i < burstCount; i++) {
      if (this.caParticles.length < this.maxCAParticles) {
        this.caParticles.push({
          x: gx + (Math.random() - 0.5) * radius * 0.9,
          y: gy + (Math.random() - 0.5) * radius * 0.5,
          vx: (Math.random() - 0.5) * 14,
          vy: -(9 + Math.random() * 14),
          age: 0,
          maxAge: 0.45 + Math.random() * 0.7,
          heat: 0.85 + Math.random() * 0.35,
          radius: 1.0 + Math.random() * 1.1,
          curlPhase: Math.random() * Math.PI * 2,
          curlFreq: 2.2 + Math.random() * 2.5,
          curlAmp: 3.5 + Math.random() * 4.5,
        });
      }
      if (this.nestedParticles.length < this.maxNestedParticles && i % 2 === 0) {
        this.nestedParticles.push({
          x: gx + (Math.random() - 0.5) * radius * 0.8,
          y: gy + (Math.random() - 0.5) * radius * 0.4,
          vx: (Math.random() - 0.5) * 9,
          vy: -(10 + Math.random() * 11),
          age: 0,
          maxAge: 0.5 + Math.random() * 0.6,
          radius: 1.3 + Math.random() * 1.1,
          heat: 0.95,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  public coolDown(dt: number): void {
    const decay = clamp(1 - dt * 3.5, 0, 1);
    for (let i = 0; i < this.caGrid.length; i++) {
      this.caGrid[i] *= decay;
      this.echoBuf[i] *= decay;
    }
    this.caParticles.length = Math.floor(this.caParticles.length * decay);
    this.nestedParticles.length = Math.floor(this.nestedParticles.length * decay);
  }

  private sampleStaticFireTex(u: number, v: number): number {
    const wu = ((u % 1) + 1) % 1;
    const wv = ((v % 1) + 1) % 1;
    const fx = wu * TEX_SIZE;
    const fy = wv * TEX_SIZE;
    const x0 = Math.floor(fx) & (TEX_SIZE - 1);
    const y0 = Math.floor(fy) & (TEX_SIZE - 1);
    const x1 = (x0 + 1) & (TEX_SIZE - 1);
    const y1 = (y0 + 1) & (TEX_SIZE - 1);
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);

    const a = this.textures.fireTex[y0 * TEX_SIZE + x0];
    const b = this.textures.fireTex[y0 * TEX_SIZE + x1];
    const c = this.textures.fireTex[y1 * TEX_SIZE + x0];
    const d = this.textures.fireTex[y1 * TEX_SIZE + x1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  }

  private analyzeLogBed(params: FlameStepParams): void {
    const { cavityLeft, cavityRight, hearthY, logMask } = params;
    const w = this.gridW;

    for (let x = cavityLeft; x <= cavityRight; x++) {
      let topActiveY = hearthY - 1;
      let boost = 0;
      for (let y = Math.max(6, hearthY - 16); y < hearthY; y++) {
        const m = logMask[y * w + x];
        if (m !== 0 && m !== 8) {
          if (y < topActiveY) topActiveY = y;
          if (m === 9) boost = Math.max(boost, 0.34); // active flaming thirds seam
          else if (m === 1 || m === 6) boost = Math.max(boost, 0.22); // glowing ember/crack
          else boost = Math.max(boost, 0.08);
        }
      }
      this.columnBaseY[x] = lerp(hearthY - 1.5, topActiveY, 0.72);
      this.columnBoost[x] = boost;
    }
  }

  /**
   * Computes One Ring heat-draw spatial displacement toward the ring's tip.
   */
  private applyOneRingWarp(
    x: number,
    y: number,
    ringPower: number,
    ringGX: number,
    ringGY: number
  ): { rx: number; ry: number; boost: number } {
    if (ringPower <= 0.02) return { rx: x, ry: y, boost: 0 };
    const toX = ringGX - x;
    const toY = ringGY - y;
    const dist = Math.hypot(toX, toY);
    const pull = Math.exp(-(dist * dist) / 165) * ringPower;
    // Shift sample coordinate opposite the pull vector so flames lean dramatically INTO the ring
    const rx = x - toX * pull * 0.42;
    const ry = y - toY * pull * 0.22;
    const boost = dist < 5.5 ? (1 - dist / 5.5) * 0.44 * ringPower : 0;
    return { rx, ry, boost };
  }

  /**
   * TECHNIQUE 1: Noise Texture Distortion
   * Triangle + semicircle droplet silhouette on quad coordinates displaced by 4D Simplex noise
   * (W = time), with distortion intensity scaling upward along each flame's height.
   */
  private evalNoiseDropletField(out: Float32Array, params: FlameStepParams): void {
    const { simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const centerX = (cavityLeft + cavityRight) * 0.5;
    const maxFlameH = clamp((hearthY - 4) * (0.48 + effectiveFuel * 0.44), 11, hearthY - 2);
    const timeW = simTime * 1.45;

    out.fill(0);

    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const { rx, ry, boost: ringBoost } = this.applyOneRingWarp(x, y, ringPower, ringGX, ringGY);
        const colX = clamp(Math.round(rx), cavityLeft, cavityRight);
        const localBoost = this.columnBoost[colX];
        let bestHeat = 0;

        for (let p = 0; p < this.plumes.length; p++) {
          const pl = this.plumes[p];
          const anchorX =
            centerX +
            (pl.baseOffset + Math.sin(simTime * pl.freq + pl.phase) * 0.085) * (cavityW * 0.5);
          const anchorCol = clamp(Math.round(anchorX), cavityLeft, cavityRight);
          const radius = clamp(cavityW * 0.13 * pl.widthScale * (0.78 + effectiveFuel * 0.28), 3.4, 11.5);
          const baseY = this.columnBaseY[anchorCol] - radius * 0.22;
          const height = clamp(
            maxFlameH * pl.heightScale * (0.86 + 0.18 * Math.sin(simTime * 2.1 + pl.phase) + localBoost * 0.45),
            8,
            hearthY - 2
          );

          const dxRaw = rx - anchorX;
          const dyRaw = ry - baseY;
          if (Math.abs(dxRaw) > radius * 2.6 || dyRaw > radius * 1.5 || dyRaw < -height * 1.35) {
            continue;
          }

          // Height progress along the droplet (0 at base semicircle, 1 at pointed apex)
          const hNorm = clamp((baseY + radius * 0.5 - ry) / (height + radius * 0.5), 0, 1);

          // Scale 4D noise distortion intensity upward along the flame's height!
          const heightScale = Math.pow(hNorm, 1.38);
          const distortX =
            simplex4D(rx * 0.115, ry * 0.105 + simTime * 0.9, pl.zSlice, timeW) *
            (radius * 1.15) *
            heightScale;
          const distortY =
            simplex4D(rx * 0.12 + 7.3, ry * 0.11 + simTime * 1.1, pl.zSlice + 3.1, timeW * 1.15) *
            (height * 0.22) *
            heightScale;

          const sd = dropletSDF(dxRaw + distortX, dyRaw + distortY, radius, height);
          if (sd < 1.8) {
            const inside = clamp(1 - (sd + 0.6) / (radius * 0.85 + 1.4), 0, 1);
            const coreBias = Math.pow(1 - hNorm * 0.62, 1.15);
            const flicker = 0.88 + 0.16 * simplex4D(rx * 0.22, ry * 0.18 + simTime * 1.6, pl.zSlice, timeW * 1.4);
            const val = clamp((0.26 + inside * 0.84 * coreBias) * flicker + localBoost * 0.32, 0, 1.18);
            if (val > bestHeat) bestHeat = val;
          }
        }

        out[rowOff + x] = clamp(bestHeat + ringBoost, 0, 1.25);
      }
    }
  }

  /**
   * TECHNIQUE 2: Layered Color Proportions
   * Generates 4 nested inner color layers from the same triangle-and-semicircle droplet base
   * while clamping every inner layer's height, width, and spatial mask to its enclosing outer layer.
   */
  private evalLayeredBoundsField(out: Float32Array, params: FlameStepParams): void {
    const { simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const centerX = (cavityLeft + cavityRight) * 0.5;
    const maxFlameH = clamp((hearthY - 3) * (0.50 + effectiveFuel * 0.44), 12, hearthY - 2);
    const timeW = simTime * 1.32;

    out.fill(0);

    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const { rx, ry, boost: ringBoost } = this.applyOneRingWarp(x, y, ringPower, ringGX, ringGY);
        let bestBandHeat = 0;

        for (let p = 0; p < this.plumes.length; p++) {
          const pl = this.plumes[p];
          const anchorX =
            centerX +
            (pl.baseOffset + Math.sin(simTime * pl.freq + pl.phase) * 0.075) * (cavityW * 0.5);
          const anchorCol = clamp(Math.round(anchorX), cavityLeft, cavityRight);
          const breath = 0.88 + 0.14 * Math.sin(simTime * 2.4 + pl.phase);

          // Layer 0 (Outer Red-Orange Envelope)
          const r0 = clamp(cavityW * 0.142 * pl.widthScale * (0.8 + effectiveFuel * 0.25), 3.8, 12.2);
          const h0 = clamp(maxFlameH * pl.heightScale * breath, 9, hearthY - 2);
          const baseY0 = this.columnBaseY[anchorCol] - r0 * 0.18;

          const dx0 = rx - anchorX;
          const dy0 = ry - baseY0;
          if (Math.abs(dx0) > r0 * 2.4 || dy0 > r0 * 1.4 || dy0 < -h0 * 1.3) continue;

          const hNorm0 = clamp((baseY0 + r0 * 0.4 - ry) / (h0 + r0 * 0.4), 0, 1);
          const warpAmp = Math.pow(hNorm0, 1.3) * r0 * 0.92;
          const wx = simplex4D(rx * 0.11, ry * 0.10 + simTime * 0.85, pl.zSlice, timeW) * warpAmp;
          const wy =
            simplex4D(rx * 0.12 + 4.1, ry * 0.11 + simTime * 0.95, pl.zSlice + 2.3, timeW) *
            (h0 * 0.14) *
            Math.pow(hNorm0, 1.25);

          // Evaluate outer layer 0
          const sd0 = dropletSDF(dx0 + wx, dy0 + wy, r0, h0);
          if (sd0 > 0.35) continue;

          // Layer 1 (Mid Orange): strictly clamped width & height inside Layer 0
          const r1 = clamp(r0 * (0.74 + 0.04 * Math.sin(simTime * 3.1 + pl.phase)), 1.6, r0 * 0.82);
          const h1 = clamp(h0 * (0.75 + 0.05 * Math.cos(simTime * 2.7 + pl.phase)), 3.2, h0 * 0.84);
          const baseY1 = baseY0 + Math.min(r0 - r1, r0 * 0.14);
          const sd1 = dropletSDF(dx0 + wx * 0.86, ry - baseY1 + wy * 0.82, r1, h1);

          // Layer 2 (Inner Golden Yellow): strictly clamped width & height inside Layer 1
          const r2 = clamp(r1 * 0.70, 1.1, r1 * 0.78);
          const h2 = clamp(h1 * 0.70, 2.2, h1 * 0.78);
          const baseY2 = baseY1 + Math.min(r1 - r2, r1 * 0.15);
          const sd2 = dropletSDF(dx0 + wx * 0.72, ry - baseY2 + wy * 0.68, r2, h2);

          // Layer 3 (Incandescent White-Yellow Core): strictly clamped width & height inside Layer 2
          const r3 = clamp(r2 * 0.62, 0.75, r2 * 0.70);
          const h3 = clamp(h2 * 0.58, 1.5, h2 * 0.68);
          const baseY3 = baseY2 + Math.min(r2 - r3, r2 * 0.16);
          const sd3 = dropletSDF(dx0 + wx * 0.56, ry - baseY3 + wy * 0.54, r3, h3);

          // Hierarchical containment clamping: each inner layer exists ONLY within its enclosing parent
          let bandHeat = 0.33; // Outer crimson-orange band
          if (sd0 <= 0.05 && sd1 <= 0.15) {
            bandHeat = 0.55; // Mid bright orange band
            if (sd2 <= 0.15) {
              bandHeat = 0.78; // Inner golden yellow band
              if (sd3 <= 0.15) {
                bandHeat = 0.96; // Incandescent core band
              }
            }
          }

          if (bandHeat > bestBandHeat) {
            bestBandHeat = bandHeat;
          }
        }

        out[rowOff + x] = clamp(bestBandHeat + ringBoost, 0, 1.15);
      }
    }
  }

  /**
   * TECHNIQUE 3: Pixelation & UV Scrolling
   * Pairs a Voronoi cell pattern for organic pixel-grid structure with an upward-scrolling
   * static fire texture masked cleanly inside the animated 4D droplet flame silhouette.
   */
  private evalVoronoiScrollField(out: Float32Array, params: FlameStepParams): void {
    const { simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const scrollOffsetV = simTime * (0.58 + effectiveFuel * 0.34);

    // First compute animated droplet silhouette mask into scratchC
    this.evalNoiseDropletField(this.scratchC, params);
    out.fill(0);

    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      const vNorm = y / Math.max(1, hearthY);
      const heightFrac = 1 - vNorm;

      for (let x = cavityLeft; x <= cavityRight; x++) {
        const maskVal = this.scratchC[rowOff + x];
        if (maskVal <= 0.16) continue;

        const { rx, ry, boost: ringBoost } = this.applyOneRingWarp(x, y, ringPower, ringGX, ringGY);
        const uNorm = (rx - cavityLeft) / cavityW;

        // Quantize coordinates onto the tileable Voronoi cell pattern
        const voxX = ((Math.floor(uNorm * TEX_SIZE * 1.15) % TEX_SIZE) + TEX_SIZE) & (TEX_SIZE - 1);
        const voxY =
          ((Math.floor(((ry / Math.max(1, hearthY)) + simTime * 0.22) * TEX_SIZE * 1.15) % TEX_SIZE) +
            TEX_SIZE) &
          (TEX_SIZE - 1);
        const vIdx = voxY * TEX_SIZE + voxX;

        const cellU = this.textures.voronoiCellU[vIdx];
        const cellV = this.textures.voronoiCellV[vIdx];
        const cellCore = this.textures.voronoiEdge[vIdx];

        // Sample upward-scrolling static fire texture at Voronoi cell center
        const scrolledFire = this.sampleStaticFireTex(cellU * 1.25, cellV * 1.25 + scrollOffsetV);

        // Stepped crystalline Voronoi contrast masked cleanly inside the animated silhouette
        const cellEnergy = clamp(scrolledFire * 0.72 + cellCore * 0.32, 0, 1.1);
        const coreLift = clamp((1 - heightFrac * 0.58) * 0.42, 0.08, 0.45);
        const combined = maskVal * (0.54 + cellEnergy * 0.72) + coreLift * (maskVal > 0.4 ? 0.35 : 0);

        out[rowOff + x] = clamp(combined + ringBoost, 0, 1.22);
      }
    }
  }

  /**
   * TECHNIQUE 4: Cylindrical Wrapping (CC Cylinder / Barber-Pole)
   * Wraps 2D animated flame layers around 3D hearth flame cylinders and animates
   * rotational offset + helical pitch like a glowing barber pole.
   */
  private evalCylinderWrapField(out: Float32Array, params: FlameStepParams): void {
    const { simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const centerX = (cavityLeft + cavityRight) * 0.5;
    const maxFlameH = clamp((hearthY - 3) * (0.52 + effectiveFuel * 0.42), 12, hearthY - 2);
    const spinRate = 0.44 + effectiveFuel * 0.22;
    const riseRate = 0.78 + effectiveFuel * 0.36;

    // 3 overlapping 3D hearth cylinders anchored across the log bed
    const cylinders = [
      { cx: centerX - cavityW * 0.24, rad: cavityW * 0.21, h: maxFlameH * 0.86, spinDir: 1, phase: 0.6 },
      { cx: centerX + cavityW * 0.01, rad: cavityW * 0.28, h: maxFlameH * 1.04, spinDir: -1, phase: 2.1 },
      { cx: centerX + cavityW * 0.25, rad: cavityW * 0.21, h: maxFlameH * 0.88, spinDir: 1, phase: 4.0 },
    ];

    out.fill(0);

    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const { rx, ry, boost: ringBoost } = this.applyOneRingWarp(x, y, ringPower, ringGX, ringGY);
        const colX = clamp(Math.round(rx), cavityLeft, cavityRight);
        const baseY = this.columnBaseY[colX] + 0.6;
        let bestCyl = 0;

        for (let c = 0; c < cylinders.length; c++) {
          const cyl = cylinders[c];
          const hNorm = (baseY - ry) / Math.max(1, cyl.h);
          if (hNorm < -0.14 || hNorm > 1.06) continue;

          // Taper cylinder radius smoothly toward flame apex
          const taper = clamp(Math.pow(1 - Math.max(0, hNorm), 0.72), 0.14, 1.0);
          const sway = Math.sin(simTime * 1.9 + cyl.phase + hNorm * 3.1) * (1.2 + hNorm * 2.4);
          const effRad = Math.max(1.8, cyl.rad * taper);
          const nx = (rx - (cyl.cx + sway)) / effRad;
          if (Math.abs(nx) >= 0.995) continue;

          // True 3D Cylinder UV projection (CC Cylinder front & translucent back wall)
          const thetaFront = Math.asin(clamp(nx, -0.995, 0.995)); // [-PI/2, +PI/2]
          const thetaBack = Math.PI - thetaFront;
          const zFront = Math.cos(thetaFront); // 1 at front crest, 0 at silhouette rim

          // Barber-pole helical rotational offset
          const helixTwist = 0.85 * cyl.spinDir;
          const rotOffset = simTime * spinRate * cyl.spinDir + cyl.phase * 0.17;
          const uFront = thetaFront / (Math.PI * 2) + rotOffset + hNorm * helixTwist;
          const uBack = thetaBack / (Math.PI * 2) + rotOffset + hNorm * helixTwist;
          const vSample = hNorm * 0.95 + simTime * riseRate;

          // Sample 2D animated barber-pole flame ribbons on both front and back cylinder faces
          const texFront = this.sampleStaticFireTex(uFront * 2.2, vSample);
          const texBack = this.sampleStaticFireTex(uBack * 2.2 + 0.37, vSample + 0.19);
          const ribbonFront = 0.5 + 0.5 * Math.sin(uFront * Math.PI * 6 + texFront * 2.0);
          const ribbonBack = 0.5 + 0.5 * Math.sin(uBack * Math.PI * 6 + texBack * 2.0);

          const frontLayer = (texFront * 0.58 + ribbonFront * 0.42) * (0.48 + 0.58 * zFront);
          const backLayer = (texBack * 0.55 + ribbonBack * 0.45) * 0.48;

          // Silhouette fade at top tip & bottom semicircle rounding
          const topFade = clamp((1.05 - hNorm) * 2.8, 0, 1);
          const rimSoft = clamp(Math.pow(zFront, 0.42), 0.15, 1.0);
          const baseCore = clamp((1 - hNorm) * 0.52, 0, 0.52);

          const val = clamp((Math.max(frontLayer, backLayer) * 0.88 + backLayer * 0.25 + baseCore) * topFade * rimSoft, 0, 1.2);
          if (val > bestCyl) bestCyl = val;
        }

        out[rowOff + x] = clamp(bestCyl + ringBoost, 0, 1.24);
      }
    }
  }

  /**
   * TECHNIQUE 5: Cellular Automaton Particles
   * Lightweight CPU cellular automaton heat grid paired with ~240 custom-velocity / curl-path
   * particles emitted from burning logs and active ember fissures.
   */
  private stepCAParticlesField(out: Float32Array, params: FlameStepParams): void {
    const { dt, simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, logMask, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const centerX = (cavityLeft + cavityRight) * 0.5;

    // 1. Spawn lightweight CPU particles from active coals & burning log seams (~240 particle budget)
    const targetSpawn = Math.round((8 + effectiveFuel * 14) * clamp(dt * 30, 0.5, 2.0));
    for (let s = 0; s < targetSpawn; s++) {
      if (this.caParticles.length >= this.maxCAParticles) {
        this.caParticles.shift();
      }
      const rx = cavityLeft + 1 + Math.random() * Math.max(2, cavityW - 2);
      const colX = clamp(Math.round(rx), cavityLeft, cavityRight);
      const baseY = this.columnBaseY[colX];
      const colBoost = this.columnBoost[colX];
      const nx = (rx - centerX) / (cavityW * 0.5);
      const centerWeight = clamp(1 - nx * nx * 0.72, 0.25, 1.0);

      this.caParticles.push({
        x: rx,
        y: clamp(baseY - Math.random() * 1.5, 4, hearthY - 1),
        vx: -nx * 1.8 + (Math.random() - 0.5) * 4.2,
        vy: -(8.5 + effectiveFuel * 10.5 + colBoost * 7 + Math.random() * 6.5) * centerWeight,
        age: 0,
        maxAge: (0.45 + Math.random() * 0.72) * (0.7 + effectiveFuel * 0.45),
        heat: clamp((0.76 + effectiveFuel * 0.34 + colBoost * 0.35) * centerWeight, 0.35, 1.24),
        radius: 0.95 + Math.random() * 1.25,
        curlPhase: Math.random() * Math.PI * 2,
        curlFreq: 3.0 + Math.random() * 4.2,
        curlAmp: 4.0 + Math.random() * 5.8,
      });
    }

    // 2. Inject base coal & active log-seam cellular heat into caGrid
    for (let x = cavityLeft; x <= cavityRight; x++) {
      const nx = (x - centerX) / (cavityW * 0.5);
      const falloff = clamp(1 - Math.pow(Math.abs(nx), 2.3), 0.14, 1.0);
      const flicker = 0.72 + 0.38 * hash2(x, Math.floor(simTime * 24));
      this.caGrid[(hearthY - 1) * w + x] = Math.max(
        this.caGrid[(hearthY - 1) * w + x],
        clamp((0.52 + effectiveFuel * 0.58) * falloff * flicker, 0, 1.2)
      );

      for (let y = Math.max(6, hearthY - 15); y < hearthY; y++) {
        const m = logMask[y * w + x];
        if (m === 9 || m === 1 || m === 6) {
          const idx = y * w + x;
          const seam = m === 9 ? 1.05 : 0.82;
          this.caGrid[idx] = Math.max(this.caGrid[idx], clamp(seam * (0.68 + effectiveFuel * 0.38), 0, 1.2));
        }
      }
    }

    // 3. Step lightweight CPU Cellular Automaton upward propagation rule (no fluid solver!)
    this.caNext.fill(0);
    const baseCool = lerp(0.088, 0.036, clamp((effectiveFuel - 0.2) / 0.9, 0, 1));
    const frameTick = Math.floor(simTime * 30);

    for (let y = 1; y < hearthY; y++) {
      const heightFrac = 1 - y / Math.max(1, hearthY);
      const rowOff = y * w;
      const belowOff = Math.min(hearthY - 1, y + 1) * w;

      for (let x = cavityLeft; x <= cavityRight; x++) {
        const rnd = hash2(x * 13 + frameTick, y * 19 + frameTick * 3);
        const windShift = rnd < 0.27 ? -1 : rnd > 0.73 ? 1 : 0;
        const srcX = clamp(x + windShift, cavityLeft, cavityRight);

        const cBelow = this.caGrid[belowOff + srcX];
        const cLeft = this.caGrid[belowOff + Math.max(cavityLeft, srcX - 1)];
        const cRight = this.caGrid[belowOff + Math.min(cavityRight, srcX + 1)];
        const cellVal = cBelow * 0.68 + (cLeft + cRight) * 0.16;

        const cool = baseCool * (0.45 + rnd * 1.25) * (0.75 + heightFrac * 0.85);
        this.caNext[rowOff + x] = clamp(cellVal - cool, 0, 1.25);
      }
    }

    // Swap CA buffers
    const tmp = this.caGrid;
    this.caGrid = this.caNext;
    this.caNext = tmp;

    // 4. Integrate custom-path particles & stamp heat kernels onto output
    out.set(this.caGrid);

    for (let i = this.caParticles.length - 1; i >= 0; i--) {
      const p = this.caParticles[i];
      p.age += dt;
      if (p.age >= p.maxAge || p.y < 1) {
        this.caParticles.splice(i, 1);
        continue;
      }

      const life = p.age / p.maxAge;
      const nx = (p.x - centerX) / (cavityW * 0.5);
      const curl = Math.sin(simTime * p.curlFreq + p.curlPhase + p.y * 0.28) * p.curlAmp;
      const chimneyPull = -nx * (2.6 + life * 4.5);

      let targetVx = curl + chimneyPull;
      let targetVy = p.vy;

      // One Ring vortex pull draws particles inward in a fierce spiral!
      if (ringPower > 0.02) {
        const toX = ringGX - p.x;
        const toY = ringGY - p.y;
        const d = Math.max(1.5, Math.hypot(toX, toY));
        const pull = (18 * ringPower) / (1 + d * 0.14);
        targetVx += (toX / d) * pull - (toY / d) * pull * 0.35;
        targetVy += (toY / d) * pull;
      }

      p.vx = lerp(p.vx, targetVx, clamp(dt * 4.8, 0, 1));
      p.vy = lerp(p.vy, targetVy, clamp(dt * 3.0, 0, 1));
      p.x = clamp(p.x + p.vx * dt, cavityLeft + 0.5, cavityRight - 0.5);
      p.y += p.vy * dt;

      const curHeat = p.heat * Math.pow(1 - life, 1.15);
      const rad = Math.max(1, Math.ceil(p.radius * (1 - life * 0.35)));
      const gx = Math.round(p.x);
      const gy = Math.round(p.y);

      for (let dy = -rad; dy <= rad; dy++) {
        const py = gy + dy;
        if (py < 1 || py >= hearthY) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          const px = gx + dx;
          if (px < cavityLeft || px > cavityRight) continue;
          const dist = Math.hypot(dx, dy);
          if (dist > p.radius + 0.35) continue;
          const weight = 1 - dist / (p.radius + 0.5);
          const idx = py * w + px;
          out[idx] = Math.min(1.26, Math.max(out[idx], out[idx] * 0.45 + curHeat * weight * 0.92));
        }
      }
    }
  }

  /**
   * TECHNIQUE 6: Nesting Distortion Effects
   * Explicit chained compositing pipeline:
   *   Pass 1: Particle Emitter (discrete rising hot plasma orbs)
   *   Pass 2: Grow Edges (morphological dilation merging neighboring orbs)
   *   Pass 3: Echo (upward-shifted temporal persistence creating continuous ribbons)
   *   Pass 4: Roughen Edges #1 (mid-frequency contour warping)
   *   Pass 5: Roughen Edges #2 (high-frequency fine flame lick carving)
   */
  private stepNestedFxField(out: Float32Array, params: FlameStepParams): void {
    const { dt, simTime, effectiveFuel, cavityLeft, cavityRight, hearthY, ringPower, ringGX, ringGY } = params;
    const w = this.gridW;
    const cavityW = Math.max(10, cavityRight - cavityLeft + 1);
    const centerX = (cavityLeft + cavityRight) * 0.5;

    // --- PASS 1: Particle Emitter ---
    const spawnCount = Math.round((5 + effectiveFuel * 9) * clamp(dt * 30, 0.5, 2.0));
    for (let s = 0; s < spawnCount; s++) {
      if (this.nestedParticles.length >= this.maxNestedParticles) {
        this.nestedParticles.shift();
      }
      const pl = this.plumes[Math.floor(Math.random() * this.plumes.length)];
      const px = clamp(
        centerX + (pl.baseOffset + (Math.random() - 0.5) * 0.24) * (cavityW * 0.5),
        cavityLeft + 2,
        cavityRight - 2
      );
      const colX = clamp(Math.round(px), cavityLeft, cavityRight);
      this.nestedParticles.push({
        x: px,
        y: clamp(this.columnBaseY[colX] - Math.random() * 1.2, 5, hearthY - 1),
        vx: (Math.random() - 0.5) * 3.8,
        vy: -(11 + effectiveFuel * 11 + Math.random() * 7),
        age: 0,
        maxAge: (0.42 + Math.random() * 0.52) * (0.72 + effectiveFuel * 0.42),
        radius: 1.25 + Math.random() * 1.2,
        heat: 0.85 + effectiveFuel * 0.28,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }

    this.emitBuf.fill(0);
    for (let i = this.nestedParticles.length - 1; i >= 0; i--) {
      const p = this.nestedParticles[i];
      p.age += dt;
      if (p.age >= p.maxAge || p.y < 1) {
        this.nestedParticles.splice(i, 1);
        continue;
      }
      const life = p.age / p.maxAge;
      const nx = (p.x - centerX) / (cavityW * 0.5);
      p.vx = lerp(p.vx, Math.sin(simTime * 5.2 + p.wobblePhase) * 4.2 - nx * 4.0, clamp(dt * 4, 0, 1));
      if (ringPower > 0.02) {
        p.vx += clamp((ringGX - p.x) * 1.4, -14, 14) * ringPower * dt * 3;
        p.vy += clamp((ringGY - p.y) * 1.1, -12, 12) * ringPower * dt * 2;
      }
      p.x = clamp(p.x + p.vx * dt, cavityLeft + 1, cavityRight - 1);
      p.y += p.vy * dt;

      const energy = p.heat * Math.pow(1 - life, 0.88);
      const r = p.radius * (1 - life * 0.28);
      const rCeil = Math.ceil(r + 0.5);
      const gx = Math.round(p.x);
      const gy = Math.round(p.y);

      for (let dy = -rCeil; dy <= rCeil; dy++) {
        const py = gy + dy;
        if (py < 1 || py >= hearthY) continue;
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          const px = gx + dx;
          if (px < cavityLeft || px > cavityRight) continue;
          const d = Math.hypot(dx, dy);
          if (d > r + 0.4) continue;
          const fall = 1 - d / (r + 0.45);
          const idx = py * w + px;
          this.emitBuf[idx] = Math.min(1.22, Math.max(this.emitBuf[idx], energy * fall));
        }
      }
    }

    // --- PASS 2: Grow Edges (3x3 morphological dilation to merge discrete particles) ---
    this.growBuf.fill(0);
    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      for (let x = cavityLeft; x <= cavityRight; x++) {
        let maxVal = this.emitBuf[rowOff + x];
        let neighborSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const sy = clamp(y + dy, 1, hearthY - 1);
          const sOff = sy * w;
          for (let dx = -1; dx <= 1; dx++) {
            const sx = clamp(x + dx, cavityLeft, cavityRight);
            const v = this.emitBuf[sOff + sx];
            const weight = dx === 0 || dy === 0 ? 0.90 : 0.74;
            const grown = v * weight;
            if (grown > maxVal) maxVal = grown;
            neighborSum += v;
          }
        }
        // Smooth morphological union merges adjacent blobs cleanly
        this.growBuf[rowOff + x] = clamp(maxVal * 0.82 + (neighborSum / 9) * 0.32, 0, 1.2);
      }
    }

    // --- PASS 3: Temporal Echo (upward-advected persistence smear) ---
    const echoDecay = clamp(0.84 - (1 - effectiveFuel) * 0.08, 0.72, 0.88);
    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      const srcY = Math.min(hearthY - 1, y + 0.76);
      const y0 = Math.floor(srcY);
      const y1 = Math.min(hearthY - 1, y0 + 1);
      const fy = srcY - y0;

      for (let x = cavityLeft; x <= cavityRight; x++) {
        const prevEcho = lerp(this.echoBuf[y0 * w + x], this.echoBuf[y1 * w + x], fy) * echoDecay;
        const grown = this.growBuf[rowOff + x];
        this.roughBufA[rowOff + x] = Math.max(grown, prevEcho);
      }
    }
    this.echoBuf.set(this.roughBufA);

    // Helper for bilinear sampling a cavity buffer
    const sampleBuf = (buf: Float32Array, fx: number, fy: number): number => {
      const cx = clamp(fx, cavityLeft, cavityRight);
      const cy = clamp(fy, 1, hearthY - 1);
      const x0 = Math.floor(cx);
      const y0 = Math.floor(cy);
      const x1 = Math.min(cavityRight, x0 + 1);
      const y1 = Math.min(hearthY - 1, y0 + 1);
      const tx = cx - x0;
      const ty = cy - y0;
      return lerp(
        lerp(buf[y0 * w + x0], buf[y0 * w + x1], tx),
        lerp(buf[y1 * w + x0], buf[y1 * w + x1], tx),
        ty
      );
    };

    // --- PASS 4: Roughen Edges #1 (medium-scale turbulent contour roughening) ---
    const tW1 = simTime * 1.9;
    this.roughBufB.fill(0);
    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      const hFrac = 1 - y / Math.max(1, hearthY);
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const baseV = this.echoBuf[rowOff + x];
        // Edge weight peaks along mid-intensity contours so silhouettes roughen organically
        const edgeFactor = 0.45 + 1.45 * clamp(4 * baseV * (1 - Math.min(1, baseV)), 0, 1);
        const amp = (0.7 + hFrac * 2.6) * edgeFactor;
        const ox = simplex4D(x * 0.16, y * 0.15 + simTime * 1.4, 1.1, tW1) * amp;
        const oy = simplex4D(x * 0.16 + 5.7, y * 0.15 + simTime * 1.6, 2.9, tW1) * amp * 0.55;
        this.roughBufB[rowOff + x] = sampleBuf(this.echoBuf, x + ox, y + oy);
      }
    }

    // --- PASS 5: Roughen Edges #2 (fine-scale second pass carving jagged flame tongues) ---
    const tW2 = simTime * 2.85;
    out.fill(0);
    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      const hFrac = 1 - y / Math.max(1, hearthY);
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const v1 = this.roughBufB[rowOff + x];
        const edgeFactor = 0.35 + 1.35 * clamp(4 * v1 * (1 - Math.min(1, v1)), 0, 1);
        const amp = (0.45 + hFrac * 1.7) * edgeFactor;
        const ox = simplex4D(x * 0.31 + 11.2, y * 0.29 + simTime * 2.3, 4.4, tW2) * amp;
        const oy = simplex4D(x * 0.31 + 3.4, y * 0.29 + simTime * 2.5, 7.2, tW2) * amp * 0.45;
        const roughened = sampleBuf(this.roughBufB, x + ox, y + oy);
        const { boost: ringBoost } = this.applyOneRingWarp(x, y, ringPower, ringGX, ringGY);
        out[rowOff + x] = clamp(roughened * (1.06 - hFrac * 0.14) + ringBoost, 0, 1.24);
      }
    }
  }

  /**
   * Main step entry point called by FireplaceSimulation at fixed 30Hz physics rate.
   * Writes the resulting flame heat field directly into `targetHeat`.
   */
  public step(targetHeat: Float32Array, params: FlameStepParams): number {
    const { dt, cavityLeft, cavityRight, hearthY, technique, logMask } = params;
    const w = this.gridW;
    const coalFrac = clamp(params.coalFraction ?? 0, 0, 1);
    const brightnessMult = clamp(params.brightnessMult ?? 1, 0.3, 1.25);

    // Coal burns with fierce radiant heat but shorter, dimmer smoldering flame tongues!
    const evalParams: FlameStepParams =
      coalFrac > 0.04
        ? {
            ...params,
            effectiveFuel: lerp(params.effectiveFuel, clamp(params.effectiveFuel * 0.56, 0.22, 0.72), coalFrac),
          }
        : params;

    this.analyzeLogBed(evalParams);

    if (technique === 'noise_droplet') {
      this.evalNoiseDropletField(targetHeat, evalParams);
    } else if (technique === 'layered_bounds') {
      this.evalLayeredBoundsField(targetHeat, evalParams);
    } else if (technique === 'voronoi_scroll') {
      this.evalVoronoiScrollField(targetHeat, evalParams);
    } else if (technique === 'cylinder_wrap') {
      this.evalCylinderWrapField(targetHeat, evalParams);
    } else if (technique === 'ca_particles') {
      this.stepCAParticlesField(targetHeat, evalParams);
    } else if (technique === 'nested_fx') {
      this.stepNestedFxField(targetHeat, evalParams);
    } else {
      // HYBRID / ALL 6 COMPOSITE:
      // 1) Hierarchically clamped 4D-noise-warped droplets (Techniques 1 & 2) -> scratchA
      this.evalLayeredBoundsField(this.scratchA, evalParams);
      // 2) Voronoi-quantized upward-scrolling fire texture + 3D cylindrical swirl (Techniques 3 & 4) -> scratchB
      this.evalVoronoiScrollField(this.scratchB, evalParams);
      this.evalCylinderWrapField(this.scratchC, evalParams);
      // 3) Lightweight CPU CA particles + Nested Grow/Echo/Roughen FX (Techniques 5 & 6) -> targetHeat
      this.stepCAParticlesField(targetHeat, evalParams);
      // Also keep nested FX echo alive and fuse roughened tongues cleanly into roughBufA
      this.stepNestedFxField(this.roughBufA, evalParams);

      for (let y = 1; y < hearthY; y++) {
        const rowOff = y * w;
        const hFrac = 1 - y / Math.max(1, hearthY);
        for (let x = cavityLeft; x <= cavityRight; x++) {
          const idx = rowOff + x;
          const layered = this.scratchA[idx];
          const voronoi = this.scratchB[idx];
          const cyl = this.scratchC[idx];
          const ca = targetHeat[idx];
          const nested = this.roughBufA[idx];

          // Preserve crisp layered droplet hierarchy at the heart, textured by Voronoi scroll & barber-pole swirl,
          // with energetic CA particle licks and merged nested-FX flame ribbons rising along the tips!
          const structuredCore = layered * 0.44 + voronoi * 0.28 + cyl * 0.18;
          const dynamicChaos = Math.max(ca * 0.62, nested * 0.56);
          const merged =
            structuredCore * (0.76 + (1 - hFrac) * 0.24) +
            dynamicChaos * (0.34 + hFrac * 0.36);

          targetHeat[idx] = clamp(merged, 0, 1.28);
        }
      }
    }

    // Apply decaying interactive poker / log-drop / paper-flare impulses cleanly onto any active mode
    for (let i = this.impulses.length - 1; i >= 0; i--) {
      const imp = this.impulses[i];
      imp.ttl -= dt;
      if (imp.ttl <= 0) {
        this.impulses.splice(i, 1);
        continue;
      }
      const fade = clamp(imp.ttl / 0.42, 0, 1);
      const rCeil = Math.ceil(imp.radius);
      const cx = Math.round(imp.gx);
      const cy = Math.round(imp.gy);
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        const py = cy + dy;
        if (py < 1 || py >= hearthY) continue;
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          const px = cx + dx;
          if (px < cavityLeft || px > cavityRight) continue;
          const d = Math.hypot(dx, dy);
          if (d > imp.radius) continue;
          const add = (1 - d / imp.radius) * imp.strength * fade;
          const idx = py * w + px;
          targetHeat[idx] = Math.min(1.3, targetHeat[idx] + add);
        }
      }
    }

    // Preserve incandescent glow on active log seams (mat 9) and ember beds (mat 1, 6) + compute average live heat
    // When burning coal, dim upper flame tips toward deep smoldering embers while keeping base coals hot!
    const upperDimScale = lerp(1.0, clamp(brightnessMult * 1.18, 0.44, 0.85), coalFrac);
    let heatSum = 0;
    let heatCount = 0;
    for (let y = 1; y < hearthY; y++) {
      const rowOff = y * w;
      const hFrac = 1 - y / Math.max(1, hearthY);
      const rowBrightness = coalFrac > 0.04 ? lerp(1.0, upperDimScale, clamp(hFrac * 1.45, 0, 1)) : 1.0;
      for (let x = cavityLeft; x <= cavityRight; x++) {
        const idx = rowOff + x;
        if (rowBrightness < 0.999) {
          targetHeat[idx] *= rowBrightness;
        }
        const m = logMask[idx];
        if (m === 9) {
          targetHeat[idx] = Math.max(targetHeat[idx], lerp(0.92, 0.64, coalFrac));
        } else if (m === 1 || m === 6) {
          targetHeat[idx] = Math.max(targetHeat[idx], lerp(0.72, 0.56, coalFrac));
        }
        if (y > 4 && y < hearthY - 4) {
          heatSum += Math.min(1, targetHeat[idx]);
          heatCount++;
        }
      }
    }

    return heatCount > 0 ? clamp((heatSum / heatCount) * 2.35, 0.16, 1.0) : params.effectiveFuel;
  }
}
