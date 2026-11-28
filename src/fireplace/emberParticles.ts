/**
 * Subtle glowing ember, popping spark, magic starlight sparkle, and burnt paper ash
 * particle system for the pixel-art fireplace.
 */

import { MagicFireTheme } from './progression';

export type EmberKind = 'ember' | 'spark' | 'sparkle' | 'ash';

interface EmberParticle {
  kind: EmberKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  phase: number;
  wobbleFreq: number;
  wobbleAmp: number;
  baseHeat: number;
  customRGB?: [number, number, number];
}

export interface EmberContextBounds {
  gridW: number;
  gridH: number;
  cavityLeft: number;
  cavityRight: number;
  hearthY: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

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

function sampleEmberRGB(temp: number, theme: MagicFireTheme, time: number, phase: number): [number, number, number] {
  const t = clamp(temp, 0, 1);

  if (theme === 'emerald') {
    if (t > 0.78) return [215, 255, 224];
    if (t > 0.45) return [64, 240, 128];
    return [18, 138, 68];
  }
  if (theme === 'cobalt') {
    if (t > 0.78) return [220, 245, 255];
    if (t > 0.45) return [72, 184, 255];
    return [34, 86, 212];
  }
  if (theme === 'violet') {
    if (t > 0.78) return [252, 224, 255];
    if (t > 0.45) return [216, 86, 255];
    return [128, 32, 188];
  }
  if (theme === 'prismatic') {
    return hslToRgb(time * 0.22 + phase * 0.16 + t * 0.25, 0.95, 0.48 + t * 0.34);
  }

  // Classic warm fire ember palette
  if (t > 0.82) {
    const f = (t - 0.82) / 0.18;
    return [255, Math.round(lerp(222, 250, f)), Math.round(lerp(92, 210, f))];
  }
  if (t > 0.56) {
    const f = (t - 0.56) / 0.26;
    return [255, Math.round(lerp(138, 222, f)), Math.round(lerp(24, 92, f))];
  }
  if (t > 0.28) {
    const f = (t - 0.28) / 0.28;
    return [Math.round(lerp(196, 255, f)), Math.round(lerp(52, 138, f)), Math.round(lerp(12, 24, f))];
  }
  const f = t / 0.28;
  return [Math.round(lerp(118, 196, f)), Math.round(lerp(20, 52, f)), Math.round(lerp(8, 12, f))];
}

export class EmberParticleSystem {
  private particles: EmberParticle[] = [];
  private readonly maxParticles = 84;
  private emitCooldown = 0.15;
  private sparkleCooldown = 0.25;
  private simTime = 0;

  public reset(): void {
    this.particles.length = 0;
    this.emitCooldown = 0.1;
    this.sparkleCooldown = 0.2;
  }

  /**
   * Emits a localized burst of sparks and glowing embers (e.g. when adding wood, stoking, or magic effects).
   */
  public emitBurst(
    cx: number,
    cy: number,
    count: number,
    bounds: EmberContextBounds,
    customRGB?: [number, number, number]
  ): void {
    for (let i = 0; i < count; i++) {
      const isSpark = Math.random() < 0.65;
      const spreadX = (Math.random() - 0.5) * 7.5;
      const spreadY = (Math.random() - 0.5) * 3.0;
      const px = clamp(cx + spreadX, bounds.cavityLeft + 1, bounds.cavityRight - 1);
      const py = clamp(cy + spreadY, 4, bounds.hearthY - 1.5);

      this.pushParticle({
        kind: isSpark ? 'spark' : 'ember',
        x: px,
        y: py,
        prevX: px,
        prevY: py,
        vx: (Math.random() - 0.5) * (isSpark ? 15 : 6.5),
        vy: isSpark ? -(10 + Math.random() * 14) : -(4.2 + Math.random() * 5.2),
        size: isSpark ? 0.24 + Math.random() * 0.14 : 0.32 + Math.random() * 0.2,
        age: 0,
        maxAge: isSpark ? 0.85 + Math.random() * 1.15 : 2.2 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2,
        wobbleFreq: 1.4 + Math.random() * 2.2,
        wobbleAmp: isSpark ? 2.4 + Math.random() * 2.5 : 3.2 + Math.random() * 3.6,
        baseHeat: isSpark ? 0.92 + Math.random() * 0.12 : 0.78 + Math.random() * 0.2,
        customRGB,
      });
    }
  }

  /**
   * Emits delicate dark glowing-edged paper ash flakes rising from burnt newspapers/flyers/bills.
   */
  public emitPaperAsh(cx: number, cy: number, count: number, bounds: EmberContextBounds): void {
    for (let i = 0; i < count; i++) {
      const px = clamp(cx + (Math.random() - 0.5) * 6, bounds.cavityLeft + 1, bounds.cavityRight - 1);
      const py = clamp(cy + (Math.random() - 0.5) * 2.5, 4, bounds.hearthY - 2);
      this.pushParticle({
        kind: 'ash',
        x: px,
        y: py,
        prevX: px,
        prevY: py,
        vx: (Math.random() - 0.5) * 5,
        vy: -(3.2 + Math.random() * 4.5),
        size: 0.42 + Math.random() * 0.24,
        age: 0,
        maxAge: 2.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        wobbleFreq: 2.1 + Math.random() * 2.0,
        wobbleAmp: 4.5 + Math.random() * 4.0,
        baseHeat: 0.55 + Math.random() * 0.3,
      });
    }
  }

  /**
   * Emits crisp 4-point magic sparkles around a point (e.g. Voodoo Doll or The ONE Ring).
   */
  public emitMagicSparkles(
    cx: number,
    cy: number,
    count: number,
    bounds: EmberContextBounds,
    customRGB?: [number, number, number]
  ): void {
    for (let i = 0; i < count; i++) {
      const px = clamp(cx + (Math.random() - 0.5) * 5.5, bounds.cavityLeft + 1, bounds.cavityRight - 1);
      const py = clamp(cy + (Math.random() - 0.5) * 4.0, 2, bounds.hearthY - 1.5);
      this.pushParticle({
        kind: 'sparkle',
        x: px,
        y: py,
        prevX: px,
        prevY: py,
        vx: (Math.random() - 0.5) * 4.5,
        vy: -(2.2 + Math.random() * 4.8),
        size: 0.32 + Math.random() * 0.18,
        age: 0,
        maxAge: 1.0 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        wobbleFreq: 1.8 + Math.random() * 2.0,
        wobbleAmp: 2.4 + Math.random() * 2.4,
        baseHeat: 0.95,
        customRGB,
      });
    }
  }

  private pushParticle(p: EmberParticle): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  public update(
    dt: number,
    fuel: number,
    flareBoost: number,
    heatField: Float32Array,
    bounds: EmberContextBounds,
    sparklesEnabled = false
  ): void {
    this.simTime += dt;
    const { cavityLeft, cavityRight, hearthY } = bounds;
    const cavityW = Math.max(8, cavityRight - cavityLeft);
    const centerX = (cavityLeft + cavityRight) * 0.5;

    // 1. Subtle stochastic ambient ember emission
    this.emitCooldown -= dt;
    if (this.emitCooldown <= 0) {
      const intensity = clamp(fuel + flareBoost * 0.5, 0.2, 1.15);
      const ratePerSec = 1.4 + intensity * 3.8;
      const meanWait = 1 / ratePerSec;
      this.emitCooldown = clamp(-Math.log(Math.max(0.05, Math.random())) * meanWait, 0.08, 1.1);

      this.spawnAmbientFromFlame(intensity, heatField, bounds, false);

      if (intensity > 0.65 && Math.random() < 0.22) {
        this.spawnAmbientFromFlame(intensity, heatField, bounds, false);
      }
    }

    // 2. Optional Magic Starlight Sparkles emission
    if (sparklesEnabled) {
      this.sparkleCooldown -= dt;
      if (this.sparkleCooldown <= 0) {
        this.sparkleCooldown = 0.14 + Math.random() * 0.26;
        this.spawnAmbientFromFlame(clamp(fuel + 0.2, 0.3, 1.0), heatField, bounds, true);
      }
    }

    // 3. Integrate buoyant chimney drift & drag
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge || p.y < -1.5) {
        this.particles.splice(i, 1);
        continue;
      }

      p.prevX = p.x;
      p.prevY = p.y;

      const lifeFrac = p.age / p.maxAge;
      const heightFrac = clamp(1 - p.y / Math.max(1, hearthY), 0, 1);

      const thermalWave =
        Math.sin(this.simTime * p.wobbleFreq + p.phase + p.y * 0.24) * p.wobbleAmp +
        Math.cos(this.simTime * 0.75 + p.x * 0.16) * 1.4;
      const nx = (p.x - centerX) / (cavityW * 0.5);
      const chimneyPull = -nx * (1.2 + heightFrac * 2.4);

      if (p.kind === 'spark') {
        const targetVx = thermalWave * 0.8 + chimneyPull;
        p.vx = lerp(p.vx, targetVx, clamp(dt * 2.6, 0, 1));
        const targetVy = -(3.4 + (1 - lifeFrac) * 2.8);
        p.vy = lerp(p.vy, targetVy, clamp(dt * 1.9, 0, 1));
      } else if (p.kind === 'ash') {
        const targetVx = thermalWave * 1.35 + chimneyPull;
        p.vx = lerp(p.vx, targetVx, clamp(dt * 2.2, 0, 1));
        const targetVy = -(2.2 + Math.sin(this.simTime * 3.1 + p.phase) * 0.9);
        p.vy = lerp(p.vy, targetVy, clamp(dt * 1.5, 0, 1));
      } else {
        const targetVx = thermalWave + chimneyPull;
        p.vx = lerp(p.vx, targetVx, clamp(dt * 2.1, 0, 1));
        const lift = -(2.4 + (1 - lifeFrac * 0.45) * 3.1 + fuel * 1.4);
        p.vy = lerp(p.vy, lift, clamp(dt * 1.6, 0, 1));
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < cavityLeft + 0.6) {
        p.x = cavityLeft + 0.6;
        p.vx = Math.abs(p.vx) * 0.45;
      } else if (p.x > cavityRight - 0.6) {
        p.x = cavityRight - 0.6;
        p.vx = -Math.abs(p.vx) * 0.45;
      }
    }
  }

  private spawnAmbientFromFlame(
    intensity: number,
    heatField: Float32Array,
    bounds: EmberContextBounds,
    asSparkle: boolean
  ): void {
    const { gridW, cavityLeft, cavityRight, hearthY } = bounds;
    const cavityW = Math.max(6, cavityRight - cavityLeft);

    let spawnX = cavityLeft + 2 + Math.random() * Math.max(2, cavityW - 4);
    let spawnY = hearthY - 4 - Math.random() * (6 + intensity * 12);

    for (let attempt = 0; attempt < 6; attempt++) {
      const cx = Math.floor(cavityLeft + 2 + Math.random() * Math.max(2, cavityW - 4));
      const minY = Math.max(4, Math.floor(hearthY - (10 + intensity * 18)));
      const maxY = Math.max(minY + 1, hearthY - 2);
      const cy = Math.floor(minY + Math.random() * (maxY - minY));
      const hVal = heatField[cy * gridW + cx];
      if (hVal > 0.42 && hVal < 0.96) {
        spawnX = cx + Math.random();
        spawnY = cy + Math.random();
        break;
      }
    }

    if (asSparkle) {
      this.pushParticle({
        kind: 'sparkle',
        x: spawnX,
        y: spawnY,
        prevX: spawnX,
        prevY: spawnY,
        vx: (Math.random() - 0.5) * 3.6,
        vy: -(3.0 + Math.random() * 4.5),
        size: 0.30 + Math.random() * 0.18,
        age: 0,
        maxAge: 1.5 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        wobbleFreq: 1.6 + Math.random() * 2.0,
        wobbleAmp: 2.5 + Math.random() * 2.8,
        baseHeat: 0.96,
      });
      return;
    }

    const isSpark = Math.random() < 0.24;
    this.pushParticle({
      kind: isSpark ? 'spark' : 'ember',
      x: spawnX,
      y: spawnY,
      prevX: spawnX,
      prevY: spawnY,
      vx: (Math.random() - 0.5) * (isSpark ? 8.5 : 3.2),
      vy: isSpark ? -(8.5 + Math.random() * 8.5) : -(2.6 + Math.random() * 3.4),
      size: isSpark ? 0.22 + Math.random() * 0.13 : 0.28 + Math.random() * 0.22,
      age: 0,
      maxAge: isSpark ? 0.75 + Math.random() * 0.95 : 2.5 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
      wobbleFreq: 1.2 + Math.random() * 2.0,
      wobbleAmp: isSpark ? 2.2 + Math.random() * 2.0 : 2.6 + Math.random() * 3.2,
      baseHeat: isSpark ? 0.92 + Math.random() * 0.1 : 0.76 + Math.random() * 0.2,
    });
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    bounds: EmberContextBounds,
    theme: MagicFireTheme = 'classic'
  ): void {
    if (this.particles.length === 0) return;

    const { gridW, gridH, cavityLeft, cavityRight, hearthY } = bounds;
    const cellW = displayW / gridW;
    const cellH = displayH / gridH;
    const cellSize = Math.min(cellW, cellH);
    const subSnap = Math.max(2, Math.round(cellSize / 3));

    const clipX = cavityLeft * cellW;
    const clipW = (cavityRight - cavityLeft + 1) * cellW;
    const clipH = hearthY * cellH;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, 0, clipW, clipH);
    ctx.clip();

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const lifeFrac = clamp(p.age / p.maxAge, 0, 1);

      const fadeIn = clamp(p.age / 0.14, 0, 1);
      const fadeOut = Math.pow(1 - lifeFrac, p.kind === 'spark' ? 1.25 : 1.5);

      const twinkleFreq = p.kind === 'sparkle' ? 11 : p.kind === 'spark' ? 17 : 6.5;
      const twinkle = 0.65 + 0.35 * Math.sin(this.simTime * twinkleFreq + p.phase);
      const alpha = clamp(fadeIn * fadeOut * (0.72 + twinkle * 0.28), 0, 1);
      if (alpha < 0.025) continue;

      const pxSize = Math.max(2, Math.round((p.size * cellSize * (1 - lifeFrac * 0.32)) / 2) * 2);
      const sx = Math.round((p.x * cellW) / subSnap) * subSnap;
      const sy = Math.round((p.y * cellH) / subSnap) * subSnap;

      // Burnt curling paper ash flake (charcoal pixel with faint glowing orange tip)
      if (p.kind === 'ash') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(38, 30, 32, ${(alpha * 0.85).toFixed(3)})`;
        ctx.fillRect(sx, sy, pxSize, Math.max(2, Math.round(pxSize * 0.65)));
        if (lifeFrac < 0.48) {
          ctx.fillStyle = `rgba(255, 118, 28, ${(alpha * (1 - lifeFrac * 1.9)).toFixed(3)})`;
          ctx.fillRect(sx, sy, Math.max(2, Math.round(pxSize * 0.4)), Math.max(2, Math.round(pxSize * 0.4)));
        }
        continue;
      }

      const temp = clamp(p.baseHeat * (1 - lifeFrac * 0.78) * (0.85 + twinkle * 0.2), 0.05, 1.0);
      const [r, g, b] = p.customRGB ?? sampleEmberRGB(temp, theme, this.simTime, p.phase);
      const cx = sx + pxSize * 0.5;
      const cy = sy + pxSize * 0.5;

      // Crisp 4-point twinkling pixel starlight sparkle
      if (p.kind === 'sparkle') {
        const arm = twinkle > 0.76 ? pxSize : Math.max(2, Math.round(pxSize * 0.5));
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.92).toFixed(3)})`;
        // Horizontal + vertical pixel star cross
        ctx.fillRect(sx - arm, sy, pxSize + arm * 2, pxSize);
        ctx.fillRect(sx, sy - arm, pxSize, pxSize + arm * 2);
        // Bright white pixel center
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.fillRect(sx, sy, pxSize, pxSize);
        continue;
      }

      // Tight subtle luminous halo around glowing embers & sparks
      const glowRadius = pxSize * (p.kind === 'spark' ? 1.8 : 2.1);
      const glowAlpha = alpha * (p.kind === 'spark' ? 0.24 : 0.17);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${glowAlpha.toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(${r}, ${Math.round(g * 0.58)}, ${Math.round(b * 0.25)}, ${(glowAlpha * 0.32).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.fillRect(cx - glowRadius, cy - glowRadius, glowRadius * 2, glowRadius * 2);

      if (p.kind === 'spark' && alpha > 0.18) {
        const tailX = Math.round((lerp(p.x, p.prevX, 0.75) * cellW) / subSnap) * subSnap;
        const tailY = Math.round((lerp(p.y, p.prevY, 0.75) * cellH) / subSnap) * subSnap;
        const tailSize = Math.max(2, Math.round(pxSize * 0.75));
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(${r}, ${Math.round(g * 0.75)}, ${Math.round(b * 0.45)}, ${(alpha * 0.38).toFixed(3)})`;
        ctx.fillRect(tailX, tailY, tailSize, tailSize);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillRect(sx, sy, pxSize, pxSize);
    }

    ctx.restore();
  }
}
