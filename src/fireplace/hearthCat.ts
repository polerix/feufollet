/**
 * Enormous, really fat hearth cat ("Competition, Cuddles & Familiar Gifts").
 * - NOT always present! Often offscreen ('away'), zooming in rapidly from the edge
 *   when a drop hits the hearth, when summoned by the Cat Wand toy, when chasing a
 *   tossed Spring Toy, or when strolling by periodically for belly/back rubs.
 * - Pet with the Petting Hand OR the Monkey Paw (spooky-cozy rubs!) to pull it onto
 *   your lap, make it purr, earn Cat Favor, and keep chimney visitors safe.
 * - Feed it dropped rats or a Rat on a Stick for huge Cat Favor (+22)!
 * - Toss a bouncy Spring Toy to keep the cat wildly chasing & batting until the spring
 *   skitters offscreen and gets lost.
 * - High Cat Favor yields Rare Gifts (Golden Coal, Double-Drop Charm, Goblin Lure)
 *   and at Loyal Familiar (>= 60 Favor), the cat stops stealing non-rat loot!
 */

import { FallingDropKind } from './fallingDrops';
import { CAT_GIFT_IDS, CatGiftId, StickToolKind } from './progression';

export type CatAudioEvent = 'purr' | 'snatch' | 'hiss' | 'meow' | 'leave' | 'boing' | 'bell' | 'gift';

export type CatState =
  | 'away'
  | 'zooming_in'
  | 'prowling'
  | 'wand_play'
  | 'chasing_spring'
  | 'petting'
  | 'dozing'
  | 'snatching'
  | 'leaving';

export interface CatSnatchTarget {
  id: number;
  kind: FallingDropKind;
  xNorm: number;
  yNorm: number;
}

export interface WandTarget {
  active: boolean;
  xNorm: number;
  yNorm: number;
}

export interface CatUpdateResult {
  audioEvents: Array<{ type: CatAudioEvent; pan: number }>;
  snatchedDropId: number | null;
  favorDelta: number;
  giftDrop: CatGiftId | null;
  callout: { text: string; xNorm: number; yNorm: number; color: string } | null;
}

interface PurrParticle {
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  age: number;
  kind: 'heart' | 'zzz' | 'fur' | 'sparkle';
}

interface ShadowAmbush {
  active: boolean;
  age: number;
  duration: number;
  targetXNorm: number;
  targetYNorm: number;
  isGoblin: boolean;
}

interface PawSnatch {
  targetId: number;
  kind: FallingDropKind;
  startXNorm: number;
  targetXNorm: number;
  targetYNorm: number;
  phase: 'reaching' | 'retracting';
  progress: number; // 0..1
  caughtItem: boolean;
}

interface PlayPawSwipe {
  startXNorm: number;
  targetXNorm: number;
  targetYNorm: number;
  progress: number; // 0..1..0
  rising: boolean;
}

interface SpringToy {
  active: boolean;
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  maxLife: number;
  colorIdx: number;
}

const SPRING_COLORS = ['#ff5a8a', '#44e0d8', '#ffd84a', '#a46bff', '#72f06c'];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class HearthCat {
  private state: CatState = 'away';
  private animTime = 0;

  // Presence along bottom rim: edgeHide = 1 means completely offscreen below/side; 0 = visible
  private edgeHide = 1.0;
  private awayTimer = 6.5;
  private visitDuration = 14.0;
  private zoomDestState: 'prowling' | 'snatching' | 'wand_play' | 'chasing_spring' = 'prowling';
  private pendingSnatch: CatSnatchTarget | null = null;

  // Shark-fin patrol position along the bottom edge (0.14..0.86)
  private xNorm = 0.72;
  private vx = -0.055;
  private backRise = 0.38;
  private askForRubsTimer = 3.0;

  // Grab & stroke petting state
  private grabXNorm = 0.5;
  private grabYNorm = 0.88;
  private lastStrokeX = 0.5;
  private lastStrokeY = 0.88;
  private strokeSpeed = 0;
  private idleHoldSec = 0;
  private purrPulseCooldown = 0;
  private petSessionSec = 0;
  private lapSettle = 0;
  private leaveTimer = 0;
  private pettingWithMonkeyPaw = false;

  // Contentment window (seconds remaining where cat dozes peacefully and lets visitors/drops alone)
  private contentTimer = 0;

  // Cat Favor (mirrored from persistent App state) & Gift meter
  private favor = 0;
  private giftAccumulator = 0;
  private favorFraction = 0;

  // Fast snatching paw state
  private paw: PawSnatch | null = null;
  private snatchCooldown = 1.4;

  // Playful batting paw for Cat Wand & Spring Toy
  private playPaw: PlayPawSwipe | null = null;
  private playBatCooldown = 0;
  private wandBellCooldown = 0;
  private wandLostInterestTimer = 0;

  // Bouncy Spring Toy state
  private spring: SpringToy = {
    active: false,
    xNorm: 0.5,
    yNorm: 0.78,
    vx: 0,
    vy: 0,
    spin: 0,
    age: 0,
    maxLife: 22,
    colorIdx: 0,
  };

  // Giant shadow cast behind the fire on the back bricks when scaring/grabbing goblins & visitors
  private shadow: ShadowAmbush = {
    active: false,
    age: 0,
    duration: 2.4,
    targetXNorm: 0.5,
    targetYNorm: 0.32,
    isGoblin: false,
  };

  // Floating pixel purr/zzz/sparkle particles
  private particles: PurrParticle[] = [];

  public setFavor(nextFavor: number): void {
    this.favor = Math.max(0, nextFavor);
  }

  public getFavor(): number {
    return this.favor;
  }

  public isSpringActive(): boolean {
    return this.spring.active;
  }

  /**
   * True when the cat is unpetted, undistracted & hunting (scares chimney visitors and zooms in to snatch drops).
   * Note: even when 'away', an unpetted cat will zoom in from offscreen to ambush visitors or snatch drops!
   */
  public isProwlingThreat(): boolean {
    if (
      this.state === 'petting' ||
      this.state === 'chasing_spring' ||
      this.state === 'wand_play' ||
      this.spring.active ||
      this.contentTimer > 0
    ) {
      return false;
    }
    return true;
  }

  public isBeingPetted(): boolean {
    return this.state === 'petting';
  }

  public isShadowActive(): boolean {
    return this.shadow.active;
  }

  public getContentSeconds(): number {
    return this.contentTimer;
  }

  public isVisibleOnRim(): boolean {
    return this.edgeHide < 0.92 || this.paw !== null || this.playPaw !== null;
  }

  /**
   * Tosses a colorful coiled Spring Toy across the hearth floor to distract the cat!
   */
  public tossSpring(): { tossed: boolean; pan: number } {
    const startLeft = Math.random() < 0.5;
    const startX = startLeft ? 0.16 : 0.84;
    this.spring = {
      active: true,
      xNorm: startX,
      yNorm: 0.64,
      vx: (startLeft ? 1 : -1) * (0.28 + Math.random() * 0.18),
      vy: -0.22 - Math.random() * 0.1,
      spin: 0,
      age: 0,
      maxLife: 19 + Math.random() * 8,
      colorIdx: Math.floor(Math.random() * SPRING_COLORS.length),
    };
    this.paw = null;
    this.pendingSnatch = null;
    if (this.state !== 'petting') {
      if (this.edgeHide > 0.35) {
        this.xNorm = startLeft ? 0.88 : 0.12;
        this.zoomDestState = 'chasing_spring';
        this.state = 'zooming_in';
      } else {
        this.state = 'chasing_spring';
      }
    }
    return { tossed: true, pan: clamp((startX - 0.5) * 1.4, -0.8, 0.8) };
  }

  /**
   * Feeds the cat a dropped rat (either dropped onto it or eaten by it) — awards +22 Cat Favor!
   */
  public feedRat(xNorm: number): { favorGain: number; gift: CatGiftId | null; pan: number } {
    const pan = clamp((xNorm - 0.5) * 1.4, -0.8, 0.8);
    this.contentTimer = clamp(this.contentTimer + 95, 0, 180);
    if (this.state === 'away') {
      this.xNorm = clamp(xNorm, 0.18, 0.82);
      this.edgeHide = 0.25;
      this.state = 'dozing';
    }
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        xNorm: clamp(xNorm, 0.16, 0.84) + (Math.random() - 0.5) * 0.1,
        yNorm: 0.86,
        vx: (Math.random() - 0.5) * 0.04,
        vy: -0.07 - Math.random() * 0.03,
        age: 0,
        kind: 'heart',
      });
    }
    const favorGain = 22;
    const gift = this.recordFavorEarned(favorGain);
    return { favorGain, gift, pan };
  }

  private recordFavorEarned(amount: number): CatGiftId | null {
    if (amount <= 0) return null;
    this.favor += amount;
    this.giftAccumulator += amount;
    if (this.giftAccumulator >= 30) {
      this.giftAccumulator -= 30;
      const pick = CAT_GIFT_IDS[Math.floor(Math.random() * CAT_GIFT_IDS.length)];
      for (let i = 0; i < 5; i++) {
        this.particles.push({
          xNorm: clamp(this.xNorm, 0.18, 0.82) + (Math.random() - 0.5) * 0.12,
          yNorm: 0.82,
          vx: (Math.random() - 0.5) * 0.05,
          vy: -0.08 - Math.random() * 0.04,
          age: 0,
          kind: 'sparkle',
        });
      }
      return pick;
    }
    return null;
  }

  /**
   * Triggers the giant looming cat shadow behind the fire when grabbing a goblin or scaring a visitor.
   */
  public triggerShadowAmbush(targetXNorm: number, targetYNorm: number, isGoblin: boolean): void {
    this.shadow = {
      active: true,
      age: 0,
      duration: isGoblin ? 2.75 : 2.2,
      targetXNorm: clamp(targetXNorm, 0.28, 0.72),
      targetYNorm: clamp(targetYNorm, 0.16, 0.52),
      isGoblin,
    };
  }

  /**
   * Evaluates shadow opacity (0..1) on the firebox back brick wall at normalized coords (xNorm, yNorm).
   */
  public sampleBackWallShadow(xNorm: number, yNorm: number): number {
    if (!this.shadow.active) return 0;

    const t = this.shadow.age / Math.max(0.01, this.shadow.duration);
    const fadeIn = clamp(t / 0.18, 0, 1);
    const fadeOut = clamp((1 - t) / 0.28, 0, 1);
    const envelope = fadeIn * fadeOut;
    if (envelope <= 0.01) return 0;

    const lungeCurve = Math.sin(clamp(t * 1.45, 0, 1) * Math.PI * 0.65);
    const bodyCx = lerp(0.5, this.shadow.targetXNorm, 0.45);
    const bodyCy = lerp(0.86, 0.56, lungeCurve);

    const bdx = (xNorm - bodyCx) / 0.23;
    const bdy = (yNorm - bodyCy) / 0.25;
    let cov = bdx * bdx + bdy * bdy <= 1.0 ? 1.0 : 0.0;

    const headCx = bodyCx + (this.shadow.targetXNorm - bodyCx) * 0.25;
    const headCy = bodyCy - 0.19;
    const hdx = (xNorm - headCx) / 0.105;
    const hdy = (yNorm - headCy) / 0.095;
    if (hdx * hdx + hdy * hdy <= 1.0) cov = 1.0;

    const earBaseY = headCy - 0.055;
    const earTipY = headCy - 0.155;
    if (yNorm >= earTipY && yNorm <= earBaseY) {
      const earFrac = (yNorm - earTipY) / Math.max(0.001, earBaseY - earTipY);
      const halfW = 0.008 + earFrac * 0.036;
      const leftEarX = headCx - 0.062;
      const rightEarX = headCx + 0.062;
      if (Math.abs(xNorm - leftEarX) <= halfW || Math.abs(xNorm - rightEarX) <= halfW) {
        cov = 1.0;
      }
    }

    const swipeT = clamp((t - 0.08) / 0.36, 0, 1);
    const retractT = clamp((t - 0.56) / 0.32, 0, 1);
    const reachAmt = Math.sin(swipeT * Math.PI * 0.5) * (1 - retractT * 0.72);

    const shoulderX = bodyCx + (this.shadow.targetXNorm >= bodyCx ? 0.1 : -0.1);
    const shoulderY = bodyCy - 0.06;
    const pawX = lerp(shoulderX, this.shadow.targetXNorm, reachAmt);
    const pawY = lerp(shoulderY, this.shadow.targetYNorm + 0.02, reachAmt);

    const segDx = pawX - shoulderX;
    const segDy = pawY - shoulderY;
    const segLenSq = Math.max(0.0001, segDx * segDx + segDy * segDy);
    const proj = clamp(((xNorm - shoulderX) * segDx + (yNorm - shoulderY) * segDy) / segLenSq, 0, 1);
    const closestX = shoulderX + segDx * proj;
    const closestY = shoulderY + segDy * proj;
    const armDist = Math.hypot(xNorm - closestX, (yNorm - closestY) * 0.85);
    const armRadius = lerp(0.058, 0.04, proj);
    if (armDist <= armRadius) cov = 1.0;

    const pawDist = Math.hypot((xNorm - pawX) / 0.058, (yNorm - pawY) / 0.052);
    if (pawDist <= 1.0) cov = 1.0;

    for (let c = -1; c <= 1; c++) {
      const clawX = pawX + c * 0.028;
      const clawY = pawY - 0.052;
      if (Math.abs(xNorm - clawX) <= 0.009 && yNorm >= clawY - 0.022 && yNorm <= pawY) {
        cov = 1.0;
      }
    }

    const tailSide = this.shadow.targetXNorm >= bodyCx ? -1 : 1;
    const tailX = bodyCx + tailSide * (0.21 + Math.sin(this.animTime * 4.5 + yNorm * 10) * 0.035);
    if (yNorm > bodyCy - 0.14 && yNorm < bodyCy + 0.18 && Math.abs(xNorm - tailX) <= 0.032) {
      cov = 1.0;
    }

    return cov * envelope * 0.92;
  }

  /**
   * Hit-tests the fat cat's visible shark-fin tail & chubby back along the bottom edge of the screen.
   */
  public hitTest(normX: number, normY: number): boolean {
    if (
      this.edgeHide > 0.65 ||
      this.state === 'away' ||
      this.state === 'leaving' ||
      this.state === 'snatching'
    ) {
      return false;
    }
    if (normY < 0.77) return false;
    const backSpan = this.state === 'dozing' ? 0.15 : 0.17;
    const tailX = this.xNorm + (this.vx >= 0 ? -0.07 : 0.07);
    const overBack = Math.abs(normX - this.xNorm) <= backSpan && normY >= 0.82;
    const overTail = Math.abs(normX - tailX) <= 0.09 && normY >= 0.78;
    return overBack || overTail;
  }

  public tryGrab(
    normX: number,
    normY: number,
    tool: StickToolKind
  ): {
    grabbed: boolean;
    rejectedTool?: boolean;
    fedRat?: boolean;
    creepyRubs?: boolean;
    favorGain?: number;
    gift?: CatGiftId | null;
    pan: number;
  } {
    const pan = clamp((normX - 0.5) * 1.4, -0.8, 0.8);
    if (!this.hitTest(normX, normY)) {
      return { grabbed: false, pan };
    }

    // Holding a Rat on a Stick right onto the cat feeds it immediately!
    if (tool === 'rat') {
      const fed = this.feedRat(normX);
      return {
        grabbed: false,
        fedRat: true,
        favorGain: fed.favorGain,
        gift: fed.gift,
        pan,
      };
    }

    // Only Petting Hand or Monkey Paw can pet the fat cat!
    if (tool !== 'petting_hand' && tool !== 'monkey_hand') {
      return { grabbed: false, rejectedTool: true, pan };
    }

    this.state = 'petting';
    this.pettingWithMonkeyPaw = tool === 'monkey_hand';
    this.edgeHide = 0;
    this.grabXNorm = clamp(normX, 0.16, 0.84);
    this.grabYNorm = clamp(normY, 0.72, 0.95);
    this.lastStrokeX = normX;
    this.lastStrokeY = normY;
    this.strokeSpeed = 0.28;
    this.idleHoldSec = 0;
    this.petSessionSec = 0;
    this.purrPulseCooldown = 0.05;
    this.paw = null;
    this.playPaw = null;
    return { grabbed: true, creepyRubs: this.pettingWithMonkeyPaw, pan };
  }

  public strokeTo(normX: number, normY: number): void {
    if (this.state !== 'petting') return;
    const dx = normX - this.lastStrokeX;
    const dy = normY - this.lastStrokeY;
    const dist = Math.hypot(dx, dy);
    this.lastStrokeX = normX;
    this.lastStrokeY = normY;

    this.grabXNorm = clamp(lerp(this.grabXNorm, normX, 0.12), 0.18, 0.82);
    this.grabYNorm = clamp(lerp(this.grabYNorm, Math.max(0.76, normY), 0.14), 0.76, 0.94);
    this.xNorm = lerp(this.xNorm, this.grabXNorm, 0.16);

    if (dist > 0.0025) {
      this.strokeSpeed = clamp(this.strokeSpeed + dist * 16, 0, 2.4);
      this.idleHoldSec = 0;
    }
  }

  public release(): { pan: number; satisfied: boolean } {
    const pan = clamp((this.xNorm - 0.5) * 1.4, -0.8, 0.8);
    if (this.state !== 'petting') return { pan, satisfied: this.contentTimer > 0 };

    const satisfied = this.contentTimer >= 20;
    this.state = 'leaving';
    this.leaveTimer = 1.0;
    return { pan, satisfied };
  }

  public update(
    dt: number,
    snatchCandidate: CatSnatchTarget | null,
    isDropStillAvailable: (id: number) => boolean,
    wandTarget: WandTarget | null = null
  ): CatUpdateResult {
    const safeDt = Math.min(dt, 0.08);
    this.animTime += safeDt;

    const res: CatUpdateResult = {
      audioEvents: [],
      snatchedDropId: null,
      favorDelta: 0,
      giftDrop: null,
      callout: null,
    };

    const addFavor = (pts: number) => {
      this.favorFraction += pts;
      const whole = Math.floor(this.favorFraction);
      if (whole > 0) {
        this.favorFraction -= whole;
        res.favorDelta += whole;
        const gift = this.recordFavorEarned(whole);
        if (gift && !res.giftDrop) {
          res.giftDrop = gift;
          res.audioEvents.push({ type: 'gift', pan: clamp((this.xNorm - 0.5) * 1.2, -0.7, 0.7) });
        }
      }
    };

    if (this.snatchCooldown > 0) {
      this.snatchCooldown = Math.max(0, this.snatchCooldown - safeDt);
    }
    if (this.playBatCooldown > 0) {
      this.playBatCooldown = Math.max(0, this.playBatCooldown - safeDt);
    }
    if (this.wandBellCooldown > 0) {
      this.wandBellCooldown = Math.max(0, this.wandBellCooldown - safeDt);
    }

    // Update looming back-wall shadow ambush
    if (this.shadow.active) {
      this.shadow.age += safeDt;
      if (this.shadow.age >= this.shadow.duration) {
        this.shadow.active = false;
      }
    }

    // Update contentment countdown when not actively being petted
    if (this.state !== 'petting' && this.contentTimer > 0) {
      this.contentTimer = Math.max(0, this.contentTimer - safeDt);
      if (this.contentTimer === 0 && this.state === 'dozing') {
        this.state = 'leaving';
        this.leaveTimer = 1.1;
      }
    }

    // Update playful batting paw animation
    if (this.playPaw) {
      if (this.playPaw.rising) {
        this.playPaw.progress += safeDt * 5.2;
        if (this.playPaw.progress >= 1) {
          this.playPaw.progress = 1;
          this.playPaw.rising = false;
        }
      } else {
        this.playPaw.progress -= safeDt * 4.2;
        if (this.playPaw.progress <= 0) {
          this.playPaw = null;
        }
      }
    }

    // Update bouncy Spring Toy physics
    if (this.spring.active) {
      const sp = this.spring;
      sp.age += safeDt;
      sp.spin += sp.vx * safeDt * 18;
      sp.vy += 1.45 * safeDt; // snappy gravity
      sp.xNorm += sp.vx * safeDt;
      sp.yNorm += sp.vy * safeDt;

      // Floor bounce along the lower hearth rim
      const floorY = 0.855;
      if (sp.yNorm >= floorY) {
        sp.yNorm = floorY;
        sp.vy = -Math.max(0.18, Math.abs(sp.vy) * 0.72);
        sp.vx *= 0.94;
        if (Math.abs(sp.vy) > 0.24) {
          res.audioEvents.push({ type: 'boing', pan: clamp((sp.xNorm - 0.5) * 1.4, -0.8, 0.8) });
        }
      }

      // Near end of life, let the spring skitter right offscreen and get lost!
      if (sp.age >= sp.maxLife - 2.2) {
        if (Math.abs(sp.vx) < 0.35) {
          sp.vx = (sp.xNorm < 0.5 ? -1 : 1) * 0.55;
        }
        if (sp.xNorm < -0.05 || sp.xNorm > 1.05 || sp.age >= sp.maxLife) {
          sp.active = false;
          res.callout = {
            text: 'SPRING TOY LOST!',
            xNorm: clamp(sp.xNorm, 0.14, 0.86),
            yNorm: 0.76,
            color: '#ffd180',
          };
          if (this.state === 'chasing_spring') {
            this.state = 'leaving';
            this.leaveTimer = 1.0;
          }
        }
      } else {
        // Bounce off hearth side walls while active
        if (sp.xNorm < 0.1) {
          sp.xNorm = 0.1;
          sp.vx = Math.abs(sp.vx) * 0.92 + 0.12;
          res.audioEvents.push({ type: 'boing', pan: -0.7 });
        } else if (sp.xNorm > 0.9) {
          sp.xNorm = 0.9;
          sp.vx = -(Math.abs(sp.vx) * 0.92 + 0.12);
          res.audioEvents.push({ type: 'boing', pan: 0.7 });
        }
      }
    }

    // Update floating particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += safeDt;
      p.xNorm += p.vx * safeDt;
      p.yNorm += p.vy * safeDt;
      if (p.age > 1.45) {
        this.particles.splice(i, 1);
      }
    }

    // --- PETTING STATE ---
    if (this.state === 'petting') {
      this.edgeHide = Math.max(0, this.edgeHide - safeDt * 5);
      this.lapSettle = clamp(this.lapSettle + safeDt * 3.4, 0, 1);
      this.strokeSpeed = Math.max(0, this.strokeSpeed - safeDt * 1.6);
      this.idleHoldSec += safeDt;

      if (this.strokeSpeed > 0.14) {
        this.petSessionSec += safeDt;
        const prevContent = this.contentTimer;
        this.contentTimer = clamp(this.contentTimer + safeDt * 72, 0, 180);
        addFavor(safeDt * 4.2);

        if (prevContent < 35 && this.contentTimer >= 35) {
          res.callout = {
            text: this.pettingWithMonkeyPaw ? 'CREEPY GOOD RUBS~ SAFE!' : 'PURRR~ VISITORS SAFE!',
            xNorm: this.xNorm,
            yNorm: 0.72,
            color: '#ffd670',
          };
        }

        this.purrPulseCooldown -= safeDt;
        if (this.purrPulseCooldown <= 0) {
          this.purrPulseCooldown = 0.48;
          res.audioEvents.push({
            type: 'purr',
            pan: clamp((this.xNorm - 0.5) * 1.3, -0.8, 0.8),
          });
          this.particles.push({
            xNorm: this.xNorm + (Math.random() - 0.5) * 0.12,
            yNorm: 0.84 - this.lapSettle * 0.06,
            vx: (Math.random() - 0.5) * 0.025,
            vy: -0.055 - Math.random() * 0.025,
            age: 0,
            kind: Math.random() < 0.7 ? 'heart' : 'fur',
          });
        }
      } else if (this.idleHoldSec > 2.3) {
        this.state = 'leaving';
        this.leaveTimer = 1.05;
        res.audioEvents.push({
          type: 'leave',
          pan: clamp((this.xNorm - 0.5) * 1.3, -0.8, 0.8),
        });
      }
      return res;
    }

    // --- LEAVING STATE (zooms/walks offscreen!) ---
    if (this.state === 'leaving') {
      this.lapSettle = clamp(this.lapSettle - safeDt * 2.6, 0, 1);
      this.leaveTimer -= safeDt;
      this.xNorm += (this.vx >= 0 ? 0.24 : -0.24) * safeDt;
      if (this.contentTimer > 20) {
        // Settles into cozy doze along corner instead of completely disappearing
        this.xNorm = clamp(this.xNorm, 0.16, 0.84);
        this.edgeHide = lerp(this.edgeHide, 0.08, safeDt * 3);
        if (this.leaveTimer <= 0) {
          this.lapSettle = 0;
          this.state = 'dozing';
        }
      } else {
        this.edgeHide = clamp(this.edgeHide + safeDt * 1.35, 0, 1);
        if (this.leaveTimer <= 0 || this.edgeHide >= 0.99) {
          this.lapSettle = 0;
          this.edgeHide = 1;
          this.state = 'away';
          this.awayTimer = 8 + Math.random() * 10;
        }
      }
      return res;
    }

    // --- ZOOMING IN RAPIDLY FROM OFFSCREEN ---
    if (this.state === 'zooming_in') {
      this.edgeHide = Math.max(0, this.edgeHide - safeDt * 4.8);
      let targetX = 0.5;
      if (this.zoomDestState === 'snatching' && this.pendingSnatch) {
        targetX = clamp(this.pendingSnatch.xNorm, 0.16, 0.84);
      } else if (this.zoomDestState === 'chasing_spring' && this.spring.active) {
        targetX = clamp(this.spring.xNorm, 0.16, 0.84);
      } else if (this.zoomDestState === 'wand_play' && wandTarget?.active) {
        targetX = clamp(wandTarget.xNorm, 0.16, 0.84);
      } else {
        targetX = this.xNorm < 0.5 ? 0.34 : 0.66;
      }

      const dx = targetX - this.xNorm;
      this.vx = dx >= 0 ? 0.45 : -0.45;
      this.xNorm += clamp(dx, -0.65 * safeDt, 0.65 * safeDt);

      if (this.edgeHide <= 0.04 && Math.abs(dx) < 0.14) {
        this.edgeHide = 0;
        if (this.zoomDestState === 'snatching' && this.pendingSnatch) {
          const cand = this.pendingSnatch;
          this.pendingSnatch = null;
          if (isDropStillAvailable(cand.id)) {
            this.startPawSnatch(cand);
          } else {
            this.state = 'leaving';
            this.leaveTimer = 0.85;
          }
        } else if (this.zoomDestState === 'chasing_spring' && this.spring.active) {
          this.state = 'chasing_spring';
        } else if (this.zoomDestState === 'wand_play' && wandTarget?.active) {
          this.state = 'wand_play';
          this.wandLostInterestTimer = 2.2;
        } else {
          this.state = 'prowling';
          this.visitDuration = 12 + Math.random() * 8;
          this.vx = this.xNorm > 0.5 ? -0.055 : 0.055;
        }
      }
      return res;
    }

    // --- CHASING BOUNCY SPRING TOY (TOTALLY DISTRACTED!) ---
    if (this.state === 'chasing_spring') {
      this.edgeHide = Math.max(0, this.edgeHide - safeDt * 4.5);
      if (!this.spring.active) {
        this.state = 'leaving';
        this.leaveTimer = 1.0;
        return res;
      }

      const sp = this.spring;
      const dx = sp.xNorm - this.xNorm;
      this.vx = dx >= 0 ? 0.38 : -0.38;
      this.xNorm = clamp(this.xNorm + clamp(dx, -0.52 * safeDt, 0.52 * safeDt), 0.14, 0.86);
      this.backRise = lerp(this.backRise, 0.72, safeDt * 4);
      addFavor(safeDt * 1.1);

      // Bat the spring whenever cat catches up to it!
      if (Math.abs(dx) < 0.11 && sp.yNorm > 0.72 && this.playBatCooldown <= 0) {
        this.playBatCooldown = 0.65 + Math.random() * 0.45;
        this.playPaw = {
          startXNorm: this.xNorm,
          targetXNorm: sp.xNorm,
          targetYNorm: sp.yNorm,
          progress: 0,
          rising: true,
        };
        // Launch spring across the hearth!
        const kickDir = sp.xNorm > 0.68 ? -1 : sp.xNorm < 0.32 ? 1 : Math.random() < 0.5 ? -1 : 1;
        sp.vx = kickDir * (0.34 + Math.random() * 0.24);
        sp.vy = -0.34 - Math.random() * 0.2;
        res.audioEvents.push({ type: 'boing', pan: clamp((sp.xNorm - 0.5) * 1.4, -0.8, 0.8) });
      }
      return res;
    }

    // --- PLAYING WITH CAT WAND TOY ---
    if (this.state === 'wand_play') {
      this.edgeHide = Math.max(0, this.edgeHide - safeDt * 4.5);
      if (wandTarget && wandTarget.active) {
        this.wandLostInterestTimer = 2.4;
        const dx = wandTarget.xNorm - this.xNorm;
        this.vx = dx >= 0 ? 0.28 : -0.28;
        this.xNorm = clamp(this.xNorm + clamp(dx, -0.38 * safeDt, 0.38 * safeDt), 0.14, 0.86);
        this.backRise = lerp(this.backRise, 0.85, safeDt * 3.5);
        this.contentTimer = clamp(this.contentTimer + safeDt * 24, 0, 180);
        addFavor(safeDt * 2.8);

        // Leap & bat playfully at the dangling feather!
        if (Math.abs(dx) < 0.16 && wandTarget.yNorm > 0.32 && this.playBatCooldown <= 0) {
          this.playBatCooldown = 0.78 + Math.random() * 0.45;
          this.playPaw = {
            startXNorm: this.xNorm,
            targetXNorm: wandTarget.xNorm,
            targetYNorm: clamp(wandTarget.yNorm, 0.42, 0.84),
            progress: 0,
            rising: true,
          };
          if (this.wandBellCooldown <= 0) {
            this.wandBellCooldown = 0.65;
            res.audioEvents.push({ type: 'bell', pan: clamp((wandTarget.xNorm - 0.5) * 1.3, -0.8, 0.8) });
          }
          if (Math.random() < 0.5) {
            this.particles.push({
              xNorm: wandTarget.xNorm,
              yNorm: wandTarget.yNorm,
              vx: (Math.random() - 0.5) * 0.04,
              vy: -0.055,
              age: 0,
              kind: 'heart',
            });
          }
        }
      } else {
        this.wandLostInterestTimer -= safeDt;
        if (this.wandLostInterestTimer <= 0) {
          this.state = this.contentTimer > 20 ? 'dozing' : 'prowling';
          this.visitDuration = 10;
        }
      }
      return res;
    }

    // --- SNATCHING A FALLEN DROP ---
    if (this.state === 'snatching' && this.paw) {
      this.edgeHide = Math.max(0, this.edgeHide - safeDt * 5);
      const p = this.paw;
      if (p.phase === 'reaching') {
        p.progress += safeDt * 3.2;
        if (p.progress >= 1) {
          p.progress = 1;
          p.phase = 'retracting';
          if (isDropStillAvailable(p.targetId)) {
            p.caughtItem = true;
            res.snatchedDropId = p.targetId;
            const pan = clamp((p.targetXNorm - 0.5) * 1.4, -0.8, 0.8);
            res.audioEvents.push({ type: 'snatch', pan });
            const itemWord =
              p.kind === 'rat'
                ? 'RAT'
                : p.kind === 'wiener'
                ? 'SAUSAGE'
                : p.kind === 'marshmallow'
                ? 'MARSHMALLOW'
                : p.kind === 'smores'
                ? "S'MORES"
                : p.kind === 'one_ring'
                ? 'THE RING'
                : p.kind === 'bag'
                ? 'BAG'
                : p.kind.toUpperCase();

            if (p.kind === 'rat') {
              // Eating a dropped rat also builds Cat Favor!
              addFavor(12);
              res.callout = {
                text: 'CHOMP! CAT ATE RAT (+FAVOR)',
                xNorm: p.targetXNorm,
                yNorm: Math.max(0.24, p.targetYNorm - 0.05),
                color: '#ffd180',
              };
            } else {
              res.callout = {
                text: `CAT SWIPED ${itemWord}!`,
                xNorm: p.targetXNorm,
                yNorm: Math.max(0.24, p.targetYNorm - 0.05),
                color: '#ff9c66',
              };
            }
          } else {
            res.callout = {
              text: 'TOO SLOW, CAT!',
              xNorm: p.targetXNorm,
              yNorm: Math.max(0.24, p.targetYNorm - 0.05),
              color: '#a8ff8c',
            };
          }
        }
      } else {
        p.progress -= safeDt * 2.6;
        if (p.progress <= 0) {
          this.paw = null;
          this.snatchCooldown = 2.4;
          // After snatching, zoom back offscreen quickly!
          this.state = 'leaving';
          this.leaveTimer = 0.85;
        }
      }
      return res;
    }

    // --- DOZING STATE (PETTED & HAPPY) ---
    if (this.state === 'dozing') {
      this.edgeHide = lerp(this.edgeHide, 0.08, safeDt * 3);
      this.lapSettle = Math.max(0, this.lapSettle - safeDt * 2);
      this.backRise = lerp(this.backRise, 0.52, safeDt * 1.8);
      // Even when dozing, waving the Cat Wand or tossing a Spring Toy wakes it playfully!
      if (this.spring.active) {
        this.state = 'chasing_spring';
        return res;
      }
      if (wandTarget && wandTarget.active) {
        this.state = 'wand_play';
        this.wandLostInterestTimer = 2.4;
        return res;
      }
      if (Math.random() < safeDt * 0.85) {
        this.particles.push({
          xNorm: this.xNorm + (Math.random() - 0.5) * 0.06,
          yNorm: 0.92,
          vx: 0.012,
          vy: -0.04,
          age: 0,
          kind: 'zzz',
        });
      }
      return res;
    }

    // Loyal Familiar check (>= 60 Favor): won't steal non-rat loot!
    const validSnatch =
      snatchCandidate &&
      this.snatchCooldown <= 0 &&
      this.contentTimer <= 0 &&
      (this.favor < 60 || snatchCandidate.kind === 'rat')
        ? snatchCandidate
        : null;

    // --- AWAY STATE (OFFSCREEN — ZOOMS IN ON DEMAND!) ---
    if (this.state === 'away') {
      this.edgeHide = 1;
      this.lapSettle = 0;

      // 1. Tossed Spring Toy immediately summons the cat!
      if (this.spring.active) {
        this.xNorm = this.spring.xNorm > 0.5 ? 0.14 : 0.86;
        this.zoomDestState = 'chasing_spring';
        this.state = 'zooming_in';
        return res;
      }

      // 2. Waving the Cat Wand attracts the cat from offscreen!
      if (wandTarget && wandTarget.active) {
        this.xNorm = wandTarget.xNorm > 0.5 ? 0.16 : 0.84;
        this.zoomDestState = 'wand_play';
        this.state = 'zooming_in';
        res.audioEvents.push({ type: 'meow', pan: clamp((wandTarget.xNorm - 0.5) * 1.2, -0.7, 0.7) });
        return res;
      }

      // 3. Fallen drop triggers a rapid zoom-in ambush!
      if (validSnatch) {
        this.xNorm = validSnatch.xNorm > 0.5 ? 0.92 : 0.08;
        this.pendingSnatch = validSnatch;
        this.zoomDestState = 'snatching';
        this.state = 'zooming_in';
        return res;
      }

      // 4. Periodic stroll onto the hearth rim asking for rubs
      this.awayTimer -= safeDt;
      if (this.awayTimer <= 0) {
        this.xNorm = Math.random() < 0.5 ? 0.14 : 0.86;
        this.zoomDestState = 'prowling';
        this.state = 'zooming_in';
      }
      return res;
    }

    // --- PROWLING STATE (SHARK-FIN PATROL ALONG BOTTOM RIM) ---
    this.edgeHide = Math.max(0, this.edgeHide - safeDt * 3.5);
    this.lapSettle = Math.max(0, this.lapSettle - safeDt * 2);

    if (this.spring.active) {
      this.state = 'chasing_spring';
      return res;
    }
    if (wandTarget && wandTarget.active) {
      this.state = 'wand_play';
      this.wandLostInterestTimer = 2.4;
      return res;
    }

    this.xNorm += this.vx * safeDt;
    if (this.xNorm <= 0.16) {
      this.xNorm = 0.16;
      this.vx = 0.052 + Math.random() * 0.022;
    } else if (this.xNorm >= 0.84) {
      this.xNorm = 0.84;
      this.vx = -(0.052 + Math.random() * 0.022);
    }

    this.askForRubsTimer -= safeDt;
    if (this.askForRubsTimer <= 0) {
      this.askForRubsTimer = 4.5 + Math.random() * 3.5;
    }
    const desiredRise = this.askForRubsTimer < 3.0 ? 0.84 : 0.38;
    this.backRise = lerp(this.backRise, desiredRise, safeDt * 1.4);

    if (validSnatch) {
      this.startPawSnatch(validSnatch);
      return res;
    }

    // After prowling for a bit without rubs, wander back offscreen so the cat isn't always present
    this.visitDuration -= safeDt;
    if (this.visitDuration <= 0) {
      this.state = 'leaving';
      this.leaveTimer = 1.05;
    }

    return res;
  }

  private startPawSnatch(cand: CatSnatchTarget): void {
    this.state = 'snatching';
    const startX = clamp(lerp(this.xNorm, cand.xNorm, 0.55), 0.16, 0.84);
    this.xNorm = startX;
    this.paw = {
      targetId: cand.id,
      kind: cand.kind,
      startXNorm: startX,
      targetXNorm: cand.xNorm,
      targetYNorm: cand.yNorm,
      phase: 'reaching',
      progress: 0,
      caughtItem: false,
    };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    cellSize: number,
    liveHeat: number,
    roomDarkness = 0
  ): void {
    const px = Math.max(3, Math.round(cellSize * 0.5));
    const snap = (v: number) => Math.round(v / px) * px;

    const fireWarm = clamp(0.65 + liveHeat * 0.35, 0.45, 1.05);
    const furOutline = '#170a08';
    const furDark = '#6e3112';
    const furBase = fireWarm > 0.82 ? '#c46322' : '#ad541c';
    const furStripe = '#4f200b';
    const furHighlight = '#eba04d';
    const furCream = '#f2d9b6';
    const pawPink = '#e89098';

    ctx.save();
    if (roomDarkness > 0.02) {
      ctx.globalAlpha = clamp(1 - roomDarkness * 0.52, 0.34, 1);
    }

    // 0. Render active bouncy Spring Toy!
    if (this.spring.active) {
      const sp = this.spring;
      const sx = snap(sp.xNorm * displayW);
      const sy = snap(sp.yNorm * displayH);
      const col = SPRING_COLORS[sp.colorIdx % SPRING_COLORS.length];
      const wobble = Math.sin(sp.spin) * px * 0.8;
      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(sx - px * 2, snap(0.865 * displayH), px * 4, px);
      // Coiled 4-ring colorful plastic cat spring
      for (let c = -2; c <= 1; c++) {
        const cx = sx + c * px * 1.1 + wobble * (c % 2 === 0 ? 0.5 : -0.5);
        const cy = sy + (c % 2 === 0 ? -px * 0.6 : px * 0.5);
        ctx.fillStyle = '#180c0a';
        ctx.fillRect(snap(cx - px * 0.6), snap(cy - px * 1.4), px * 1.8, px * 3.0);
        ctx.fillStyle = col;
        ctx.fillRect(snap(cx - px * 0.3), snap(cy - px), px * 1.2, px * 2.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(snap(cx - px * 0.3), snap(cy - px), px * 0.7, px * 0.7);
      }
    }

    // Helper to render a chunky tabby arm + splayed pink-pad paw
    const renderArmAndPaw = (
      baseX: number,
      baseY: number,
      tipX: number,
      tipY: number,
      caughtKind: FallingDropKind | null = null
    ) => {
      const dx = tipX - baseX;
      const dy = tipY - baseY;
      const len = Math.max(1, Math.hypot(dx, dy));
      const steps = Math.max(7, Math.ceil(len / (px * 1.4)));
      const nx = -dy / len;
      const ny = dx / len;

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const cx = baseX + dx * frac;
        const cy = baseY + dy * frac;
        const halfW = lerp(5.2, 3.1, frac) * px;
        const isStripe = i % 3 === 1;

        ctx.fillStyle = furOutline;
        ctx.fillRect(snap(cx - halfW - px), snap(cy - px * 1.4), snap(halfW * 2 + px * 2), px * 3);
        ctx.fillStyle = isStripe ? furStripe : furBase;
        ctx.fillRect(snap(cx - halfW), snap(cy - px), snap(halfW * 2), px * 2.2);
        ctx.fillStyle = furHighlight;
        ctx.fillRect(snap(cx + nx * (halfW * 0.55)), snap(cy + ny * (halfW * 0.55)), px * 1.2, px * 1.2);
      }

      const pawX = snap(tipX);
      const pawY = snap(tipY);
      const putPaw = (lx: number, ly: number, col: string, w = 1, h = 1) => {
        ctx.fillStyle = col;
        ctx.fillRect(pawX + Math.round(lx * px), pawY + Math.round(ly * px), Math.ceil(px * w), Math.ceil(px * h));
      };
      putPaw(-4.2, -3.5, furOutline, 8.4, 7.2);
      putPaw(-3.5, -2.8, furBase, 7, 5.8);
      putPaw(-3, -3.6, furCream, 1.8, 2);
      putPaw(-0.8, -4.1, furCream, 1.8, 2.2);
      putPaw(1.4, -3.6, furCream, 1.8, 2);
      putPaw(-1.8, -0.5, pawPink, 3.6, 2.2);
      putPaw(-2.6, -2.2, pawPink, 1.1, 1.1);
      putPaw(-0.5, -2.6, pawPink, 1.1, 1.1);
      putPaw(1.6, -2.2, pawPink, 1.1, 1.1);

      if (caughtKind) {
        const preyCol =
          caughtKind === 'rat'
            ? '#846858'
            : caughtKind === 'one_ring'
            ? '#ffe05c'
            : caughtKind === 'marshmallow'
            ? '#faf4e8'
            : '#d15c44';
        putPaw(-1.5, -4.8, '#170a08', 3.4, 2.4);
        putPaw(-1, -4.3, preyCol, 2.4, 1.5);
      }
    };

    // 1. Snatching paw
    if (this.paw) {
      const p = this.paw;
      const ease = p.phase === 'reaching'
        ? 1 - Math.pow(1 - p.progress, 2.4)
        : Math.pow(p.progress, 1.6);
      const baseX = p.startXNorm * displayW;
      const baseY = displayH + px * 4;
      const tipX = lerp(baseX, p.targetXNorm * displayW, ease);
      const tipY = lerp(baseY, p.targetYNorm * displayH, ease);
      renderArmAndPaw(baseX, baseY, tipX, tipY, p.caughtItem && p.phase === 'retracting' ? p.kind : null);
    }

    // 1b. Playful batting paw (Cat Wand or Spring Toy)
    if (this.playPaw) {
      const pp = this.playPaw;
      const ease = Math.sin(pp.progress * Math.PI * 0.5);
      const baseX = pp.startXNorm * displayW;
      const baseY = displayH + px * 3;
      const tipX = lerp(baseX, pp.targetXNorm * displayW, ease);
      const tipY = lerp(baseY, pp.targetYNorm * displayH, ease);
      renderArmAndPaw(baseX, baseY, tipX, tipY, null);
    }

    // 2. Bottom-edge Shark-Fin Tail + Enormous Fat Back (slides smoothly offscreen via edgeHide!)
    if (this.edgeHide < 0.99) {
      const hideOffsetY = this.edgeHide * px * 17;
      const catCx = snap(this.xNorm * displayW);
      const dir = this.vx >= 0 ? 1 : -1;
      const purrVib =
        this.state === 'petting' && this.strokeSpeed > 0.12
          ? Math.round(Math.sin(this.animTime * 42) * 0.55) * px
          : 0;
      const breath = Math.sin(this.animTime * (this.state === 'dozing' ? 1.8 : 2.9)) * px * 0.65;

      // 2a. Slow Shark-Fin Striped Tail cruising along the bottom edge
      const tailAnchorX = catCx - dir * px * (this.state === 'petting' ? 14 : 11);
      const tailBaseY = displayH + px * 1.5 + hideOffsetY;
      const tailSwaySpeed =
        this.state === 'chasing_spring' || this.state === 'wand_play'
          ? 5.2
          : this.state === 'dozing'
          ? 1.1
          : 2.1;
      const tailSway = Math.sin(this.animTime * tailSwaySpeed) * px * 3.4;
      const tailHeightPx = (this.state === 'dozing' ? 8.5 : 12.8) * px;
      const tailSegs = 9;
      for (let s = 0; s <= tailSegs; s++) {
        const frac = s / tailSegs;
        const curveX =
          tailAnchorX +
          tailSway * frac * frac -
          dir * Math.sin(frac * Math.PI * 0.72) * px * 3.8;
        const segY = tailBaseY - frac * tailHeightPx + breath * 0.35;
        const rad = lerp(2.7, 1.35, frac);
        const isRing = s % 2 === 1;

        ctx.fillStyle = furOutline;
        ctx.fillRect(
          snap(curveX - (rad + 0.7) * px),
          snap(segY - (rad + 0.5) * px),
          Math.ceil((rad * 2 + 1.4) * px),
          Math.ceil((rad * 1.8 + 1.0) * px)
        );
        ctx.fillStyle = s >= tailSegs - 1 ? furCream : isRing ? furStripe : furBase;
        ctx.fillRect(
          snap(curveX - rad * px),
          snap(segY - rad * 0.75 * px),
          Math.ceil(rad * 2 * px),
          Math.ceil(rad * 1.5 * px)
        );
        if (!isRing && s < tailSegs - 1) {
          ctx.fillStyle = furHighlight;
          ctx.fillRect(snap(curveX - rad * 0.4 * px), snap(segY - rad * 0.7 * px), px, px);
        }
      }

      // 2b. Huge Fat Curved Back Dome rising along bottom edge
      const totalRiseCells =
        this.state === 'petting'
          ? lerp(7.5, 15.5, this.lapSettle)
          : this.state === 'dozing'
          ? 8.5
          : this.state === 'wand_play' || this.state === 'chasing_spring'
          ? 7.8
          : lerp(3.8, 7.8, this.backRise);
      const bodyHalfWCells = this.state === 'petting' ? 17 : 14;
      const domeTopY = displayH - totalRiseCells * px + breath + purrVib + hideOffsetY;

      for (let row = 0; row <= Math.ceil(totalRiseCells + 3); row++) {
        const rowFrac = clamp(row / Math.max(4, totalRiseCells + 1), 0, 1);
        const widthScale = Math.sqrt(Math.max(0.05, 1 - Math.pow(1 - rowFrac, 2.25)));
        const hw = Math.max(3, Math.round(bodyHalfWCells * widthScale));
        const ry = snap(domeTopY + row * px);
        if (ry > displayH + px * 2) break;

        ctx.fillStyle = furOutline;
        ctx.fillRect(catCx - (hw + 1) * px, ry, (hw * 2 + 2) * px, px + 1);
        ctx.fillStyle = row <= 1 ? furHighlight : row < 5 ? furBase : furDark;
        ctx.fillRect(catCx - hw * px, ry, hw * 2 * px, px + 1);

        if (row >= 1 && row <= 12) {
          const stripeSpacing = 5;
          for (let sx = -hw + 2; sx <= hw - 2; sx += stripeSpacing) {
            const wobble = Math.round(Math.sin(row * 0.45 + sx * 0.2) * 0.6);
            ctx.fillStyle = furStripe;
            ctx.fillRect(catCx + (sx + wobble) * px, ry, px * 2, px + 1);
          }
        }

        if (row === 1 || row === 2) {
          ctx.fillStyle = '#ffc470';
          ctx.fillRect(catCx - Math.round(hw * 0.55) * px, ry, Math.round(hw * 1.1) * px, px);
        }
      }

      // 2c. Perky ears peeking up during wand/spring play OR blissed-out head while petting!
      if (this.lapSettle > 0.28 || this.state === 'wand_play' || this.state === 'chasing_spring') {
        const isPlayPeek = this.lapSettle <= 0.28;
        const headAlpha = isPlayPeek ? 1 : clamp((this.lapSettle - 0.28) / 0.45, 0, 1);
        ctx.save();
        ctx.globalAlpha *= headAlpha;
        const hx = catCx + dir * px * (isPlayPeek ? 5 : 9);
        const hy = snap(domeTopY + px * (isPlayPeek ? 3.5 : 2.5));
        const putH = (lx: number, ly: number, col: string, w = 1, h = 1) => {
          ctx.fillStyle = col;
          ctx.fillRect(hx + Math.round(lx * px), hy + Math.round(ly * px), Math.ceil(px * w), Math.ceil(px * h));
        };
        // Pointed ears
        putH(-4.5, -5, furOutline, 3, 3.5);
        putH(1.5, -5, furOutline, 3, 3.5);
        putH(-4, -4.2, furBase, 2, 2.5);
        putH(2, -4.2, furBase, 2, 2.5);
        putH(-3.4, -3.5, pawPink, 1, 1.3);
        putH(2.4, -3.5, pawPink, 1, 1.3);
        // Round chubby cheeks & forehead
        putH(-5.2, -2.5, furOutline, 10.4, 7.6);
        putH(-4.5, -2, furBase, 9, 6.6);
        putH(-4, 1.6, furCream, 8, 2.8);
        putH(-1.6, -2, furStripe, 0.9, 2);
        putH(-0.2, -2, furStripe, 0.9, 2.2);
        putH(1.2, -2, furStripe, 0.9, 2);
        if (isPlayPeek) {
          // Wide dilated excited green-gold hunter eyes!
          putH(-3.4, -0.2, '#b8ff6b', 2.2, 2.0);
          putH(1.2, -0.2, '#b8ff6b', 2.2, 2.0);
          putH(-2.8, 0.1, '#120808', 1.2, 1.4);
          putH(1.7, 0.1, '#120808', 1.2, 1.4);
        } else {
          // Happy squinted `^ ^` eyes while being petted!
          putH(-3.2, 0.4, '#1b0c08', 2.2, 0.9);
          putH(1.0, 0.4, '#1b0c08', 2.2, 0.9);
        }
        putH(-0.6, 1.8, pawPink, 1.4, 1);
        putH(-1.6, 2.8, '#381910', 1.2, 0.8);
        putH(0.5, 2.8, '#381910', 1.2, 0.8);
        ctx.restore();
      }
    }

    // 3. Floating purr hearts, Zzz & rare gift sparkles
    for (const pt of this.particles) {
      const alpha = clamp(1 - pt.age / 1.45, 0, 1);
      const x = snap(pt.xNorm * displayW);
      const y = snap(pt.yNorm * displayH);
      ctx.save();
      ctx.globalAlpha *= alpha;
      if (pt.kind === 'heart') {
        ctx.fillStyle = '#ff6b8b';
        ctx.fillRect(x - px, y - px, px, px);
        ctx.fillRect(x + px, y - px, px, px);
        ctx.fillRect(x - px, y, px * 3, px);
        ctx.fillRect(x, y + px, px, px);
      } else if (pt.kind === 'zzz') {
        ctx.font = `${Math.max(10, Math.round(px * 2.1))}px "Silkscreen", monospace`;
        ctx.fillStyle = '#ffe599';
        ctx.fillText('z', x, y);
      } else if (pt.kind === 'sparkle') {
        ctx.fillStyle = '#ffe866';
        ctx.fillRect(x, y - px, px, px * 3);
        ctx.fillRect(x - px, y, px * 3, px);
      } else {
        ctx.fillStyle = '#ffd180';
        ctx.fillRect(x, y, px, px);
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
