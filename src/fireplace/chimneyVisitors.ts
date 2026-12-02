/**
 * Unified Chimney Visitor Coordinator & Procedural Pixel-Art Creature Renderer.
 * - Santa ONLY appears on December 25.
 * - On ordinary days: Dubbi the house elf, Rolf goblin, Oswald the bat,
 *   Phatto the burglar, Crispy the squirrel, and Sizzle the exploding cockroach.
 * - Strictly no more than one chimney visitor per hour (persisted timestamp).
 * - Catching a visitor with their matching stick lets you drag them with
 *   gravity-pivot pendulum physics around the exact grab origin, pin them to the
 *   hearth, or burn them in the flames so they only return tomorrow!
 */

import {
  BurnedVisitorsMap,
  getLocalDateKey,
  isChristmasDay,
  isStockingSeason,
  PinnedVisitorsMap,
  PinnedVisitorState,
  StickToolKind,
  VISITOR_CATALOG,
  VISITOR_COOLDOWN_MS,
  VISITOR_IDS,
  VisitorId,
} from './progression';
import { SantaChimneyEvent, SantaCoalDropKind, SantaEventType } from './santaChimney';

export type VisitorAudioEvent =
  | SantaEventType
  | 'arrive'
  | 'dodge'
  | 'catch'
  | 'pin'
  | 'burn'
  | 'explode';

export interface VisitorUpdateFx {
  audioEvents: Array<{ type: VisitorAudioEvent; pan: number }>;
  sparkBursts: Array<{ normX: number; normY: number; count: number; color?: [number, number, number] }>;
  ashBursts: Array<{ normX: number; normY: number; count: number }>;
  flareBoost: number;
  spawnedNowMs: number | null;
  pinnedChanged: PinnedVisitorsMap | null;
  burnedVisitorId: VisitorId | null;
  dubbiDroppedBag: { xNorm: number; yNorm: number } | null;
  roamerDroppedFood: { xNorm: number; yNorm: number } | null;
  santaDroppedCoal: { kind: SantaCoalDropKind; xNorm: number; yNorm: number } | null;
  catScaredVisitor: { id: VisitorId; xNorm: number; yNorm: number; pan: number } | null;
}

interface ActiveRoamer {
  id: VisitorId;
  phase: 'entering' | 'lingering' | 'leaving';
  phaseTime: number;
  xNorm: number;
  yNorm: number;
  targetY: number;
  lingerDuration: number;
  dodgeTimer: number;
  hintText: string | null;
  hintTimer: number;
  burnProgress: number;
  droppedGift: boolean;
  catScared?: boolean;
}

interface GrabbedVisitor {
  id: VisitorId;
  fromPinned: boolean;
  pivotNormX: number;
  pivotNormY: number;
  lastPivotNormX: number;
  lastPivotNormY: number;
  velX: number;
  velY: number;
  grabLocalX: number; // grab origin offset in px-cells relative to sprite center
  grabLocalY: number;
  angle: number;
  angularVel: number;
  burnProgress: number;
}

interface PinnedRuntime {
  state: PinnedVisitorState;
  angularVel: number;
  burnProgress: number;
  hintText: string | null;
  hintTimer: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class ChimneyVisitorManager {
  private santa = new SantaChimneyEvent();
  private roamer: ActiveRoamer | null = null;
  private grabbed: GrabbedVisitor | null = null;
  private pinned: Partial<Record<VisitorId, PinnedRuntime>> = {};
  private burnedByDate: BurnedVisitorsMap = {};
  private lastVisitorSpawnMs = 0;
  private firstVisitDelaySec = 20 + Math.random() * 10;
  private catScaredRetrySec = 0;
  private goblinLureCountdown = 0;
  private animTime = 0;
  private explosionFlash: { normX: number; normY: number; age: number } | null = null;

  /**
   * Activates a Cat-gifted Goblin Lure: guarantees Rolf the Goblin arrives rapidly (~9s)
   * for another shot at The ONE Ring!
   */
  public triggerGoblinLure(): boolean {
    if (this.pinned.rolf || this.grabbed?.id === 'rolf') return false;
    delete this.burnedByDate.rolf;
    this.goblinLureCountdown = 8.5;
    return true;
  }

  public setPersistedState(
    lastVisitorSpawnMs: number,
    pinnedVisitors: PinnedVisitorsMap,
    burnedVisitorsByDate: BurnedVisitorsMap
  ): void {
    this.lastVisitorSpawnMs = lastVisitorSpawnMs;
    this.burnedByDate = { ...burnedVisitorsByDate };

    // Merge pinned visitors without clobbering active angular velocity / burn progress
    const nextPinned: Partial<Record<VisitorId, PinnedRuntime>> = {};
    for (const id of VISITOR_IDS) {
      const saved = pinnedVisitors[id];
      if (!saved) continue;
      if (this.grabbed?.id === id) continue;
      const existing = this.pinned[id];
      nextPinned[id] = {
        state: { ...saved },
        angularVel: existing?.angularVel ?? 0,
        burnProgress: existing?.burnProgress ?? 0,
        hintText: existing?.hintText ?? null,
        hintTimer: existing?.hintTimer ?? 0,
      };
    }
    this.pinned = nextPinned;
  }

  public notifyFireToggled(isOn: boolean): void {
    this.santa.notifyFireToggled(isOn);
  }

  public getGrabbedVisitorId(): VisitorId | null {
    return this.grabbed?.id ?? null;
  }

  private exportPinnedMap(): PinnedVisitorsMap {
    const out: PinnedVisitorsMap = {};
    for (const id of VISITOR_IDS) {
      const rt = this.pinned[id];
      if (rt) {
        out[id] = {
          x: Math.round(rt.state.x * 1000) / 1000,
          y: Math.round(rt.state.y * 1000) / 1000,
          grabLocalX: Math.round(rt.state.grabLocalX * 100) / 100,
          grabLocalY: Math.round(rt.state.grabLocalY * 100) / 100,
          angle: Math.round(rt.state.angle * 1000) / 1000,
        };
      }
    }
    return out;
  }

  private getPx(cellSize: number): number {
    return Math.max(3, Math.round(cellSize * 0.44));
  }

  /**
   * Computes the world pixel center-of-mass given a grab pivot, local grab offset, and rotation angle.
   */
  private getWorldComPx(
    pivotPxX: number,
    pivotPxY: number,
    grabLocalX: number,
    grabLocalY: number,
    angle: number,
    px: number
  ): { x: number; y: number } {
    const rx = -grabLocalX * px;
    const ry = -grabLocalY * px;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: pivotPxX + rx * cos - ry * sin,
      y: pivotPxY + rx * sin + ry * cos,
    };
  }

  /**
   * Tests whether pointer (normX, normY) hits an active visitor or a pinned visitor.
   */
  public hitTest(
    normX: number,
    normY: number,
    displayW: number,
    displayH: number,
    cellSize: number
  ): { id: VisitorId; isPinned: boolean; grabLocalX: number; grabLocalY: number } | null {
    const px = this.getPx(cellSize);
    const hitRadiusPx = px * 7.2;
    const mx = normX * displayW;
    const my = normY * displayH;

    // Check active roamer first
    if (this.roamer && this.roamer.phase !== 'leaving') {
      const cx = this.roamer.xNorm * displayW;
      const cy = this.roamer.yNorm * displayH;
      const dx = mx - cx;
      const dy = my - cy;
      if (Math.hypot(dx, dy) <= hitRadiusPx) {
        return {
          id: this.roamer.id,
          isPinned: false,
          grabLocalX: clamp(dx / px, -5.5, 5.5),
          grabLocalY: clamp(dy / px, -5.5, 5.5),
        };
      }
    }

    // Check pinned visitors
    for (let i = VISITOR_IDS.length - 1; i >= 0; i--) {
      const id = VISITOR_IDS[i];
      const rt = this.pinned[id];
      if (!rt) continue;
      const pivotX = rt.state.x * displayW;
      const pivotY = rt.state.y * displayH;
      const com = this.getWorldComPx(
        pivotX,
        pivotY,
        rt.state.grabLocalX,
        rt.state.grabLocalY,
        rt.state.angle,
        px
      );
      const dx = mx - com.x;
      const dy = my - com.y;
      if (Math.hypot(dx, dy) <= hitRadiusPx) {
        // Rotate pointer vector back into unrotated sprite local cells to find exact grab origin
        const cos = Math.cos(-rt.state.angle);
        const sin = Math.sin(-rt.state.angle);
        const lx = (dx * cos - dy * sin) / px;
        const ly = (dx * sin + dy * cos) / px;
        return {
          id,
          isPinned: true,
          grabLocalX: clamp(lx, -5.5, 5.5),
          grabLocalY: clamp(ly, -5.5, 5.5),
        };
      }
    }

    return null;
  }

  public isPointOverCatchable(
    normX: number,
    normY: number,
    tool: StickToolKind,
    displayW: number,
    displayH: number,
    cellSize: number
  ): boolean {
    const hit = this.hitTest(normX, normY, displayW, displayH, cellSize);
    if (!hit) return false;
    const def = VISITOR_CATALOG[hit.id];
    if (hit.isPinned) {
      return tool === def.catchStick || tool === 'monkey_hand';
    }
    return tool === def.catchStick;
  }

  /**
   * Attempts to catch an active or pinned chimney visitor using the currently equipped stick.
   */
  public tryGrab(
    normX: number,
    normY: number,
    tool: StickToolKind,
    displayW: number,
    displayH: number,
    cellSize: number
  ): { status: 'none' | 'wrong_stick' | 'caught'; id?: VisitorId; pan: number } {
    const hit = this.hitTest(normX, normY, displayW, displayH, cellSize);
    const pan = clamp((normX - 0.5) * 1.4, -0.75, 0.75);
    if (!hit) return { status: 'none', pan };

    const def = VISITOR_CATALOG[hit.id];
    const allowed = hit.isPinned
      ? tool === def.catchStick || tool === 'monkey_hand'
      : tool === def.catchStick;

    if (!allowed) {
      const hint = `NEEDS ${def.catchStickLabel}!`;
      if (!hit.isPinned && this.roamer && this.roamer.id === hit.id) {
        this.roamer.dodgeTimer = 0.42;
        this.roamer.hintText = hint;
        this.roamer.hintTimer = 2.4;
      } else if (hit.isPinned && this.pinned[hit.id]) {
        const rt = this.pinned[hit.id]!;
        rt.angularVel += (Math.random() < 0.5 ? -1 : 1) * 4.5;
        rt.hintText = hint;
        rt.hintTimer = 2.2;
      }
      return { status: 'wrong_stick', id: hit.id, pan };
    }

    // Grabbed with the right stick!
    let startAngle = 0;
    let startBurn = 0;
    if (!hit.isPinned && this.roamer) {
      startBurn = this.roamer.burnProgress;
      this.roamer = null;
    } else if (hit.isPinned && this.pinned[hit.id]) {
      const rt = this.pinned[hit.id]!;
      startAngle = rt.state.angle;
      startBurn = rt.burnProgress;
      delete this.pinned[hit.id];
    }

    this.grabbed = {
      id: hit.id,
      fromPinned: hit.isPinned,
      pivotNormX: normX,
      pivotNormY: normY,
      lastPivotNormX: normX,
      lastPivotNormY: normY,
      velX: 0,
      velY: 0,
      grabLocalX: hit.grabLocalX,
      grabLocalY: hit.grabLocalY,
      angle: startAngle,
      angularVel: 0,
      burnProgress: startBurn,
    };

    return { status: 'caught', id: hit.id, pan };
  }

  public dragGrabbedTo(normX: number, normY: number): boolean {
    if (!this.grabbed) return false;
    this.grabbed.pivotNormX = clamp(normX, 0.04, 0.96);
    this.grabbed.pivotNormY = clamp(normY, 0.06, 0.94);
    return true;
  }

  /**
   * Releases the caught visitor, pinning them to the hearth at the grab origin!
   */
  public releaseGrabbed(): { pinned: PinnedVisitorsMap; id: VisitorId; pan: number } | null {
    if (!this.grabbed) return null;
    const g = this.grabbed;
    this.grabbed = null;

    this.pinned[g.id] = {
      state: {
        x: clamp(g.pivotNormX, 0.04, 0.96),
        y: clamp(g.pivotNormY, 0.08, 0.92),
        grabLocalX: g.grabLocalX,
        grabLocalY: g.grabLocalY,
        angle: g.angle,
      },
      angularVel: clamp(g.angularVel, -8, 8),
      burnProgress: g.burnProgress,
      hintText: 'PINNED!',
      hintTimer: 1.2,
    };

    return {
      pinned: this.exportPinnedMap(),
      id: g.id,
      pan: clamp((g.pivotNormX - 0.5) * 1.4, -0.75, 0.75),
    };
  }

  private stepPendulum(
    dt: number,
    grabLocalX: number,
    grabLocalY: number,
    angle: number,
    angularVel: number,
    accelX: number,
    accelY: number,
    damping: number
  ): { angle: number; angularVel: number } {
    // Center of mass vector relative to grab origin (in cell units)
    const rx = -grabLocalX;
    // Slight natural COM drop when grabbed dead-center so sprite still hangs cleanly
    const ry = Math.hypot(grabLocalX, grabLocalY) < 0.75 ? -grabLocalY + 2.2 : -grabLocalY;
    const rSq = Math.max(3.5, rx * rx + ry * ry);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const worldRx = rx * cos - ry * sin;
    const worldRy = rx * sin + ry * cos;

    // Gravity pulls COM straight down (+Y), producing clockwise (+angle) torque proportional to +worldRx
    const gravAlpha = (145 * worldRx) / rSq;
    // Inertial swing from dragging the grab origin horizontally/vertically
    const dragAlpha = (accelX * worldRy - accelY * worldRx) * 0.24;

    let nextVel = angularVel + (gravAlpha + dragAlpha) * dt;
    nextVel *= Math.exp(-damping * dt);
    nextVel = clamp(nextVel, -16, 16);

    let nextAngle = angle + nextVel * dt;
    // Normalize to [-PI, PI]
    while (nextAngle > Math.PI) nextAngle -= Math.PI * 2;
    while (nextAngle < -Math.PI) nextAngle += Math.PI * 2;

    return { angle: nextAngle, angularVel: nextVel };
  }

  public update(
    dt: number,
    fireLit: boolean,
    liveHeat: number,
    displayW: number,
    displayH: number,
    cellSize: number,
    sampleHeatAtNorm: (normX: number, normY: number) => { heat: number; insideFirebox: boolean },
    catProwling = false,
    streakSpeedMult = 1.0
  ): VisitorUpdateFx {
    const safeDt = Math.min(dt, 0.08);
    const speedScale = clamp(streakSpeedMult, 1, 2.5);
    this.animTime += safeDt;

    const fx: VisitorUpdateFx = {
      audioEvents: [],
      sparkBursts: [],
      ashBursts: [],
      flareBoost: 0,
      spawnedNowMs: null,
      pinnedChanged: null,
      burnedVisitorId: null,
      dubbiDroppedBag: null,
      roamerDroppedFood: null,
      santaDroppedCoal: null,
      catScaredVisitor: null,
    };

    if (this.explosionFlash) {
      this.explosionFlash.age += safeDt;
      if (this.explosionFlash.age > 0.65) {
        this.explosionFlash = null;
      }
    }

    // Expire any burned visitor entries from previous calendar days
    const todayKey = getLocalDateKey();
    for (const id of VISITOR_IDS) {
      if (this.burnedByDate[id] && this.burnedByDate[id] !== todayKey) {
        delete this.burnedByDate[id];
      }
    }

    // 1. Hourly chimney visitor scheduler (accelerated by Master Roaster streak or Goblin Lure!)
    const isAnyChimneyActive = this.santa.isActive() || this.roamer !== null;
    if (!isAnyChimneyActive) {
      const nowMs = Date.now();
      let readyToSpawn = false;
      let forcedRolf = false;

      if (this.goblinLureCountdown > 0) {
        this.goblinLureCountdown = Math.max(0, this.goblinLureCountdown - safeDt);
        if (this.goblinLureCountdown === 0) {
          readyToSpawn = true;
          forcedRolf = true;
        }
      } else if (this.catScaredRetrySec > 0) {
        this.catScaredRetrySec = Math.max(0, this.catScaredRetrySec - safeDt * speedScale);
        if (this.catScaredRetrySec === 0) {
          readyToSpawn = true;
        }
      } else if (this.lastVisitorSpawnMs === 0) {
        this.firstVisitDelaySec -= safeDt * speedScale;
        if (this.firstVisitDelaySec <= 0) {
          readyToSpawn = true;
        }
      } else if (nowMs - this.lastVisitorSpawnMs >= VISITOR_COOLDOWN_MS / speedScale) {
        readyToSpawn = true;
      }

      if (readyToSpawn) {
        // Holiday season (Nov 12 – Jan 23): Santa appears 100% on Dec 25, or ~45% on other holiday days
        // unless a Goblin Lure specifically summoned Rolf!
        const holidaySeason = isStockingSeason();
        const shouldSpawnSanta =
          !forcedRolf && holidaySeason && (isChristmasDay() || Math.random() < 0.45);

        if (shouldSpawnSanta && this.santa.triggerNow()) {
          this.lastVisitorSpawnMs = nowMs;
          fx.spawnedNowMs = nowMs;
        } else {
          // Pick one eligible ordinary creature not currently pinned and not burned today
          const eligible = forcedRolf && !this.pinned.rolf && this.grabbed?.id !== 'rolf'
            ? (['rolf'] as VisitorId[])
            : VISITOR_IDS.filter(
                (id) => !this.pinned[id] && this.grabbed?.id !== id && this.burnedByDate[id] !== todayKey
              );
          if (eligible.length > 0) {
            const pick = eligible[Math.floor(Math.random() * eligible.length)];
            const xNorm =
              pick === 'crispy'
                ? 0.38 + Math.random() * 0.24
                : pick === 'sizzle'
                ? 0.34 + Math.random() * 0.32
                : 0.44 + (Math.random() - 0.5) * 0.14;
            const targetY =
              pick === 'oswald'
                ? 0.24
                : pick === 'phatto'
                ? 0.28
                : pick === 'sizzle'
                ? 0.32
                : 0.36;

            this.roamer = {
              id: pick,
              phase: 'entering',
              phaseTime: 0,
              xNorm,
              yNorm: -0.14,
              targetY,
              lingerDuration: 20 + Math.random() * 6,
              dodgeTimer: 0,
              hintText: forcedRolf ? 'LURED ROLF!' : null,
              hintTimer: forcedRolf ? 2.5 : 0,
              burnProgress: 0,
              droppedGift: false,
            };
            if (!catProwling && !forcedRolf) {
              this.lastVisitorSpawnMs = nowMs;
              fx.spawnedNowMs = nowMs;
            }
            fx.audioEvents.push({ type: 'arrive', pan: clamp((xNorm - 0.5) * 1.4, -0.7, 0.7) });
          }
        }
      }
    }

    // 2. Update Santa (full holiday season Nov 12 – Jan 23; drops coal, 1-in-5 drops 16-coal bag!)
    const santaRes = this.santa.update(safeDt, fireLit && liveHeat > 0.24);
    if (santaRes.eventTriggered === 'fart') {
      fx.sparkBursts.push({
        normX: santaRes.fartXNorm,
        normY: santaRes.fartYNorm,
        count: 18,
        color: [182, 236, 72],
      });
      fx.flareBoost += 0.46;
      fx.audioEvents.push({ type: 'fart', pan: santaRes.pan });
    } else if (santaRes.eventTriggered === 'laugh') {
      fx.sparkBursts.push({
        normX: santaRes.noseXNorm,
        normY: santaRes.noseYNorm,
        count: 10,
        color: [255, 232, 122],
      });
      fx.audioEvents.push({ type: 'laugh', pan: santaRes.pan });
    }
    if (santaRes.coalDropped) {
      fx.santaDroppedCoal = {
        kind: santaRes.coalDropped,
        xNorm: santaRes.coalXNorm,
        yNorm: santaRes.coalYNorm,
      };
      fx.sparkBursts.push({
        normX: santaRes.coalXNorm,
        normY: santaRes.coalYNorm,
        count: santaRes.coalDropped === 'coal_bundle_16' ? 14 : 7,
        color: [215, 62, 32],
      });
    }

    // 3. Update active ordinary roamer
    if (this.roamer) {
      const r = this.roamer;
      r.phaseTime += safeDt;
      if (r.dodgeTimer > 0) r.dodgeTimer = Math.max(0, r.dodgeTimer - safeDt);
      if (r.hintTimer > 0) {
        r.hintTimer = Math.max(0, r.hintTimer - safeDt);
        if (r.hintTimer === 0) r.hintText = null;
      }

      if (r.phase === 'entering') {
        r.yNorm += 0.30 * safeDt;
        // Unpetted prowling fat cat spots the intruder, casts giant shadow behind fire, and chases it off!
        if (catProwling && !r.catScared && r.yNorm >= Math.min(0.16, r.targetY * 0.65)) {
          r.catScared = true;
          r.phase = 'leaving';
          r.phaseTime = 0;
          r.hintText = r.id === 'rolf' ? 'CAT GRABBED ROLF! PET CAT!' : 'SCARED BY CAT! PET CAT!';
          r.hintTimer = 2.6;
          this.catScaredRetrySec = 22 + Math.random() * 14;
          fx.catScaredVisitor = {
            id: r.id,
            xNorm: r.xNorm,
            yNorm: clamp(r.yNorm, 0.16, 0.44),
            pan: clamp((r.xNorm - 0.5) * 1.4, -0.75, 0.75),
          };
        } else if (r.yNorm >= r.targetY) {
          r.yNorm = r.targetY;
          r.phase = 'lingering';
          r.phaseTime = 0;
        }
      } else if (r.phase === 'lingering') {
        // If cat finishes dozing while a creature is still lingering, shadow ambushes it away!
        if (catProwling && !r.catScared) {
          r.catScared = true;
          r.phase = 'leaving';
          r.phaseTime = 0;
          r.hintText = r.id === 'rolf' ? 'CAT GRABBED ROLF! PET CAT!' : 'SCARED BY CAT! PET CAT!';
          r.hintTimer = 2.6;
          this.catScaredRetrySec = 22 + Math.random() * 14;
          fx.catScaredVisitor = {
            id: r.id,
            xNorm: r.xNorm,
            yNorm: clamp(r.yNorm, 0.16, 0.44),
            pan: clamp((r.xNorm - 0.5) * 1.4, -0.75, 0.75),
          };
        }

        // Subtle lively creature motion while hanging out in the chimney opening
        if (r.id === 'oswald') {
          r.xNorm = clamp(0.5 + Math.sin(this.animTime * 1.9) * 0.16, 0.24, 0.76);
          r.yNorm = r.targetY + Math.sin(this.animTime * 3.8) * 0.035;
        } else if (r.id === 'sizzle') {
          r.xNorm = clamp(r.xNorm + Math.sin(this.animTime * 5.2) * 0.08 * safeDt, 0.24, 0.76);
        } else if (r.id === 'crispy') {
          r.xNorm = clamp(0.5 + Math.sin(this.animTime * 1.4) * 0.13, 0.28, 0.72);
        }

        // Categorized visitor drops:
        // - Dubbi drops burlap bags / Xmas stockings
        // - Rolf drops The ONE Ring (1-in-10 when roasted)
        // - Oswald, Phatto, Crispy, Sizzle drop roastable food items!
        if (!r.catScared && !r.droppedGift && r.phaseTime >= 2.6) {
          if (r.id === 'dubbi') {
            r.droppedGift = true;
            r.hintText = isStockingSeason() ? 'DROPPED STOCKING!' : 'DROPPED A BAG!';
            r.hintTimer = 2.6;
            fx.dubbiDroppedBag = { xNorm: r.xNorm, yNorm: clamp(r.yNorm + 0.05, 0.14, 0.62) };
            fx.sparkBursts.push({
              normX: r.xNorm,
              normY: r.yNorm + 0.04,
              count: 8,
              color: [164, 245, 168],
            });
          } else if (r.id !== 'rolf') {
            r.droppedGift = true;
            r.hintText = 'DROPPED FOOD!';
            r.hintTimer = 2.4;
            fx.roamerDroppedFood = { xNorm: r.xNorm, yNorm: clamp(r.yNorm + 0.05, 0.14, 0.62) };
            fx.sparkBursts.push({
              normX: r.xNorm,
              normY: r.yNorm + 0.04,
              count: 7,
              color: [255, 212, 110],
            });
          }
        }

        if (r.phaseTime >= r.lingerDuration) {
          r.phase = 'leaving';
          r.phaseTime = 0;
        }
      } else if (r.phase === 'leaving') {
        const fleeSpeed = r.catScared ? 0.92 : 0.45;
        r.yNorm -= fleeSpeed * safeDt;
        if (r.yNorm <= -0.18) {
          this.roamer = null;
        }
      }
    }

    const px = this.getPx(cellSize);

    // Helper for applying fire burn to a grabbed or pinned visitor
    const applyBurnStep = (
      id: VisitorId,
      comNormX: number,
      comNormY: number,
      currentBurn: number
    ): { nextBurn: number; destroyed: boolean } => {
      const sample = sampleHeatAtNorm(comNormX, comNormY);
      if (fireLit && sample.insideFirebox && sample.heat > 0.22) {
        const rate = id === 'sizzle' ? 0.56 + sample.heat * 0.42 : 0.32 + sample.heat * 0.28;
        const nextBurn = currentBurn + safeDt * rate;
        if (Math.random() < safeDt * 12) {
          fx.sparkBursts.push({ normX: comNormX, normY: comNormY, count: 2 });
          fx.ashBursts.push({ normX: comNormX, normY: comNormY - 0.02, count: 1 });
        }
        if (nextBurn >= 1.0) {
          const pan = clamp((comNormX - 0.5) * 1.4, -0.75, 0.75);
          this.burnedByDate[id] = todayKey;
          fx.burnedVisitorId = id;
          if (id === 'sizzle') {
            // Sizzle the exploding cockroach DETONATES!
            this.explosionFlash = { normX: comNormX, normY: comNormY, age: 0 };
            fx.sparkBursts.push({ normX: comNormX, normY: comNormY, count: 38, color: [255, 210, 66] });
            fx.sparkBursts.push({ normX: comNormX, normY: comNormY, count: 22, color: [255, 86, 28] });
            fx.ashBursts.push({ normX: comNormX, normY: comNormY, count: 22 });
            fx.flareBoost += 0.85;
            fx.audioEvents.push({ type: 'explode', pan });
          } else {
            fx.sparkBursts.push({ normX: comNormX, normY: comNormY, count: 22 });
            fx.ashBursts.push({ normX: comNormX, normY: comNormY, count: 14 });
            fx.flareBoost += 0.36;
            fx.audioEvents.push({ type: 'burn', pan });
          }
          return { nextBurn: 1, destroyed: true };
        }
        return { nextBurn, destroyed: false };
      }

      // Cool back down gently when pulled out of the flames
      return { nextBurn: Math.max(0, currentBurn - safeDt * 0.10), destroyed: false };
    };

    // 4. Update currently grabbed visitor with gravity-pivot pendulum physics from grab origin!
    if (this.grabbed) {
      const g = this.grabbed;
      const vx = ((g.pivotNormX - g.lastPivotNormX) * displayW) / Math.max(0.004, safeDt);
      const vy = ((g.pivotNormY - g.lastPivotNormY) * displayH) / Math.max(0.004, safeDt);
      const ax = clamp((vx - g.velX) / Math.max(0.012, safeDt), -4200, 4200) / Math.max(4, px);
      const ay = clamp((vy - g.velY) / Math.max(0.012, safeDt), -4200, 4200) / Math.max(4, px);
      g.velX = vx * 0.72;
      g.velY = vy * 0.72;
      g.lastPivotNormX = g.pivotNormX;
      g.lastPivotNormY = g.pivotNormY;

      const pend = this.stepPendulum(
        safeDt,
        g.grabLocalX,
        g.grabLocalY,
        g.angle,
        g.angularVel,
        ax,
        ay,
        3.2
      );
      g.angle = pend.angle;
      g.angularVel = pend.angularVel;

      const comPx = this.getWorldComPx(
        g.pivotNormX * displayW,
        g.pivotNormY * displayH,
        g.grabLocalX,
        g.grabLocalY,
        g.angle,
        px
      );
      const burnRes = applyBurnStep(
        g.id,
        comPx.x / Math.max(1, displayW),
        comPx.y / Math.max(1, displayH),
        g.burnProgress
      );
      if (burnRes.destroyed) {
        const wasPinned = g.fromPinned;
        this.grabbed = null;
        if (wasPinned) {
          fx.pinnedChanged = this.exportPinnedMap();
        }
      } else {
        g.burnProgress = burnRes.nextBurn;
      }
    }

    // 5. Update pinned visitors (gentle gravity pendulum settling + burning if pinned in flames)
    let pinnedModified = false;
    for (const id of VISITOR_IDS) {
      const rt = this.pinned[id];
      if (!rt) continue;
      if (rt.hintTimer > 0) {
        rt.hintTimer = Math.max(0, rt.hintTimer - safeDt);
        if (rt.hintTimer === 0) rt.hintText = null;
      }

      // Subtle living squirm nudge + gravity pendulum settling around the iron pin
      const squirm = Math.sin(this.animTime * 4.2 + id.length * 1.9) * 1.2;
      const pend = this.stepPendulum(
        safeDt,
        rt.state.grabLocalX,
        rt.state.grabLocalY,
        rt.state.angle,
        rt.angularVel + squirm * safeDt,
        0,
        0,
        4.4
      );
      rt.state.angle = pend.angle;
      rt.angularVel = pend.angularVel;

      const comPx = this.getWorldComPx(
        rt.state.x * displayW,
        rt.state.y * displayH,
        rt.state.grabLocalX,
        rt.state.grabLocalY,
        rt.state.angle,
        px
      );
      const burnRes = applyBurnStep(
        id,
        comPx.x / Math.max(1, displayW),
        comPx.y / Math.max(1, displayH),
        rt.burnProgress
      );
      if (burnRes.destroyed) {
        delete this.pinned[id];
        pinnedModified = true;
      } else {
        rt.burnProgress = burnRes.nextBurn;
      }
    }

    if (pinnedModified) {
      fx.pinnedChanged = this.exportPinnedMap();
    }

    return fx;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    cellSize: number,
    roomDarkness: number
  ): void {
    // 1. Render Santa (Dec 25 only)
    this.santa.render(ctx, displayW, displayH, cellSize, roomDarkness);

    const px = this.getPx(cellSize);

    // 2. Render pinned visitors hanging from their iron nails on the hearth
    for (const id of VISITOR_IDS) {
      const rt = this.pinned[id];
      if (!rt) continue;
      const pivotX = rt.state.x * displayW;
      const pivotY = rt.state.y * displayH;
      this.renderCreatureAtPivot(
        ctx,
        id,
        pivotX,
        pivotY,
        rt.state.grabLocalX,
        rt.state.grabLocalY,
        rt.state.angle,
        px,
        rt.burnProgress,
        true,
        false,
        rt.hintText,
        roomDarkness
      );
    }

    // 3. Render active roaming chimney visitor
    if (this.roamer) {
      const r = this.roamer;
      const dodgeOff = r.dodgeTimer > 0 ? Math.sin(this.animTime * 42) * px * 2.2 : 0;
      const cx = r.xNorm * displayW + dodgeOff;
      const cy = r.yNorm * displayH;
      const label = r.hintText ?? `${VISITOR_CATALOG[r.id].name.toUpperCase()}!`;
      this.renderCreatureAtPivot(
        ctx,
        r.id,
        cx,
        cy,
        0,
        0,
        0,
        px,
        r.burnProgress,
        false,
        false,
        r.phase === 'lingering' || r.hintText ? label : null,
        roomDarkness
      );
    }

    // 4. Render currently caught/dragged visitor swinging from grab origin on the stick!
    if (this.grabbed) {
      const g = this.grabbed;
      this.renderCreatureAtPivot(
        ctx,
        g.id,
        g.pivotNormX * displayW,
        g.pivotNormY * displayH,
        g.grabLocalX,
        g.grabLocalY,
        g.angle,
        px,
        g.burnProgress,
        false,
        true,
        g.burnProgress > 0.12 ? (g.id === 'sizzle' ? 'SIZZLING!!' : 'HOT!!') : null,
        roomDarkness
      );
    }

    // 5. Render dramatic pixel explosion flash when Sizzle detonates!
    if (this.explosionFlash) {
      const { normX, normY, age } = this.explosionFlash;
      const t = clamp(age / 0.65, 0, 1);
      const ex = normX * displayW;
      const ey = normY * displayH;
      const rad = px * (3 + t * 18);
      ctx.save();
      ctx.globalAlpha = clamp((1 - t) * 0.95, 0, 1);
      ctx.fillStyle = t < 0.25 ? '#fffbe6' : t < 0.55 ? '#ffd24c' : '#ff5a14';
      const snap = (v: number) => Math.round(v / px) * px;
      ctx.fillRect(snap(ex - rad), snap(ey - rad * 0.7), snap(rad * 2), snap(rad * 1.4));
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(snap(ex - rad * 0.5), snap(ey - rad * 0.4), snap(rad), snap(rad * 0.8));
      ctx.font = `bold ${Math.max(11, Math.round(px * 2.5))}px "Silkscreen", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#140804';
      ctx.fillText('KABOOM!', snap(ex + px * 0.5), snap(ey - rad * 0.6 + px * 0.5));
      ctx.fillStyle = '#fff29c';
      ctx.fillText('KABOOM!', snap(ex), snap(ey - rad * 0.6));
      ctx.restore();
    }
  }

  private renderCreatureAtPivot(
    ctx: CanvasRenderingContext2D,
    id: VisitorId,
    pivotX: number,
    pivotY: number,
    grabLocalX: number,
    grabLocalY: number,
    angle: number,
    px: number,
    burn: number,
    showPinNail: boolean,
    isGrabbed: boolean,
    caption: string | null,
    roomDarkness: number
  ): void {
    const snap = (v: number) => Math.round(v / px) * px;
    const t = this.animTime;

    ctx.save();
    if (roomDarkness > 0.05) {
      ctx.globalAlpha = clamp(1 - roomDarkness * 0.48, 0.42, 1);
    }

    // Pivot strictly around the grab origin!
    ctx.translate(pivotX, pivotY);
    if (Math.abs(angle) > 0.002) {
      ctx.rotate(angle);
    }

    const jitterX = burn > 0.05 ? Math.sin(t * 42 + id.length) * px * 0.5 * burn : 0;
    const centerOffX = -grabLocalX * px + jitterX;
    const centerOffY = -grabLocalY * px;

    const put = (dx: number, dy: number, color: string, w = 1, h = 1) => {
      let finalColor = color;
      if (burn > 0.06) {
        const hash = Math.abs(Math.sin((dx * 3.1 + dy * 5.7) + t * 10));
        if (burn > 0.72 && hash > 1.0 - (burn - 0.65) * 2.1) {
          return;
        }
        if (hash < burn * 0.68) {
          finalColor = hash < burn * 0.30 ? '#ff7a14' : '#241410';
        }
      }
      ctx.fillStyle = finalColor;
      ctx.fillRect(
        Math.round(centerOffX + dx * px),
        Math.round(centerOffY + dy * px),
        Math.ceil(px * w),
        Math.ceil(px * h)
      );
    };

    const wig = Math.round(Math.sin(t * (isGrabbed ? 18 : 7)) * 0.5);

    switch (id) {
      case 'dubbi': {
        // Dubbi the house elf: huge pointy floppy ears, big emerald eyes, ragged pillowcase tunic
        put(-6, -4 + wig, '#d4b49a', 3, 2); // left huge ear
        put(3, -4 - wig, '#d4b49a', 3, 2);  // right huge ear
        put(-5, -3 + wig, '#b58d74', 2, 1);
        put(3, -3 - wig, '#b58d74', 2, 1);
        put(-3, -5, '#dfbda2', 6, 4);       // head
        put(-2, -4, '#140c0e', 1, 1);       // big eyes
        put(1, -4, '#140c0e', 1, 1);
        put(-2, -4, '#64f096', 0.6, 0.6);   // bright emerald glint
        put(1, -4, '#64f096', 0.6, 0.6);
        put(-0.5, -3, '#c49678', 1, 2);     // long pointy nose
        // Ragged pillowcase tunic
        put(-3, -1, '#c9bfa8', 6, 5);
        put(-2, 0, '#e3dac5', 4, 3);
        put(-3, 3, '#8f836d', 6, 1);        // frayed hem
        // Skinny arms & feet
        put(-5, 0 + wig, '#dfbda2', 2, 1);
        put(3, 0 - wig, '#dfbda2', 2, 1);
        put(-2, 4, '#c49678', 1, 2);
        put(1, 4, '#c49678', 1, 2);
        break;
      }

      case 'rolf': {
        // Rolf goblin: warty mossy-green skin, jagged ears, yellow snaggletooth grin, leather vest
        put(-6, -4, '#4e8a32', 3, 1);       // sharp left goblin ear
        put(3, -4, '#4e8a32', 3, 1);        // sharp right goblin ear
        put(-3, -5, '#5da63b', 6, 4);       // goblin head
        put(-3, -5, '#3b6e24', 2, 1);       // brow ridge
        put(1, -5, '#3b6e24', 2, 1);
        put(-2, -4, '#ffd238', 1, 1);       // mischievous yellow eyes
        put(1, -4, '#ffd238', 1, 1);
        put(-2, -2, '#240f0c', 4, 1);       // wide grin
        put(-1, -2, '#fff0a6', 1, 1);       // snaggletooth
        put(1, -2, '#fff0a6', 1, 1);
        // Leather goblin vest + arms
        put(-3, -1, '#5e3820', 6, 5);
        put(-2, 0, '#7d4c2c', 4, 3);
        put(-1, 2, '#d4a338', 2, 1);        // brass buckle
        put(-5, 0 + wig, '#5da63b', 2, 2);
        put(3, 0 - wig, '#5da63b', 2, 2);
        put(-2, 4, '#44782b', 2, 2);
        put(1, 4, '#44782b', 2, 2);
        break;
      }

      case 'oswald': {
        // Oswald the bat: flapping dark indigo wings, pointed ears, glowing red eyes, white fangs
        const flap = Math.round(Math.sin(t * (isGrabbed ? 22 : 12)) * 2);
        // Wings
        put(-7, -2 + flap, '#271a38', 4, 3);
        put(-6, -1 + flap, '#3c2954', 3, 2);
        put(3, -2 + flap, '#271a38', 4, 3);
        put(3, -1 + flap, '#3c2954', 3, 2);
        // Ears + fuzzy body
        put(-2, -5, '#34244a', 1, 2);
        put(1, -5, '#34244a', 1, 2);
        put(-3, -3, '#2d1e40', 6, 6);
        put(-2, -2, '#432e5e', 4, 4);
        // Ruby eyes + fangs
        put(-2, -2, '#ff384c', 1, 1);
        put(1, -2, '#ff384c', 1, 1);
        put(-1, 0, '#ffffff', 1, 1);
        put(1, 0, '#ffffff', 1, 1);
        // Tiny claws
        put(-2, 3, '#c7b8a8', 1, 1);
        put(1, 3, '#c7b8a8', 1, 1);
        break;
      }

      case 'phatto': {
        // Phatto the burglar: round chubby striped-shirt burglar with black mask, beanie & loot sack
        put(-3, -6, '#1a1820', 6, 2);       // burglar knit beanie
        put(-3, -4, '#f0c29e', 6, 3);       // face
        put(-3, -4, '#121014', 6, 1);       // domino eye mask
        put(-2, -4, '#ffffff', 1, 1);       // shifty eyes
        put(1, -4, '#ffffff', 1, 1);
        // Chubby black-and-white striped belly!
        put(-5, -1, '#141216', 10, 6);
        put(-4, -1, '#ece8e1', 8, 1);
        put(-4, 1, '#ece8e1', 8, 1);
        put(-4, 3, '#ece8e1', 8, 1);
        // Bulging loot sack with "$"
        put(3, -3, '#8f6942', 4, 5);
        put(4, -2, '#b08659', 2, 3);
        put(4, -1, '#ffd24c', 1, 1);
        // Kicking burglar boots
        put(-3, 5 + wig, '#1c181d', 2, 2);
        put(1, 5 - wig, '#1c181d', 2, 2);
        break;
      }

      case 'crispy': {
        // Crispy the squirrel: russet body, huge fluffy curled tail, twitching paws & bright eyes
        // Big fluffy curled squirrel tail!
        put(2, -5 + wig, '#a84f1d', 4, 6);
        put(3, -4 + wig, '#cc6729', 2, 4);
        put(4, -6 + wig, '#e07b38', 2, 2);
        // Head & little rounded ears
        put(-4, -5, '#b85722', 1, 1);
        put(-1, -5, '#b85722', 1, 1);
        put(-4, -4, '#c96228', 4, 4);
        put(-3, -3, '#120a08', 1, 1);       // bright dark eye
        put(-4, -2, '#3d1c0c', 1, 1);       // twitchy nose
        put(-3, -1, '#fff5db', 1, 1);       // buck tooth
        // Plump body & cream tummy
        put(-3, 0, '#b85722', 5, 4);
        put(-3, 1, '#f0d5b4', 2, 3);
        put(-4, 1 + wig, '#a84f1d', 1, 1);  // tiny paws
        put(-2, 4, '#8f4117', 2, 1);
        break;
      }

      case 'sizzle': {
        // Sizzle the exploding cockroach: glossy armored shell, 6 legs, long antennae, sparking belly!
        const sparkFlash = Math.sin(t * (16 + burn * 35)) > 0;
        // Long twitching antennae
        put(-3, -7 + wig, '#522512', 1, 3);
        put(2, -7 - wig, '#522512', 1, 3);
        // Six scurrying pixel legs
        put(-5, -2 + wig, '#3d190b', 2, 1);
        put(3, -2 - wig, '#3d190b', 2, 1);
        put(-5, 0 - wig, '#3d190b', 2, 1);
        put(3, 0 + wig, '#3d190b', 2, 1);
        put(-5, 2 + wig, '#3d190b', 2, 1);
        put(3, 2 - wig, '#3d190b', 2, 1);
        // Head & glossy segmented mahogany carapace
        put(-2, -4, '#451b0b', 4, 2);
        put(-1, -4, '#ffeb59', 1, 1);       // manic eyes
        put(1, -4, '#ffeb59', 1, 1);
        put(-3, -2, '#6e2a10', 6, 7);
        put(-2, -1, '#943c19', 4, 5);
        put(-1, 0, '#b85224', 2, 3);
        // Volatile glowing explosive abdomen core!
        put(-1, 2, sparkFlash ? '#fff280' : '#ff6a14', 2, 2);
        if (sparkFlash || burn > 0.1) {
          put(-2, 4, '#ffd24c', 1, 1);
          put(2, 4, '#ff5914', 1, 1);
        }
        break;
      }
    }

    // Iron pin nail head right at the grab origin when pinned to the hearth!
    if (showPinNail) {
      ctx.fillStyle = '#0c080a';
      ctx.fillRect(-Math.round(px * 0.9), -Math.round(px * 0.9), Math.ceil(px * 1.8), Math.ceil(px * 1.8));
      ctx.fillStyle = '#9aa4b0';
      ctx.fillRect(-Math.round(px * 0.55), -Math.round(px * 0.55), Math.ceil(px * 1.1), Math.ceil(px * 1.1));
      ctx.fillStyle = '#eef4fa';
      ctx.fillRect(-Math.round(px * 0.45), -Math.round(px * 0.45), Math.ceil(px * 0.5), Math.ceil(px * 0.5));
    }

    ctx.restore();

    // Crisp unrotated retro caption bubble above the creature
    if (caption) {
      ctx.save();
      ctx.font = `bold ${Math.max(9, Math.round(px * 1.9))}px "Silkscreen", monospace`;
      ctx.textAlign = 'center';
      const labelY = snap(pivotY - px * 7.5);
      ctx.fillStyle = '#0d0709';
      ctx.fillText(caption, snap(pivotX + px * 0.4), labelY + Math.max(1, Math.round(px * 0.4)));
      ctx.fillStyle = caption.startsWith('NEEDS') ? '#ff9c75' : '#ffd866';
      ctx.fillText(caption, snap(pivotX), labelY);
      ctx.restore();
    }
  }
}
