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

import { isSmileFood, SmileFoodId, StickToolKind } from './progression';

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
  private roastLevel = 0;    // 0 = fresh, 0.55 = golden perfection, 1.0 = charred, 1.25+ = burned up!
  private oneRingPower = 0;  // 0..1 intensity of The ONE Ring's heat-pulling & room-darkening aura
  private animTime = 0;

  // Flexible longer sausage spring physics (left & right dangling link ends)
  private lastTipX = 0.62;
  private lastTipY = 0.72;
  private tipVelX = 0;
  private tipVelY = 0;
  private wienerBendL = 0.42;
  private wienerVelL = 0;
  private wienerBendR = 0.48;
  private wienerVelR = 0;
  private wasRoastingHot = false;
  private pendingPerfectPullback: SmileFoodId | null = null;
  private gilded = false;

  // Dangling string & feathered pom-pom pendulum physics for the Cat Wand toy
  private wandFeatherX = 0.62;
  private wandFeatherY = 0.80;
  private wandVelX = 0;
  private wandVelY = 0;

  private isRoastableFood(tool: StickToolKind): tool is SmileFoodId {
    return isSmileFood(tool);
  }

  public setGilded(enabled: boolean): void {
    this.gilded = enabled;
  }

  public getWandFeatherNorm(): { x: number; y: number; active: boolean } {
    return {
      x: this.wandFeatherX,
      y: this.wandFeatherY,
      active: this.tool === 'cat_wand' && this.engage > 0.35,
    };
  }

  public setTool(nextTool: StickToolKind): void {
    if (this.tool !== nextTool) {
      this.tool = nextTool;
      this.roastLevel = 0;
      this.tipHeat = 0;
      this.wasRoastingHot = false;
      this.pendingPerfectPullback = null;
      this.wienerBendL = 0.42;
      this.wienerVelL = 0;
      this.wienerBendR = 0.48;
      this.wienerVelR = 0;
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
    // Pulling back a perfectly cooked marshmallow, s'more, or wiener just before it burns!
    if (
      this.isRoastableFood(this.tool) &&
      this.roastLevel >= 0.65 &&
      this.roastLevel < 1.24
    ) {
      this.pendingPerfectPullback = this.tool;
      this.roastLevel = 0;
      this.wasRoastingHot = false;
    }
    this.isHeld = false;
    this.isDraggingLog = false;
    this.idleTimer = 0;
  }

  public update(
    dt: number,
    localFireHeat: number,
    radiantHeatMult = 1.0
  ): {
    roastDelta: number;
    isHot: boolean;
    burnedUp: boolean;
    perfectCooked: SmileFoodId | null;
  } {
    const safeDt = Math.min(dt, 0.08);
    this.animTime += safeDt;

    const prevX = this.curX;
    const prevY = this.curY;
    const followRate = this.isHeld ? 24 : 14;
    this.curX = lerp(this.curX, this.targetX, clamp(safeDt * followRate, 0, 1));
    this.curY = lerp(this.curY, this.targetY, clamp(safeDt * followRate, 0, 1));

    // Track stick tip acceleration to drive flexible sausage flop & droop!
    const vx = (this.curX - prevX) / Math.max(0.004, safeDt);
    const vy = (this.curY - prevY) / Math.max(0.004, safeDt);
    const ax = clamp((vx - this.tipVelX) / Math.max(0.012, safeDt), -40, 40);
    const ay = clamp((vy - this.tipVelY) / Math.max(0.012, safeDt), -40, 40);
    this.tipVelX = vx * 0.72;
    this.tipVelY = vy * 0.72;
    this.lastTipX = this.curX;
    this.lastTipY = this.curY;

    if (this.tool === 'wiener') {
      // Gravity naturally makes both long ends droop downward; wagging the stick flops them flexily!
      const targetDroopL = 0.52 + Math.sin(this.animTime * 2.8) * 0.05;
      const targetDroopR = 0.56 + Math.cos(this.animTime * 2.5) * 0.05;
      const forceL = (targetDroopL - this.wienerBendL) * 42 - ay * 0.22 + ax * 0.16;
      const forceR = (targetDroopR - this.wienerBendR) * 38 - ay * 0.24 - ax * 0.18;
      this.wienerVelL = (this.wienerVelL + forceL * safeDt) * Math.exp(-5.2 * safeDt);
      this.wienerVelR = (this.wienerVelR + forceR * safeDt) * Math.exp(-5.0 * safeDt);
      this.wienerBendL = clamp(this.wienerBendL + this.wienerVelL * safeDt, -0.75, 1.35);
      this.wienerBendR = clamp(this.wienerBendR + this.wienerVelR * safeDt, -0.75, 1.35);
    }

    if (this.tool === 'cat_wand') {
      // Pendulum string physics: feather dangles ~0.11 below wand tip and swings organically!
      const restX = this.curX;
      const restY = clamp(this.curY + 0.115, 0.14, 0.92);
      const fx = (restX - this.wandFeatherX) * 34 - ax * 0.08;
      const fy = (restY - this.wandFeatherY) * 34 - ay * 0.06;
      this.wandVelX = (this.wandVelX + fx * safeDt) * Math.exp(-4.2 * safeDt);
      this.wandVelY = (this.wandVelY + fy * safeDt) * Math.exp(-4.2 * safeDt);
      this.wandFeatherX = clamp(this.wandFeatherX + this.wandVelX * safeDt, 0.06, 0.94);
      this.wandFeatherY = clamp(this.wandFeatherY + this.wandVelY * safeDt, 0.12, 0.93);
    } else {
      this.wandFeatherX = this.curX;
      this.wandFeatherY = clamp(this.curY + 0.115, 0.14, 0.92);
      this.wandVelX = 0;
      this.wandVelY = 0;
    }

    if (this.jabPhase > 0) {
      this.jabPhase = Math.max(0, this.jabPhase - safeDt * 5.2);
    }

    // Roasting sticks & One Ring linger longer so you can watch them toast or draw heat
    const idleLimit =
      this.tool === 'poker' ||
      this.tool === 'pointy_stick' ||
      this.tool === 'petting_hand' ||
      this.tool === 'monkey_hand'
        ? 1.05
        : this.tool === 'cat_wand'
        ? 1.65
        : 2.1;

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
    let burnedUp = false;
    let perfectCooked: SmileFoodId | null = null;

    if (this.pendingPerfectPullback) {
      perfectCooked = this.pendingPerfectPullback;
      this.pendingPerfectPullback = null;
    }

    const effectiveHeat = clamp(localFireHeat * clamp(radiantHeatMult, 0.7, 1.65), 0, 1.6);
    const isHot = this.engage > 0.72 && effectiveHeat > 0.22;

    // Pulling the stick out of the flames while food is in the perfectly cooked window right before burning!
    if (
      !perfectCooked &&
      this.wasRoastingHot &&
      !isHot &&
      this.isRoastableFood(this.tool) &&
      this.roastLevel >= 0.65 &&
      this.roastLevel < 1.24
    ) {
      perfectCooked = this.tool;
      this.roastLevel = 0;
    }

    if (
      this.tool !== 'poker' &&
      this.tool !== 'pointy_stick' &&
      this.tool !== 'petting_hand' &&
      this.tool !== 'cat_wand' &&
      this.tool !== 'monkey_hand' &&
      isHot
    ) {
      // One Ring burns more slowly so you can enjoy its heat-drawing power before melting away
      // High-heat dim coal boosts radiantHeatMult so food roasts rapidly over glowing embers!
      const rateScale = this.tool === 'one_ring' ? 0.42 : 1.0;
      roastDelta = safeDt * (0.09 + effectiveHeat * 0.22) * rateScale;
      const burnLimit = this.tool === 'one_ring' ? 1.32 : 1.24;
      this.roastLevel = Math.min(burnLimit + 0.05, this.roastLevel + roastDelta);

      const isConsumable =
        this.tool === 'marshmallow' ||
        this.tool === 'wiener' ||
        this.tool === 'smores' ||
        this.tool === 'chestnut' ||
        this.tool === 'apple' ||
        this.tool === 'bannock' ||
        this.tool === 'rat' ||
        this.tool === 'voodoo' ||
        this.tool === 'one_ring';

      if (isConsumable && this.roastLevel >= burnLimit) {
        burnedUp = true;
        this.roastLevel = 0;
        this.wasRoastingHot = false;
        this.pendingPerfectPullback = null;
        this.active = false;
        this.isHeld = false;
      }
    }

    this.wasRoastingHot = !burnedUp && isHot && this.isRoastableFood(this.tool);

    return { roastDelta, isHot, burnedUp, perfectCooked };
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

    const isWoodStick =
      this.tool !== 'poker' && this.tool !== 'one_ring' && this.tool !== 'petting_hand';
    const isBareHand = this.tool === 'petting_hand';

    // 1. Shaft (forged iron for Poker & ONE Ring; carved wood for sticks/wand; warm sleeve/arm for Petting Hand)
    for (let i = 0; i <= steps; i++) {
      const f = i / Math.max(1, steps);
      const sx = lerp(anchorX, tipX, f);
      const sy = lerp(anchorY, tipY, f);
      if (sx > displayW + px * 4 || sy > displayH + px * 4) continue;

      const distFromTipPx = (1 - f) * rodLen;
      const isNearTip = distFromTipPx < px * 5.5;
      const isCollar = !isWoodStick && !isBareHand && distFromTipPx > px * 11 && distFromTipPx < px * 13.5;

      if (isBareHand) {
        // Cozy knitted hearth sweater sleeve leading up to the Petting Hand
        const isCuff = distFromTipPx < px * 6;
        drawBlock(sx - perpX * px * 1.4, sy - perpY * px * 1.4, '#1b110d');
        drawBlock(sx, sy, isCuff ? '#d6a47c' : i % 4 === 0 ? '#6e2824' : '#8c362e');
        drawBlock(sx + perpX * px * 1.1, sy + perpY * px * 1.1, isCuff ? '#f0c49e' : '#ad4a3c');
      } else if (isWoodStick) {
        // Carved hazel/oak campfire roasting stick (gilded brass wrap on Pointy Stick when >= 35 smiles!)
        const knot = (i * 11) % 9 === 0;
        const gildedBand = this.gilded && this.tool === 'pointy_stick' && distFromTipPx > px * 7 && distFromTipPx < px * 10;
        drawBlock(sx - perpX * px, sy - perpY * px, '#2b150c');
        drawBlock(sx, sy, gildedBand ? '#e6b83c' : knot ? '#593018' : '#7a4523');
        drawBlock(
          sx + perpX * px,
          sy + perpY * px,
          gildedBand ? '#fff0a6' : f > 0.45 ? '#b8763e' : '#965c2e'
        );
      } else {
        // Forged black wrought-iron shaft (inlaid gold filigree when Gilded >= 35 smiles!)
        const goldInlay = this.gilded && this.tool === 'poker' && i % 6 === 0 && f > 0.25;
        const ironShade = goldInlay ? '#d9a52e' : (i * 7) % 5 === 0 ? '#1f1c22' : '#141216';
        drawBlock(sx - perpX * px, sy - perpY * px, '#080609');
        drawBlock(sx, sy, ironShade);

        if (f > 0.32) {
          const glowMix = clamp((f - 0.32) / 0.68, 0, 1);
          const hr = Math.round(lerp(42, rimR, glowMix * 0.85));
          const hg = Math.round(lerp(38, rimG, glowMix * 0.75));
          const hb = Math.round(lerp(44, rimB, glowMix * 0.6));
          drawBlock(sx + perpX * px, sy + perpY * px, goldInlay ? '#ffe788' : `rgb(${hr}, ${hg}, ${hb})`);
        } else {
          drawBlock(sx + perpX * px, sy + perpY * px, '#2b262f');
        }

        if (isCollar) {
          drawBlock(sx + perpX * px * 1.8, sy + perpY * px * 1.8, this.gilded ? '#ffd65c' : '#28232c');
          drawBlock(sx - perpX * px * 1.8, sy - perpY * px * 1.8, this.gilded ? '#9c6e14' : '#0b090d');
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
    } else if (this.tool === 'pointy_stick') {
      this.renderPointyStickHead(drawBlock, tipX, tipY, dirX, dirY, perpX, perpY, px);
    } else if (this.tool === 'petting_hand') {
      this.renderPettingHand(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'cat_wand') {
      this.renderCatWand(drawBlock, tipX, tipY, displayW, displayH, px);
    } else if (this.tool === 'monkey_hand') {
      this.renderMonkeyHand(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'marshmallow') {
      this.renderMarshmallow(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'wiener') {
      this.renderWiener(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'smores') {
      this.renderSmores(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'chestnut') {
      this.renderChestnut(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'apple') {
      this.renderApple(drawBlock, tipX, tipY, px);
    } else if (this.tool === 'bannock') {
      this.renderBannock(drawBlock, tipX, tipY, px);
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
    drawBlock(barbX, barbY, this.isDraggingLog ? '#ff9c38' : this.gilded ? '#ffd966' : '#241f28');
  }

  private renderPointyStickHead(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    tipX: number,
    tipY: number,
    dirX: number,
    dirY: number,
    perpX: number,
    perpY: number,
    px: number
  ): void {
    // Sharply whittled pale-heartwood spear point for skewering & picking up fallen hearth drops
    const paleWood = this.gilded
      ? '#f5d26b'
      : this.tipHeat > 0.25
      ? lerpRGB([232, 198, 146], [120, 62, 34], this.tipHeat)
      : '#e8c692';
    const brightTip = this.tipHeat > 0.3 ? '#ff9c38' : this.gilded ? '#fff6bd' : '#faf0d7';
    // Bark or gilded brass collar right behind whittled bevel
    drawBlock(tipX - dirX * px * 2.5 - perpX * px, tipY - dirY * px * 2.5 - perpY * px, this.gilded ? '#a67618' : '#2b150c');
    drawBlock(tipX - dirX * px * 2.5 + perpX * px, tipY - dirY * px * 2.5 + perpY * px, this.gilded ? '#ffe278' : '#b8763e');
    // Tapered carved wood bevel
    drawBlock(tipX - dirX * px * 1.2, tipY - dirY * px * 1.2, paleWood);
    drawBlock(tipX - dirX * px * 1.2 + perpX * px * 0.7, tipY - dirY * px * 1.2 + perpY * px * 0.7, brightTip);
    drawBlock(tipX, tipY, paleWood);
    drawBlock(tipX + dirX * px * 1.1, tipY + dirY * px * 1.1, brightTip);
    drawBlock(tipX + dirX * px * 2.1, tipY + dirY * px * 2.1, this.isDraggingLog ? '#ffd166' : brightTip);
  }

  private renderPettingHand(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const strokeWave = this.isHeld ? Math.sin(this.animTime * 16) * px * 0.55 : 0;
    const outline = '#26140e';
    const skinMid = '#e6ad82';
    const skinLight = '#f7cba6';
    const skinShade = '#c48358';

    // Warm open palm ready for gentle head & back rubs
    drawBlock(cx - px * 2.8, cy - px * 1.8, outline, 5.6, 4.4);
    drawBlock(cx - px * 2.2, cy - px * 1.2, skinMid, 4.4, 3.2);
    drawBlock(cx - px * 1.6, cy - px * 0.8, skinLight, 3.2, 1.8);
    drawBlock(cx - px * 2.0, cy + px * 1.2, skinShade, 4.0, 0.8);

    // Four gentle stroking fingers
    for (let f = 0; f < 4; f++) {
      const fx = cx - px * 2.3 + f * px * 1.35;
      const fLen = f === 1 || f === 2 ? 3.0 : 2.3;
      const fy = cy - px * (1.2 + fLen) + (f % 2 === 0 ? strokeWave : -strokeWave * 0.5);
      drawBlock(fx - px * 0.25, fy - px * 0.3, outline, 1.4, fLen + 0.6);
      drawBlock(fx, fy, skinLight, 0.95, fLen);
    }
    // Cozy warm thumb on left side
    drawBlock(cx - px * 3.8, cy - px * 0.4, outline, 1.8, 1.6);
    drawBlock(cx - px * 3.4, cy - px * 0.1, skinLight, 1.3, 1.0);
  }

  private renderCatWand(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    tipX: number,
    tipY: number,
    displayW: number,
    displayH: number,
    px: number
  ): void {
    const fx = this.wandFeatherX * displayW;
    const fy = this.wandFeatherY * displayH;

    // Brass eyelet ring at tip of wand
    drawBlock(tipX - px * 0.5, tipY - px * 0.5, '#ffd452', 1.4, 1.4);

    // Flexible dangling string (8 pixel segments with natural sag)
    const segs = 9;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const sag = Math.sin(t * Math.PI) * px * 2.2;
      const sx = lerp(tipX, fx, t);
      const sy = lerp(tipY, fy, t) + sag;
      drawBlock(sx, sy, i % 2 === 0 ? '#f4ead5' : '#d2c2a3', 0.8, 0.8);
    }

    // Tiny golden brass jingle bell right above the pom-pom
    drawBlock(fx - px * 0.8, fy - px * 1.8, '#2b1908', 2.0, 1.8);
    drawBlock(fx - px * 0.5, fy - px * 1.5, '#ffd84d', 1.4, 1.2);
    drawBlock(fx - px * 0.2, fy - px * 1.4, '#fff7c2', 0.6, 0.5);

    // Colorful teal, magenta & gold feathered pom-pom!
    const flutter = Math.sin(this.animTime * 12) * px * 0.5;
    drawBlock(fx - px * 2.2, fy - px * 0.6, '#1a0c12', 4.6, 4.0);
    drawBlock(fx - px * 1.8, fy - px * 0.2, '#ff4d8d', 3.8, 2.2);
    drawBlock(fx - px * 1.2, fy + px * 0.2, '#ff9ec2', 2.4, 1.2);
    // Dangling vibrant feathers
    drawBlock(fx - px * 2.0 + flutter, fy + px * 1.8, '#38e8d8', 1.3, 2.6);
    drawBlock(fx - px * 0.3 - flutter * 0.5, fy + px * 2.0, '#ffd84d', 1.3, 3.0);
    drawBlock(fx + px * 1.2 + flutter * 0.7, fy + px * 1.6, '#b86bff', 1.2, 2.4);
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
    const r = clamp(this.roastLevel, 0, 1.15);
    const skinCol =
      r < 0.8
        ? lerpRGB([212, 92, 66], [134, 42, 22], r / 0.8)
        : lerpRGB([134, 42, 22], [44, 16, 10], (r - 0.8) / 0.35);
    const highlightCol =
      r < 0.8
        ? lerpRGB([245, 142, 114], [184, 72, 42], r / 0.8)
        : lerpRGB([184, 72, 42], [72, 26, 16], (r - 0.8) / 0.35);
    const shadowCol = '#1d0b08';

    // Longer, flexible 11-segment curved campfire sausage that droops & flops under gravity and stick motion!
    const halfSegs = 5;
    for (let s = -halfSegs; s <= halfSegs; s++) {
      const t = Math.abs(s) / halfSegs; // 0 at skewer center, 1 at floppy tips
      const bend = s < 0 ? this.wienerBendL : this.wienerBendR;
      const sx = cx + s * px * 1.12;
      // Parabolic flexible droop along each side of the skewer
      const droopY = t * t * bend * px * 3.6;
      const sy = cy + droopY;
      const isTip = Math.abs(s) === halfSegs;

      // Dark outline casing
      drawBlock(sx - px * 0.5, sy - px * 1.4, shadowCol, 2, isTip ? 3 : 4);
      // Plump sausage body
      drawBlock(sx, sy - px * 0.9, skinCol, 1.3, isTip ? 2 : 3);
      if (!isTip) {
        drawBlock(sx, sy - px * 0.9, highlightCol, 1.2, 1);
      }

      // Blistered grill marks appear along the flexible sausage as it roasts!
      if (r > 0.25 && (s === -3 || s === -1 || s === 2)) {
        drawBlock(sx, sy, '#38120a', 1, 2);
      }
      if (r > 0.58 && (s === -4 || s === 1 || s === 3)) {
        drawBlock(sx, sy - px * 0.4, '#240b06', 1, 2);
      }
    }

    // Over-roasted sausage catches small flickering campfire flame tongues
    if (r > 0.98) {
      const fShift = Math.sin(this.animTime * 24) > 0 ? 0 : px;
      drawBlock(cx - px * 2, cy - px * 2.6, '#ff6814', 2, 2);
      drawBlock(cx + px + fShift * 0.5, cy - px * 3.4, '#ffe047', 1, 2);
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

  private renderChestnut(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1.15);
    const shellCol =
      r < 0.7
        ? lerpRGB([138, 66, 30], [92, 36, 16], r / 0.7)
        : lerpRGB([92, 36, 16], [34, 16, 10], (r - 0.7) / 0.45);
    const glossCol =
      r < 0.7
        ? lerpRGB([194, 112, 58], [142, 68, 30], r / 0.7)
        : lerpRGB([142, 68, 30], [64, 28, 16], (r - 0.7) / 0.45);
    const baseCol = lerpRGB([224, 192, 140], [164, 116, 56], Math.min(1, r));

    // Rounded teardrop woodland chestnut on skewer
    drawBlock(cx - px * 2.5, cy - px * 2.5, '#180c08', 5, 5);
    drawBlock(cx - px * 1, cy - px * 3.2, '#180c08', 2, 1);
    drawBlock(cx - px * 2, cy - px * 2, shellCol, 4, 4);
    drawBlock(cx - px * 0.5, cy - px * 2.8, shellCol, 1, 1);
    // Glossy mahogany highlight
    drawBlock(cx - px * 1.5, cy - px * 1.5, glossCol, 2, 1.5);
    // Pale tan nut base
    drawBlock(cx - px * 1.5, cy + px * 1, baseCol, 3, 1);
    // Scored golden roasted split seam appears as it cooks!
    if (r > 0.35) {
      drawBlock(cx - px * 0.5, cy - px * 1, r > 0.9 ? '#42200e' : '#f2c96b', 1.5, 1.5);
    }
    if (r > 0.98) {
      const fShift = Math.sin(this.animTime * 22) > 0 ? 0 : px;
      drawBlock(cx - px, cy - px * 4.5, '#ff6814', 2, 2);
      drawBlock(cx - px + fShift * 0.5, cy - px * 5.4, '#ffe047', 1, 2);
    }
  }

  private renderApple(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1.15);
    const skinCol =
      r < 0.7
        ? lerpRGB([214, 42, 42], [156, 48, 22], r / 0.7)
        : lerpRGB([156, 48, 22], [48, 18, 12], (r - 0.7) / 0.45);
    const shineCol =
      r < 0.7
        ? lerpRGB([250, 118, 102], [218, 112, 48], r / 0.7)
        : lerpRGB([218, 112, 48], [94, 42, 20], (r - 0.7) / 0.45);

    // Stem & tiny leaf on top
    drawBlock(cx - px * 0.5, cy - px * 3.8, '#5c3318', 1, 1.5);
    drawBlock(cx + px * 0.5, cy - px * 3.6, r > 0.65 ? '#6e5224' : '#58b848', 1.5, 1);
    // Crisp dark outline + plump ruby apple body
    drawBlock(cx - px * 3, cy - px * 2.5, '#1c0908', 6, 5.5);
    drawBlock(cx - px * 2.5, cy - px * 2, skinCol, 5, 4.5);
    drawBlock(cx - px * 1.8, cy - px * 1.5, shineCol, 1.5, 2);
    // Caramelized blister sheen as it bakes!
    if (r > 0.45) {
      drawBlock(cx + px * 0.5, cy, r > 0.9 ? '#2b1008' : '#e69b38', 1.5, 1.5);
    }
    if (r > 0.98) {
      const fShift = Math.sin(this.animTime * 23) > 0 ? 0 : px;
      drawBlock(cx - px, cy - px * 4.5, '#ff6814', 2, 2);
      drawBlock(cx - px + fShift * 0.5, cy - px * 5.5, '#ffe047', 1, 2);
    }
  }

  private renderBannock(
    drawBlock: (x: number, y: number, c: string, w?: number, h?: number) => void,
    cx: number,
    cy: number,
    px: number
  ): void {
    const r = clamp(this.roastLevel, 0, 1.15);
    const doughCol =
      r < 0.65
        ? lerpRGB([242, 228, 194], [212, 146, 62], r / 0.65)
        : lerpRGB([212, 146, 62], [58, 28, 14], (r - 0.65) / 0.5);
    const crustCol =
      r < 0.65
        ? lerpRGB([214, 192, 146], [164, 96, 32], r / 0.65)
        : lerpRGB([164, 96, 32], [32, 14, 8], (r - 0.65) / 0.5);

    // Campfire bannock dough twisted in 4 diagonal spirals around the skewer!
    for (let s = -2; s <= 1; s++) {
      const bx = cx + s * px * 1.4;
      const by = cy - px * 1.2 + (s % 2 === 0 ? 0 : px * 0.4);
      drawBlock(bx - px * 0.4, by - px * 0.5, '#1c1008', 2.2, 3.6);
      drawBlock(bx, by, doughCol, 1.5, 2.6);
      drawBlock(bx, by + px * 1.6, crustCol, 1.5, 1.0);
    }
    if (r > 0.98) {
      const fShift = Math.sin(this.animTime * 22) > 0 ? 0 : px;
      drawBlock(cx - px, cy - px * 3.8, '#ff6814', 2, 2);
      drawBlock(cx - px + fShift * 0.5, cy - px * 4.8, '#ffe047', 1, 2);
    }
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

    // Eerie violet-orange curse flames right before the voodoo doll burns up and releases its ghost!
    if (this.roastLevel > 0.92) {
      const fShift = Math.sin(this.animTime * 24) > 0 ? 0 : px;
      drawBlock(cx - px, cy - px * 6, '#d95cff', 2, 2);
      drawBlock(cx - px + fShift * 0.5, cy - px * 7, '#ffe066', 1, 2);
    }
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
