/**
 * Pixelated black wrought-iron fire poker & unlockable roasting-stick tool renderer.
 * Supports:
 * - Black Iron Fire Poker (default: pokes, nudges, cracks, and hooks/drags logs)
 * - Monkey Hand on a Stick (grabs & repositions decorations, or holds them in the fire to burn!)
 * - Marshmallow on a Stick (toasts white -> golden -> charred -> flaming)
 * - Wiener on a Stick (roasts with dark grill marks & sizzle)
 * - S'mores on a Stick (graham, melting chocolate & gooey toasted mallow)
 * - Rat on a Stick (classic pixel dungeon tavern skewer)
 * - Voodoo Doll on a Stick (stitched burlap doll that jitters & throws violet sparks)
 * - The ONE Ring on a Stick (draws all fire heat inward, burns wood faster, darkens the room)
 *
 * Slides in smoothly on click/hold and retracts completely off-screen when unused.
 */

import { StickToolKind } from './progression';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRGB(a: [number, number, number], b: [number, number, number], t: number): string {
  const f = clamp(t, 0, 1);
  return `rgb(${Math.round(lerp(a[0], b[0], f))}, ${Math.round(lerp(a[1], b[1], f))}, ${Math.round(lerp(a[2], b[2], f))})`;
}

export class IronFirePoker {
  private tool: StickToolKind = 'poker';
  private active = false;
  private isHeld = false;
  private isDraggingLog = false;

  private targetX = 0.62;
  private targetY = 0.72;
  private curX = 0.62;
  private curY = 0.72;

  private engage = 0;        // 0 = completely off-screen, 1 = fully extended
  private idleTimer = 0;
  private jabPhase = 0;
  private tipHeat = 0;
  private roastLevel = 0;    // 0 = fresh, 0.55 = golden perfection, 1.0 = charred, 1.2 = flaming!
  private oneRingPower = 0;  // 0..1 intensity of The ONE Ring's heat-pulling & room-darkening aura
  private animTime = 0;

  public setTool(nextTool: StickToolKind): void {
    if (this.tool !== nextTool) {
      this.tool = nextTool;
      this.roastLevel = 0;
      this.tipHeat = 0;
    }
  }

  public getTool(): StickToolKind {
    return this.tool;
  }

  public getRoastLevel(): number {
    return this.roastLevel;
  }

  public getOneRingPower(): number {
    return this.oneRingPower;
  }

  public resetRoast(): void {
    this.roastLevel = 0;
  }

  public isVisible(): boolean {
    return this.engage > 0.005;
  }

  public getNormalizedTip(): { x: number; y: number } {
    return { x: this.curX, y: this.curY };
  }

  public activateAt(normX: number, normY: number): void {
    const nx = clamp(normX, 0.06, 0.94);
    const ny = clamp(normY, 0.08, 0.94);

    if (this.engage < 0.05) {
      this.curX = nx;
      this.curY = ny;
    }

    this.targetX = nx;
    this.targetY = ny;
    this.active = true;
    this.isHeld = true;
    this.idleTimer = 0;
  }

  public moveTo(normX: number, normY: number, draggingLog: boolean): void {
    this.targetX = clamp(normX, 0.06, 0.94);
    this.targetY = clamp(normY, 0.08, 0.94);
    this.isDraggingLog = draggingLog;
    this.active = true;
    this.idleTimer = 0;
  }

  public triggerJab(): void {
    this.jabPhase = 1.0;
    this.idleTimer = 0;
  }

  public release(): void {
    this.isHeld = false;
    this.isDraggingLog = false;
    this.idleTimer = 0;
  }

  public update(dt: number, localFireHeat: number): { roastDelta: number; isHot: boolean } {
    const safeDt = Math.min(dt, 0.08);
    this.animTime += safeDt;

    const followRate = this.isHeld ? 24 : 14;
    this.curX = lerp(this.curX, this.targetX, clamp(safeDt * followRate, 0, 1));
    this.curY = lerp(this.curY, this.targetY, clamp(safeDt * followRate, 0, 1));

    if (this.jabPhase > 0) {
      this.jabPhase = Math.max(0, this.jabPhase - safeDt * 5.2);
    }

    // Roasting sticks & One Ring linger longer so you can watch them toast or draw heat
    const idleLimit = this.tool === 'poker' || this.tool === 'monkey_hand' ? 1.05 : 2.1;

    if (this.isHeld) {
      this.engage = Math.min(1, this.engage + safeDt * 7.8);
      this.idleTimer = 0;
    } else if (this.active) {
      this.engage = Math.min(1, this.engage + safeDt * 7.2);
      this.idleTimer += safeDt;
      if (this.idleTimer > idleLimit) {
        this.active = false;
      }
    } else if (this.engage > 0) {
      this.engage = Math.max(0, this.engage - safeDt * 2.8);
    }

    const heatingTarget = this.engage > 0.7 ? clamp((localFireHeat - 0.25) * 1.3, 0, 1) : 0;
    const heatRate = heatingTarget > this.tipHeat ? 0.65 : 0.9;
    this.tipHeat = lerp(this.tipHeat, heatingTarget, clamp(safeDt * heatRate, 0, 1));

    // Ramp The ONE Ring's dark-room & heat-vortex power smoothly whenever extended near the fire
    const ringTarget =
      this.tool === 'one_ring' && this.engage > 0.35
        ? clamp(this.engage * (0.42 + localFireHeat * 0.75), 0.35, 1.0)
        : 0;
    const ringRate = ringTarget > this.oneRingPower ? 1.35 : 1.8;
    this.oneRingPower = lerp(this.oneRingPower, ringTarget, clamp(safeDt * ringRate, 0, 1));
    if (this.oneRingPower < 0.005) this.oneRingPower = 0;

    let roastDelta = 0;
    const isHot = this.engage > 0.72 && localFireHeat > 0.22;
    if (this.tool !== 'poker' && this.tool !== 'monkey_hand' && isHot) {
      roastDelta = safeDt * (0.09 + localFireHeat * 0.22);
      this.roastLevel = Math.min(1.25, this.roastLevel + roastDelta);
    }

    return { roastDelta, isHot };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    cellSize: number,
    liveHeat: number,
    fireTintRGB: [number, number, number] = [232, 126, 44]
  ): void {
    if (this.engage <= 0.005) return;

    const ease = 1 - Math.pow(1 - this.engage, 3);
    const px = Math.max(3, Math.round(cellSize * 0.42));
    const snap = (v: number) => Math.round(v / px) * px;

    const anchorX = displayW * 1.14;
    const anchorY = displayH * 1.16;

    const rawTipX = this.curX * displayW;
    const rawTipY = this.curY * displayH;

    const dxFull = rawTipX - anchorX;
    const dyFull = rawTipY - anchorY;
    const fullDist = Math.max(1, Math.hypot(dxFull, dyFull));
    const dirX = dxFull / fullDist;
    const dirY = dyFull / fullDist;

    const perpX = -dirY;
    const perpY = dirX;

    // Subtle spooky jitter for Voodoo Doll when heated
    const voodooJitter =
      this.tool === 'voodoo' && this.tipHeat > 0.15
        ? Math.sin(this.animTime * 42) * px * 0.55 * this.tipHeat
        : 0;

    const jabOffset = Math.sin(this.jabPhase * Math.PI) * cellSize * 1.15;
    const tipX = lerp(anchorX, rawTipX, ease) + dirX * jabOffset + perpX * voodooJitter;
    const tipY = lerp(anchorY, rawTipY, ease) + dirY * jabOffset + perpY * voodooJitter;

    const rodLen = Math.hypot(tipX - anchorX, tipY - anchorY);
    const steps = Math.ceil(rodLen / (px * 0.72));

    const fireReflect = clamp(0.35 + liveHeat * 0.65, 0.3, 1.0);
    const rimR = Math.round(lerp(56, fireTintRGB[0], fireReflect));
    const rimG = Math.round(lerp(48, fireTintRGB[1], fireReflect));
    const rimB = Math.round(lerp(54, fireTintRGB[2], fireReflect));

    const drawBlock = (wx: number, wy: number, color: string, wCells = 1, hCells = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(snap(wx), snap(wy), px * wCells, px * hCells);
    };

    ctx.save();

    const isWoodStick = this.tool !== 'poker' && this.tool !== 'one_ring';

    // 1. Shaft (forged black iron for Poker & ONE Ring; carved wooden skewer for roasting items)
    for (let i = 0; i <= steps; i++) {
      const f = i / Math.max(1, steps);
      const sx = lerp(anchorX, tipX, f);
      const sy = lerp(anchorY, tipY, f);
      if (sx > displayW + px * 4 || sy > displayH + px * 4) continue;

      const distFromTipPx = (1 - f) * rodLen;
      const isNearTip = distFromTipPx < px * 5.5;
      const isCollar = !isWoodStick && distFromTipPx > px * 11 && distFromTipPx < px * 13.5;

      if (isWoodStick) {
        // Carved hazel/oak campfire roasting stick
        const knot = (i * 11) % 9 === 0;
        drawBlock(sx - perpX * px, sy - perpY * px, '#2b150c');
        drawBlock(sx, sy, knot ? '#593018' : '#7a4523');
        drawBlock(sx + perpX * px, sy + perpY * px, f > 0.45 ? '#b8763e' : '#965c2e');
      } else {
        // Forged black wrought-iron shaft
        const ironShade = (i * 7) % 5 === 0 ? '#1f1c22' : '#141216';
        drawBlock(sx - perpX * px, sy - perpY * px, '#080609');
        drawBlock(sx, sy, ironShade);

        if (f > 0.32) {
          const glowMix = clamp((f - 0.32) / 0.68, 0, 1);
          const hr = Math.round(lerp(42, rimR, glowMix * 0.85));
          const hg = Math.round(lerp(38, rimG, glowMix * 0.75));
          const hb = Math.round(lerp(44, rimB, glowMix * 0.6));
          drawBlock(sx + perpX * px, sy + perpY * px, `rgb(${hr}, ${hg}, ${hb})`);
        } else {
          drawBlock(sx + perpX * px, sy + perpY * px, '#2b262f');
        }

        if (isCollar) {
          drawBlock(sx + perpX * px * 1.8, sy + perpY * px * 1.8, '#28232c');
          drawBlock(sx - perpX * px * 1.8, sy - perpY * px * 1.8, '#0b090d');
        }

        if (isNearTip && this.tipHeat > 0.08) {
          const tLocal = clamp(1 - distFromTipPx / (px * 5.5), 0, 1) * this.tipHeat;
          drawBlock(sx, sy, lerpRGB([24, 18, 22], [240, 92, 24], tLocal));
        }
      }
    }

    // 2. Render tool head at (tipX, tipY)
    if (this.tool === 'poker') {
      this.renderPokerHead(drawBlock, tipX, tipY, dirX, dirY, perpX, perpY, px, rimR, rimG, rimB);
    } else if (this.tool === 'monkey_hand') {
      this.renderMonkeyHand(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'marshmallow') {
      this.renderMarshmallow(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'wiener') {
      this.renderWiener(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'smores') {
      this.renderSmores(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'rat') {
      this.renderRat(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'voodoo') {
      this.renderVoodooDoll(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'one_ring') {
      this.renderOneRing(ctx, drawBlock, tipX, tipY, px);
    }

    ctx.restore();
  }

  private renderPokerHead(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    tipX: number,
    tipY: number,
    dirX: number,
    dirY: number,
    perpX: number,
    perpY: number,
    px: number,
    rimR: number,
    rimG: number,
    rimB: number
  ): void {
    const tipColor =
      this.tipHeat > 0.12
        ? lerpRGB([36, 28, 32], [255, 128, 34], this.tipHeat)
        : '#1a171d';

    drawBlock(tipX + dirX * px, tipY + dirY * px, tipColor);
    drawBlock(tipX + dirX * px * 2, tipY + dirY * px * 2, this.tipHeat > 0.2 ? '#ff9633' : '#2d2833');

    const hookBaseX = tipX - dirX * px * 3.2;
    const hookBaseY = tipY - dirY * px * 3.2;
    const hookDirX = -perpX;
    const hookDirY = -perpY;
    for (let h = 1; h <= 4; h++) {
      const hx = hookBaseX + hookDirX * px * h;
      const hy = hookBaseY + hookDirY * px * h;
      drawBlock(hx - dirX * px, hy - dirY * px, '#09070a');
      drawBlock(hx, hy, h >= 3 && this.tipHeat > 0.15 ? tipColor : '#151218');
      if (h === 2 || h === 3) {
        drawBlock(hx + dirX * px * 0.8, hy + dirY * px * 0.8, `rgb(${rimR}, ${rimG}, ${rimB})`);
      }
    }
    const barbX = hookBaseX + hookDirX * px * 4 - dirX * px;
    const barbY = hookBaseY + hookDirY * px * 4 - dirY * px;
    drawBlock(barbX, barbY, this.isDraggingLog ? '#ff9c38' : '#241f28');
  }

  private renderMonkeyHand(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const clutching = this.isDraggingLog;
    const furDark = '#3a2013';
    const furMid = '#633a22';
    const palmTan = '#c9976f';
    const nailCol = '#21120c';

    // Furry monkey wrist cuff tied to stick with red twine
    drawBlock(cx - px * 1, cy + px * 2, '#9e2626', 3, 1);
    drawBlock(cx - px * 1.5, cy + px * 1, furDark, 4, 1);

    // Palm base
    drawBlock(cx - px * 2.5, cy - px * 1.5, '#170b07', 5, 4);
    drawBlock(cx - px * 2, cy - px * 1, furMid, 4, 3);
    drawBlock(cx - px * 1.5, cy - px * 0.5, palmTan, 3, 2);

    if (clutching) {
      // Fingers curled tightly inward clutching a decoration!
      drawBlock(cx - px * 2, cy - px * 2, furMid, 4, 1);
      drawBlock(cx - px * 2, cy - px * 1, palmTan, 1, 1);
      drawBlock(cx - px * 0.5, cy - px * 1, palmTan, 1, 1);
      drawBlock(cx + px * 1, cy - px * 1, palmTan, 1, 1);
      // Curling opposable thumb
      drawBlock(cx - px * 3, cy, palmTan, 2, 1);
      drawBlock(cx - px * 2, cy - px * 2, nailCol, 1, 1);
      drawBlock(cx + px * 1, cy - px * 2, nailCol, 1, 1);
    } else {
      // Four creepy-cute outstretched monkey fingers ready to grab decor!
      drawBlock(cx - px * 2.5, cy - px * 3.5, furMid, 1, 2);
      drawBlock(cx - px * 2.5, cy - px * 4, palmTan, 1, 1);
      drawBlock(cx - px * 1, cy - px * 4, furMid, 1, 3);
      drawBlock(cx - px * 1, cy - px * 4.5, palmTan, 1, 1);
      drawBlock(cx + px * 0.5, cy - px * 3.8, furMid, 1, 3);
      drawBlock(cx + px * 0.5, cy - px * 4.3, palmTan, 1, 1);
      drawBlock(cx + px * 2, cy - px * 3, furMid, 1, 2);
      drawBlock(cx + px * 2, cy - px * 3.5, palmTan, 1, 1);
      // Thumb sticking out to the left
      drawBlock(cx - px * 3.5, cy - px * 0.5, palmTan, 2, 1);
      drawBlock(cx - px * 4, cy - px * 1, nailCol, 1, 1);
    }
  }

  private renderMarshmallow(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = this.roastLevel;
    // White -> golden toasted -> deep crispy char
    const bodyCol =
      r < 0.55
        ? lerpRGB([252, 248, 240], [218, 148, 68], r / 0.55)
        : lerpRGB([218, 148, 68], [52, 24, 14], (r - 0.55) / 0.55);
    const shadeCol =
      r < 0.55
        ? lerpRGB([214, 200, 186], [156, 86, 32], r / 0.55)
        : lerpRGB([156, 86, 32], [26, 12, 8], (r - 0.55) / 0.55);

    // Outline shadow + puffy pixel marshmallow cylinder
    drawBlock(cx - px * 2.5, cy - px * 2.5, '#180d09', 5, 5);
    drawBlock(cx - px * 2, cy - px * 2, bodyCol, 4, 4);
    drawBlock(cx - px * 2, cy + px * 1, shadeCol, 4, 1);
    drawBlock(cx - px * 1, cy - px * 1, r < 0.7 ? '#fffaf0' : '#733418', 2, 1);

    // If over-toasted, marshmallow catches a tiny flickering campfire flame!
    if (r > 0.98) {
      const fShift = Math.sin(this.animTime * 22) > 0 ? 0 : px;
      drawBlock(cx - px, cy - px * 4, '#ff6814', 2, 2);
      drawBlock(cx - px + fShift * 0.5, cy - px * 5, '#ffe047', 1, 2);
    }
  }

  private renderWiener(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1);
    const skinCol = lerpRGB([209, 92, 68], [134, 42, 24], r);
    const highlightCol = lerpRGB([242, 138, 112], [184, 72, 42], r);

    // Plump angled pixel campfire hotdog
    drawBlock(cx - px * 3.5, cy - px * 1.5, '#1d0b08', 7, 4);
    drawBlock(cx - px * 3, cy - px * 1, skinCol, 6, 3);
    drawBlock(cx - px * 2, cy - px * 1, highlightCol, 4, 1);
    // Grill char stripes appear as it roasts!
    if (r > 0.25) {
      drawBlock(cx - px * 2, cy, '#38120a', 1, 2);
      drawBlock(cx, cy - px * 0.5, '#38120a', 1, 2);
    }
    if (r > 0.58) {
      drawBlock(cx + px * 2, cy, '#240b06', 1, 2);
    }
  }

  private renderSmores(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1);
    const mallowCol = lerpRGB([250, 244, 232], [198, 124, 52], r);
    const grahamCol = lerpRGB([214, 154, 78], [148, 86, 34], r * 0.65);

    // Outline
    drawBlock(cx - px * 3, cy - px * 3, '#1a0c08', 6, 6);
    // Top graham cracker
    drawBlock(cx - px * 2.5, cy - px * 2.5, grahamCol, 5, 1);
    // Melting dark chocolate layer
    drawBlock(cx - px * 2.5, cy - px * 1.5, '#472114', 5, 1);
    if (r > 0.35) {
      // Ooey-gooey chocolate drip!
      drawBlock(cx - px * 1.5, cy - px * 0.5, '#3b190e', 1, 2);
    }
    // Gooey marshmallow center
    drawBlock(cx - px * 2.5, cy - px * 0.5, mallowCol, 5, 2);
    // Bottom graham cracker
    drawBlock(cx - px * 2.5, cy + px * 1.5, grahamCol, 5, 1);
  }

  private renderRat(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1);
    const bodyCol = lerpRGB([132, 104, 88], [92, 42, 22], r);
    const bellyCol = lerpRGB([168, 140, 122], [126, 64, 34], r);

    // Classic pixel dungeon tavern rat on a skewer
    drawBlock(cx - px * 3.5, cy - px * 2, '#170d0a', 7, 4);
    // Body
    drawBlock(cx - px * 2.5, cy - px * 1.5, bodyCol, 5, 3);
    drawBlock(cx - px * 1.5, cy + px * 0.5, bellyCol, 3, 1);
    // Pointy pixel snout & tiny ear
    drawBlock(cx - px * 3.5, cy - px * 0.5, bodyCol, 1, 2);
    drawBlock(cx - px * 4, cy, '#d98c8c', 1, 1); // pink nose
    drawBlock(cx - px * 2.5, cy - px * 2.5, '#c98888', 1, 1); // ear
    drawBlock(cx - px * 2.8, cy - px * 0.5, '#120808', 1, 1); // eye
    // Curled pixel tail trailing right
    drawBlock(cx + px * 2.5, cy, '#b57b76', 2, 1);
    drawBlock(cx + px * 4, cy + px, '#b57b76', 1, 1);
  }

  private renderVoodooDoll(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1);
    const burlap = lerpRGB([194, 154, 102], [116, 68, 42], r * 0.7);
    const darkBurlap = lerpRGB([142, 106, 64], [74, 38, 22], r * 0.7);

    // Head
    drawBlock(cx - px * 2, cy - px * 4.5, '#170c0a', 4, 4);
    drawBlock(cx - px * 1.5, cy - px * 4, burlap, 3, 3);
    // Button eyes (glow violet when heated!)
    const eyeCol = this.tipHeat > 0.25 ? '#e066ff' : '#1b1116';
    drawBlock(cx - px * 1.2, cy - px * 3.3, eyeCol, 1, 1);
    drawBlock(cx + px * 0.4, cy - px * 3.3, eyeCol, 1, 1);
    // Stitched torso & outstretched arms
    drawBlock(cx - px * 3, cy - px * 1, darkBurlap, 6, 1);
    drawBlock(cx - px * 1.5, cy - px * 1, burlap, 3, 3);
    // Little legs
    drawBlock(cx - px * 1.5, cy + px * 2, darkBurlap, 1, 2);
    drawBlock(cx + px * 0.5, cy + px * 2, darkBurlap, 1, 2);
    // Colored voodoo pins sticking out
    drawBlock(cx + px * 1.5, cy - px * 2.5, '#ff3b5c', 1, 1);
    drawBlock(cx - px * 2.5, cy - px * 2, '#52c4ff', 1, 1);
  }

  private renderOneRing(
    ctx: CanvasRenderingContext2D,
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const heat = clamp(Math.max(this.tipHeat, this.roastLevel * 0.75), 0, 1);
    const goldOuter = lerpRGB([222, 168, 32], [255, 224, 96], heat);
    const goldBright = lerpRGB([255, 224, 92], [255, 252, 206], heat);

    // Subtle fiery aura when held in the flames
    if (heat > 0.12) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 136, 20, ${(heat * 0.34).toFixed(3)})`;
      ctx.fillRect(Math.round(cx - px * 4), Math.round(cy - px * 4), px * 8, px * 8);
      ctx.restore();
    }

    // Hollow pixel gold band (top, bottom, left, right arcs)
    drawBlock(cx - px * 2, cy - px * 2.5, goldOuter, 4, 1);
    drawBlock(cx - px * 1, cy - px * 2.5, goldBright, 2, 1);
    drawBlock(cx - px * 2, cy + px * 1.5, goldOuter, 4, 1);
    drawBlock(cx - px * 2.5, cy - px * 1.5, goldOuter, 1, 3);
    drawBlock(cx + px * 1.5, cy - px * 1.5, goldOuter, 1, 3);

    // Glowing fiery Elvish-style pixel rune glints appearing when heated in the hearth!
    if (heat > 0.18) {
      const runeShift = Math.floor(this.animTime * 8) % 4;
      const runeCol = heat > 0.55 ? '#ff5900' : '#ff9914';
      drawBlock(cx - px * 2 + runeShift * px, cy - px * 2.5, runeCol, 1, 1);
      drawBlock(cx + px * 1 - runeShift * px, cy + px * 1.5, runeCol, 1, 1);
      // Orbiting fiery script glint pixels
      const angle = this.animTime * 3.4;
      const ox = Math.cos(angle) * px * 3.5;
      const oy = Math.sin(angle) * px * 3.5;
      drawBlock(cx + ox, cy + oy, '#ff7714', 1, 1);
      drawBlock(cx - ox, cy - oy, '#ffd24c', 1, 1);
    }
  }
}
