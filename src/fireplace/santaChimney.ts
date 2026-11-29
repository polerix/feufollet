/**
 * Procedural pixel-art Santa chimney cameo event!
 * Periodically tries coming down the chimney:
 * - If the fire is ON: gets singed, lets out a comical pixelated fart cloud
 *   that flares the flames, and shoots straight back up the chimney!
 * - If the fire is OFF: lands smoothly in the cool hearth, laughs cheerfully,
 *   touches the side of his nose with a twinkling glint, and ascends back up!
 */

import { isStockingSeason } from './progression';

export type SantaEventType = 'fart' | 'laugh';
export type SantaCoalDropKind = 'coal' | 'coal_bundle_16';

type SantaPhase = 'idle' | 'descending' | 'singed_fart' | 'fleeing' | 'laugh_nose' | 'ascending';

export interface SantaUpdateResult {
  eventTriggered: SantaEventType | null;
  coalDropped: SantaCoalDropKind | null;
  pan: number;
  fartXNorm: number;
  fartYNorm: number;
  noseXNorm: number;
  noseYNorm: number;
  coalXNorm: number;
  coalYNorm: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class SantaChimneyEvent {
  private phase: SantaPhase = 'idle';
  private phaseTime = 0;
  private cooldownSec: number;
  private yNorm = -0.22; // vertical center of Santa in normalized viewport coordinates
  private xNorm = 0.50;
  private eventFiredThisVisit = false;
  private coalDroppedThisVisit = false;
  private animTime = 0;
  private lastFireOn = true;

  constructor() {
    this.cooldownSec = 999999; // Driven by unified hourly ChimneyVisitorManager during holiday season (Nov 12 – Jan 23)
  }

  public triggerNow(): boolean {
    if (!isStockingSeason() || this.phase !== 'idle') return false;
    this.phase = 'descending';
    this.phaseTime = 0;
    this.yNorm = -0.18;
    this.xNorm = 0.48 + (Math.random() - 0.5) * 0.08;
    this.eventFiredThisVisit = false;
    this.coalDroppedThisVisit = false;
    return true;
  }

  public notifyFireToggled(isOn: boolean): void {
    this.lastFireOn = isOn;
  }

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  private rollCoalDrop(): SantaCoalDropKind {
    // 1 in 5 (20%) Santa visits drop a full bag of 16 coal!
    return Math.random() < 0.2 ? 'coal_bundle_16' : 'coal';
  }

  public update(dt: number, fireIsOn: boolean): SantaUpdateResult {
    const safeDt = Math.min(dt, 0.08);
    this.animTime += safeDt;

    const result: SantaUpdateResult = {
      eventTriggered: null,
      coalDropped: null,
      pan: clamp((this.xNorm - 0.5) * 1.4, -0.5, 0.5),
      fartXNorm: this.xNorm,
      fartYNorm: this.yNorm + 0.09,
      noseXNorm: this.xNorm,
      noseYNorm: this.yNorm - 0.05,
      coalXNorm: this.xNorm,
      coalYNorm: clamp(this.yNorm + 0.08, 0.14, 0.64),
    };

    // Santa ONLY appears during the holiday stocking season (Nov 12 – Jan 23)!
    if (!isStockingSeason()) {
      if (this.phase !== 'idle') {
        this.resetToIdle();
      }
      return result;
    }

    if (this.phase === 'idle') {
      return result;
    }

    this.phaseTime += safeDt;

    if (this.phase === 'descending') {
      // Slide down from top of firebox chimney
      const targetY = fireIsOn ? 0.34 : 0.62;
      const descendSpeed = fireIsOn ? 0.34 : 0.28;
      this.yNorm += descendSpeed * safeDt;

      if (this.yNorm >= targetY) {
        this.yNorm = targetY;
        this.phaseTime = 0;
        if (fireIsOn) {
          this.phase = 'singed_fart';
        } else {
          this.phase = 'laugh_nose';
        }
      }
      return result;
    }

    if (this.phase === 'singed_fart') {
      // Singed jump wiggle + comical fart + coal tumbles out of his sack!
      if (!this.eventFiredThisVisit && this.phaseTime >= 0.24) {
        this.eventFiredThisVisit = true;
        result.eventTriggered = 'fart';
        result.fartXNorm = this.xNorm;
        result.fartYNorm = this.yNorm + 0.08;
      }
      if (!this.coalDroppedThisVisit && this.phaseTime >= 0.42) {
        this.coalDroppedThisVisit = true;
        result.coalDropped = this.rollCoalDrop();
        result.coalXNorm = clamp(this.xNorm + (Math.random() - 0.5) * 0.14, 0.22, 0.78);
        result.coalYNorm = clamp(this.yNorm + 0.06, 0.18, 0.62);
      }
      if (this.phaseTime >= 1.35) {
        this.phase = 'fleeing';
        this.phaseTime = 0;
      }
      return result;
    }

    if (this.phase === 'fleeing') {
      // Shoots rapidly back up the chimney!
      this.yNorm -= 0.78 * safeDt;
      if (this.yNorm <= -0.24) {
        this.resetToIdle();
      }
      return result;
    }

    if (this.phase === 'laugh_nose') {
      // If the user suddenly lights the fire while Santa is standing there, abort straight to singed fart!
      if (fireIsOn) {
        this.phase = 'singed_fart';
        this.phaseTime = 0;
        this.eventFiredThisVisit = false;
        return result;
      }

      if (!this.eventFiredThisVisit && this.phaseTime >= 0.22) {
        this.eventFiredThisVisit = true;
        result.eventTriggered = 'laugh';
        result.noseXNorm = this.xNorm;
        result.noseYNorm = this.yNorm - 0.05;
      }
      if (!this.coalDroppedThisVisit && this.phaseTime >= 1.05) {
        this.coalDroppedThisVisit = true;
        result.coalDropped = this.rollCoalDrop();
        result.coalXNorm = clamp(this.xNorm + (Math.random() - 0.5) * 0.14, 0.22, 0.78);
        result.coalYNorm = clamp(this.yNorm + 0.04, 0.18, 0.64);
      }

      // First ~1.5s: jolly belly laugh; next ~1.7s: raises gloved hand to touch his nose & wink!
      if (this.phaseTime >= 3.3) {
        this.phase = 'ascending';
        this.phaseTime = 0;
      }
      return result;
    }

    if (this.phase === 'ascending') {
      // Magically floats back up the chimney
      this.yNorm -= 0.42 * safeDt;
      if (this.yNorm <= -0.24) {
        this.resetToIdle();
      }
      return result;
    }

    return result;
  }

  private resetToIdle(): void {
    this.phase = 'idle';
    this.phaseTime = 0;
    this.yNorm = -0.24;
    this.cooldownSec = 999999;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    cellSize: number,
    roomDarkness: number
  ): void {
    if (this.phase === 'idle') return;

    const px = Math.max(3, Math.round(cellSize * 0.46));
    const snap = (v: number) => Math.round(v / px) * px;

    const baseX = this.xNorm * displayW;
    let baseY = this.yNorm * displayH;

    // Expressive pixel animations per phase
    const isSinged = this.phase === 'singed_fart' || this.phase === 'fleeing';
    const isLaughing = this.phase === 'laugh_nose' && this.phaseTime < 1.55;
    const isTouchingNose = this.phase === 'laugh_nose' && this.phaseTime >= 1.55;

    let jitterX = 0;
    let bellyBounce = 0;
    if (isSinged) {
      jitterX = Math.round(Math.sin(this.animTime * 46) * 0.8) * px;
      baseY -= Math.abs(Math.sin(this.animTime * 22)) * px * 1.4;
    } else if (isLaughing) {
      bellyBounce = Math.round(Math.sin(this.animTime * 16) * 0.65) * px;
    }

    const cx = baseX + jitterX;
    const cy = baseY + bellyBounce;

    const put = (dxCells: number, dyCells: number, color: string, wCells = 1, hCells = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(snap(cx + dxCells * px), snap(cy + dyCells * px), px * wCells, px * hCells);
    };

    ctx.save();
    if (roomDarkness > 0.05) {
      ctx.globalAlpha = clamp(1 - roomDarkness * 0.45, 0.45, 1);
    }

    // 1. Comical pixelated green-yellow FART CLOUD when fire is ON!
    if (this.phase === 'singed_fart' && this.phaseTime >= 0.22) {
      const fAge = this.phaseTime - 0.22;
      const spread = Math.min(1, fAge * 2.4);
      const fade = clamp(1 - fAge * 0.85, 0, 1);
      if (fade > 0.04) {
        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        const puffY = 6 + spread * 4;
        const wobble = Math.round(Math.sin(this.animTime * 18) * 1.2);
        // Chunky pixel cartoon fart cloud
        put(-4 - Math.round(spread * 2), puffY, '#79a82b', 3, 2);
        put(-2 + wobble, puffY + 1, '#a9d93b', 5, 3);
        put(2 + Math.round(spread * 2), puffY, '#8cc232', 3, 2);
        put(-1, puffY + 2, '#d8f263', 3, 2);
        // Little floating stink pixels
        put(-5, puffY - 1, '#b7e048', 1, 1);
        put(4, puffY + 3, '#97cc35', 1, 1);
        ctx.restore();
      }
    }

    // 2. Santa's soot-dusted black boots (kicking when singed/fleeing!)
    const leftBootY = isSinged && Math.sin(this.animTime * 34) > 0 ? 6 : 7;
    const rightBootY = isSinged && Math.sin(this.animTime * 34) <= 0 ? 6 : 7;
    put(-4, leftBootY, '#141114', 3, 2);
    put(1, rightBootY, '#141114', 3, 2);
    // Red trouser cuffs above boots
    put(-4, leftBootY - 1, '#b81d24', 3, 1);
    put(1, rightBootY - 1, '#b81d24', 3, 1);

    // 3. Plump red coat + white fur hem + black belt & gold buckle
    put(-5, 0, '#12080a', 10, 7); // crisp pixel outline
    put(-4, 0, '#d9232e', 8, 6);  // bright red suit
    put(-3, 0, '#ef3640', 6, 4);  // firelit front belly highlight
    // White fur bottom coat trim
    put(-4, 5, '#f4efe6', 8, 1);
    // Vertical white center trim
    put(-1, 1, '#f4efe6', 2, 4);
    // Black leather belt & shining gold buckle
    put(-4, 3, '#171316', 8, 1);
    put(-1, 3, '#ffd24c', 2, 1);

    // 4. Arms & white-gloved hands
    if (isSinged) {
      // Arms thrown up in panic!
      put(-6, -3, '#d9232e', 2, 4);
      put(4, -3, '#d9232e', 2, 4);
      put(-6, -4, '#f4efe6', 2, 1); // raised mittens
      put(4, -4, '#f4efe6', 2, 1);
    } else if (isTouchingNose) {
      // Left arm at side, right arm raised so gloved finger taps the side of Santa's nose!
      put(-6, 1, '#d9232e', 2, 3);
      put(-6, 4, '#f4efe6', 2, 1);
      // Right arm raised up to nose!
      put(4, -1, '#d9232e', 2, 3);
      put(2, -3, '#d9232e', 2, 2);
      const tapShift = Math.sin(this.animTime * 11) > 0 ? 0 : 1;
      put(1 + tapShift * 0.4, -4, '#f4efe6', 2, 1); // gloved hand touching side of nose!
    } else {
      // Cheerful arms bouncing on plump belly while laughing
      const armY = isLaughing && Math.sin(this.animTime * 16) > 0 ? 0 : 1;
      put(-6, armY, '#d9232e', 2, 3);
      put(4, armY, '#d9232e', 2, 3);
      put(-6, armY + 3, '#f4efe6', 2, 1);
      put(4, armY + 3, '#f4efe6', 2, 1);
    }

    // 5. Head, rosy face, eyes, nose, and fluffy white beard
    put(-3, -6, '#f5c6a5', 6, 4); // face
    // Rosy cheeks
    put(-3, -4, '#eb8686', 1, 1);
    put(2, -4, '#eb8686', 1, 1);
    // Eyes (wide shocked when singed; winking when touching nose; jolly squinting when laughing!)
    if (isSinged) {
      put(-2, -5, '#ffffff', 1, 1);
      put(1, -5, '#ffffff', 1, 1);
    } else if (isTouchingNose) {
      put(-2, -5, '#171114', 1, 1); // open eye
      put(1, -5, '#d98c7a', 1, 1);  // cheerful wink!
    } else {
      put(-2, -5, '#171114', 1, 1);
      put(1, -5, '#171114', 1, 1);
    }
    // Rosy button nose
    put(-0.5, -4, '#e64c4c', 1, 1);

    // Fluffy white beard & mustache
    put(-4, -3, '#f7f3eb', 8, 2);
    put(-3, -1, '#f7f3eb', 6, 2);
    put(-2, 1, '#e6dfd3', 4, 1);
    // Open mouth when laughing or gasping
    if (isLaughing || isSinged) {
      put(-1, -2.5, '#6b181d', 2, 1);
    }

    // 6. Red Santa hat with white fur brim & dangling pom-pom
    put(-4, -7, '#f7f3eb', 8, 1); // white brim
    put(-3, -9, '#d9232e', 6, 2);
    put(-1, -10, '#d9232e', 4, 1);
    put(2, -10, '#b81d24', 2, 1);
    put(4, -9, '#f7f3eb', 2, 2); // fluffy white pom-pom

    // 7. Magical nose-tap twinkle star when touching his nose!
    if (isTouchingNose) {
      const twinkle = Math.sin(this.animTime * 15) > -0.2;
      if (twinkle) {
        put(0, -5, '#fff5a8', 1, 1);
        put(-1, -4, '#ffd24c', 1, 1);
        put(1, -4, '#ffd24c', 1, 1);
        put(0, -3, '#fff5a8', 1, 1);
      }
    }

    // 8. Tiny retro pixel caption bubble ("*PFFFT!*" or "HO HO!")
    ctx.font = `bold ${Math.max(9, Math.round(px * 2.1))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    if (this.phase === 'singed_fart' && this.phaseTime >= 0.22) {
      ctx.fillStyle = '#0d0709';
      ctx.fillText('*PFFFT!*', snap(cx + px * 0.5), snap(cy - 11.5 * px));
      ctx.fillStyle = '#c8f052';
      ctx.fillText('*PFFFT!*', snap(cx), snap(cy - 12 * px));
    } else if (isLaughing) {
      ctx.fillStyle = '#0d0709';
      ctx.fillText('HO HO HO!', snap(cx + px * 0.5), snap(cy - 11.5 * px));
      ctx.fillStyle = '#fff3b8';
      ctx.fillText('HO HO HO!', snap(cx), snap(cy - 12 * px));
    } else if (isTouchingNose) {
      ctx.fillStyle = '#0d0709';
      ctx.fillText('*TAP*', snap(cx + px * 0.5), snap(cy - 11.5 * px));
      ctx.fillStyle = '#ffd24c';
      ctx.fillText('*TAP*', snap(cx), snap(cy - 12 * px));
    }

    ctx.restore();
  }
}
