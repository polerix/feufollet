/**
 * Falling & Hearth-Collectible Item Manager + Chimney Floating Spirits (Voodoo Ghost & Smiley Face).
 * - Regular consumables (marshmallow, flexible sausage/wiener, s'mores, rat, voodoo doll) drop periodically
 *   with a 1/2 (50%) chance per drop roll (and 1/2 chance when roasting non-goblin visitors).
 * - The ONE Ring ONLY drops when roasting Rolf goblin (1 in 10 chance).
 * - Dubbi the house elf drops extra burlap bags / Xmas stockings (+4 storage slots per bag!).
 * - Players use the Pointy Stick to pick up fallen drops (with gravity-pivot swing from grab origin)
 *   and drop them into an Xmas Stocking / Burlap Sack to restock pointy sticks and store extras (strictly 4 per bag!).
 * - Any drop not picked up under 20 seconds catches fire and burns to ash!
 * - Burning a Voodoo Doll sends a pixel-art Voodoo Ghost flying up the chimney!
 * - Pulling back a perfectly cooked marshmallow, s'more, or wiener sends a smiling face icon up the chimney!
 */

import {
  ConsumableToolId,
  isStockingSeason,
  ITEMS_PER_BAG,
  MAX_HEARTH_BAGS,
  SMILES_TO_UNLOCK_EXTRA_BAGS,
  StorableItemId,
} from './progression';
import { StorageBagBox } from './decorRenderer';

export const DROP_BURN_LIMIT_SEC = 20;

export type FallingDropKind = StorableItemId | 'bag' | 'coal_bundle_16';

export interface FallingDropItem {
  id: number;
  kind: FallingDropKind;
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  targetY: number;
  landed: boolean;
  age: number;
  unpickedSec: number; // counts up whenever NOT held by Pointy Stick; burns at 20s!
  angle: number;
  angularVel: number;
  // Gravity-pivot state when dragged
  grabLocalX: number;
  grabLocalY: number;
  lastPivotX: number;
  lastPivotY: number;
  dragVelX: number;
  dragVelY: number;
}

export interface DropCallout {
  text: string;
  xNorm: number;
  yNorm: number;
  age: number;
  color: string;
}

interface ChimneySpirit {
  kind: 'voodoo_ghost' | 'smiley';
  xNorm: number;
  yNorm: number;
  age: number;
  duration: number;
  phase: number;
}

export interface DropUpdateFx {
  landed: Array<{ kind: FallingDropKind; pan: number }>;
  burned: Array<{ kind: FallingDropKind; pan: number; normX: number; normY: number }>;
  sparkBursts: Array<{ normX: number; normY: number; count: number; color?: [number, number, number] }>;
}

export interface DropReleaseResult {
  action: 'none' | 'stashed' | 'burned' | 'hung_bag' | 'stashed_coal_bundle' | 'fed_cat';
  kind?: FallingDropKind;
  triagedOut?: StorableItemId;
  pan: number;
}

function getDropLabel(kind: FallingDropKind): string {
  switch (kind) {
    case 'marshmallow':
      return 'MARSHMALLOW';
    case 'wiener':
      return 'SAUSAGE';
    case 'smores':
      return "S'MORES";
    case 'chestnut':
      return 'CHESTNUT';
    case 'apple':
      return 'APPLE';
    case 'bannock':
      return 'BANNOCK';
    case 'rat':
      return 'RAT';
    case 'voodoo':
      return 'VOODOO DOLL';
    case 'one_ring':
      return 'THE ONE RING';
    case 'coal':
      return 'COAL';
    case 'coal_bundle_16':
      return '16-COAL BAG';
    case 'bag':
      return isStockingSeason() ? 'STOCKING' : 'BURLAP BAG';
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class FallingDropManager {
  private drops: FallingDropItem[] = [];
  private grabbedId: number | null = null;
  private callouts: DropCallout[] = [];
  private spirits: ChimneySpirit[] = [];
  private nextId = 1;
  private dropRollTimer = 24; // periodic roll interval (1/2 chance per roll)
  private animTime = 0;

  public getDrops(): readonly FallingDropItem[] {
    return this.drops;
  }

  public isDraggingDrop(): boolean {
    return this.grabbedId !== null;
  }

  /**
   * Finds the best unpicked, landed drop for the fat hearth cat to reach out and snatch!
   * Prioritizes mice (rats) fastest, then any other uncollected drop the player is slow to grab.
   */
  public getSnatchableDrop(minRatAge = 1.8, minOtherAge = 3.8): FallingDropItem | null {
    let bestRat: FallingDropItem | null = null;
    let bestOther: FallingDropItem | null = null;
    for (const d of this.drops) {
      if (d.id === this.grabbedId || !d.landed) continue;
      if (d.kind === 'rat' && d.unpickedSec >= minRatAge) {
        if (!bestRat || d.unpickedSec > bestRat.unpickedSec) bestRat = d;
      } else if (d.kind !== 'coal' && d.kind !== 'coal_bundle_16' && d.unpickedSec >= minOtherAge) {
        if (!bestOther || d.unpickedSec > bestOther.unpickedSec) bestOther = d;
      }
    }
    return bestRat ?? bestOther;
  }

  public isDropStillStealable(id: number): boolean {
    if (this.grabbedId === id) return false;
    return this.drops.some((d) => d.id === id);
  }

  /**
   * Removes and returns a drop snatched by the fat cat's fast paw (if the player didn't grab it first).
   */
  public stealDropById(id: number): FallingDropItem | null {
    if (this.grabbedId === id) return null;
    const idx = this.drops.findIndex((d) => d.id === id);
    if (idx < 0) return null;
    const [stolen] = this.drops.splice(idx, 1);
    return stolen;
  }

  public addCallout(text: string, xNorm: number, yNorm: number, color = '#ffd166'): void {
    this.callouts.push({
      text,
      xNorm: clamp(xNorm, 0.14, 0.86),
      yNorm: clamp(yNorm, 0.12, 0.84),
      age: 0,
      color,
    });
    if (this.callouts.length > 6) {
      this.callouts.shift();
    }
  }

  /**
   * Launches a spooky pixel-art Voodoo Ghost straight up the chimney flue when a Voodoo Doll burns!
   */
  public spawnVoodooGhost(xNorm: number, yNorm: number): void {
    this.spirits.push({
      kind: 'voodoo_ghost',
      xNorm: clamp(xNorm, 0.25, 0.75),
      yNorm: clamp(yNorm, 0.28, 0.82),
      age: 0,
      duration: 2.9,
      phase: Math.random() * Math.PI * 2,
    });
    this.addCallout('VOODOO GHOST!', xNorm, Math.max(0.22, yNorm - 0.08), '#e699ff');
  }

  /**
   * Launches a cheerful golden pixel-art smiling face icon straight up the chimney on a perfect roast!
   */
  public spawnSmileyFace(xNorm: number, yNorm: number): void {
    this.spirits.push({
      kind: 'smiley',
      xNorm: clamp(xNorm, 0.25, 0.75),
      yNorm: clamp(yNorm, 0.28, 0.82),
      age: 0,
      duration: 2.5,
      phase: Math.random() * Math.PI * 2,
    });
    this.addCallout('YUM!', xNorm, Math.max(0.22, yNorm - 0.08), '#ffe266');
  }

  /**
   * Spawns a falling collectible item (from chimney rafters, roasted goblin ashes, or Dubbi the house elf).
   */
  public spawnDrop(kind: FallingDropKind, startXNorm?: number, startYNorm = 0.06): void {
    // Cap simultaneous resting items on the hearth so it never becomes cluttered
    if (this.drops.length >= 7) {
      const oldestIdx = this.drops.findIndex((d) => d.id !== this.grabbedId);
      if (oldestIdx >= 0) this.drops.splice(oldestIdx, 1);
    }

    const side = Math.random() < 0.5 ? -1 : 1;
    const xNorm =
      startXNorm !== undefined
        ? clamp(startXNorm, 0.14, 0.86)
        : clamp(0.5 + side * (0.16 + Math.random() * 0.24), 0.14, 0.86);
    const targetY = clamp(0.76 + Math.random() * 0.08, 0.72, 0.85);

    this.drops.push({
      id: this.nextId++,
      kind,
      xNorm,
      yNorm: clamp(startYNorm, 0.04, 0.68),
      vx: (Math.random() - 0.5) * 0.06,
      vy: 0.05,
      targetY,
      landed: false,
      age: 0,
      unpickedSec: 0,
      angle: (Math.random() - 0.5) * 0.5,
      angularVel: (Math.random() - 0.5) * 3.2,
      grabLocalX: 0,
      grabLocalY: 0,
      lastPivotX: xNorm,
      lastPivotY: startYNorm,
      dragVelX: 0,
      dragVelY: 0,
    });

    if (kind === 'one_ring') {
      this.addCallout('THE ONE RING DROPPED!', xNorm, Math.max(0.22, startYNorm + 0.1), '#ffe066');
    } else if (kind === 'coal_bundle_16') {
      this.addCallout('SANTA BAG OF 16 COAL!', xNorm, Math.max(0.2, startYNorm + 0.09), '#ff8c66');
    } else if (kind === 'coal') {
      this.addCallout('SANTA DROPPED COAL!', xNorm, Math.max(0.2, startYNorm + 0.09), '#ff9c75');
    } else if (kind === 'bag') {
      this.addCallout(
        isStockingSeason() ? 'STOCKING DROPPED!' : 'BURLAP BAG DROPPED!',
        xNorm,
        Math.max(0.2, startYNorm + 0.09),
        '#a8f5b0'
      );
    } else {
      this.addCallout(`${getDropLabel(kind)} FELL!`, xNorm, Math.max(0.18, startYNorm + 0.08), '#ffd18c');
    }
  }

  public hitTest(normX: number, normY: number): FallingDropItem | null {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const rx = d.kind === 'wiener' ? 0.055 : d.kind === 'coal_bundle_16' ? 0.05 : 0.04;
      const ry = d.kind === 'bag' || d.kind === 'coal_bundle_16' ? 0.055 : 0.045;
      if (Math.abs(normX - d.xNorm) <= rx && Math.abs(normY - d.yNorm) <= ry) {
        return d;
      }
    }
    return null;
  }

  public tryGrab(normX: number, normY: number): { grabbed: boolean; kind?: FallingDropKind; pan: number } {
    const hit = this.hitTest(normX, normY);
    const pan = clamp((normX - 0.5) * 1.4, -0.8, 0.8);
    if (!hit) return { grabbed: false, pan };

    this.grabbedId = hit.id;
    hit.landed = false;
    // Record exact grab origin offset relative to item center for gravity-pivot swing!
    hit.grabLocalX = clamp(normX - hit.xNorm, -0.04, 0.04);
    hit.grabLocalY = clamp(normY - hit.yNorm, -0.035, 0.035);
    hit.lastPivotX = normX;
    hit.lastPivotY = normY;
    hit.dragVelX = 0;
    hit.dragVelY = 0;
    hit.vx = 0;
    hit.vy = 0;

    return { grabbed: true, kind: hit.kind, pan };
  }

  public dragTo(normX: number, normY: number): boolean {
    if (this.grabbedId === null) return false;
    const item = this.drops.find((d) => d.id === this.grabbedId);
    if (!item) {
      this.grabbedId = null;
      return false;
    }
    item.xNorm = clamp(normX, 0.04, 0.96);
    item.yNorm = clamp(normY, 0.06, 0.92);
    return true;
  }

  /**
   * Releases a grabbed falling item held on the Pointy Stick:
   * - If it's a Dubbi-dropped bag/stocking: releasing it on the upper hearth/arch hangs a new bag (+4 storage)!
   * - For consumable items over an Xmas Stocking / Burlap Sack: restocks empty stick, or stores extra (strictly 4 per bag!).
   * - Inside active flames -> burns immediately (Voodoo Doll releases Voodoo Ghost!).
   * - Released elsewhere -> drops back onto the hearth (still subject to 20s burn timer!).
   */
  public releaseGrabbed(
    wasDrag: boolean,
    sackBoxes: StorageBagBox[],
    fireLit: boolean,
    sampleHeatAtNorm: (nx: number, ny: number) => { heat: number; insideFirebox: boolean },
    isStickEmpty: (kind: ConsumableToolId) => boolean,
    canStashExtra: boolean,
    canAddExtraBag: boolean,
    bagsExpandedUnlocked: boolean,
    canAutoTriage?: (kind: StorableItemId) => StorableItemId | null,
    isOverCatZone?: (nx: number, ny: number) => boolean
  ): DropReleaseResult {
    if (this.grabbedId === null) return { action: 'none', pan: 0 };
    const idx = this.drops.findIndex((d) => d.id === this.grabbedId);
    this.grabbedId = null;
    if (idx < 0) return { action: 'none', pan: 0 };

    const item = this.drops[idx];
    const pan = clamp((item.xNorm - 0.5) * 1.4, -0.8, 0.8);
    const stockingSeason = isStockingSeason();
    const containerName = stockingSeason ? 'STOCKING' : 'BURLAP BAG';

    const inActiveFlames = (): boolean => {
      if (!wasDrag || !fireLit) return false;
      const sample = sampleHeatAtNorm(item.xNorm, item.yNorm);
      return sample.insideFirebox && sample.heat > 0.36;
    };

    const pad = 0.045;
    const hitBagBox = sackBoxes.find(
      (box) =>
        item.xNorm >= box.x - pad &&
        item.xNorm <= box.x + box.w + pad &&
        item.yNorm >= box.y - pad &&
        item.yNorm <= box.y + box.h + pad
    );

    // Special handling for Dubbi's dropped burlap bag / Xmas stocking!
    if (item.kind === 'bag') {
      if (inActiveFlames()) {
        this.drops.splice(idx, 1);
        this.addCallout(`${getDropLabel('bag')} BURNED!`, item.xNorm, item.yNorm - 0.04, '#ff7d5c');
        return { action: 'burned', kind: 'bag', pan };
      }

      if (hitBagBox || item.yNorm < 0.68) {
        if (!bagsExpandedUnlocked) {
          this.addCallout(
            `NEED ${SMILES_TO_UNLOCK_EXTRA_BAGS} SMILES FOR BAGS 3-${MAX_HEARTH_BAGS}!`,
            item.xNorm,
            Math.max(0.18, item.yNorm),
            '#ffd166'
          );
        } else if (canAddExtraBag) {
          this.drops.splice(idx, 1);
          this.addCallout(
            stockingSeason
              ? `+1 STOCKING (+${ITEMS_PER_BAG} SLOTS)!`
              : `+1 BURLAP BAG (+${ITEMS_PER_BAG} SLOTS)!`,
            item.xNorm,
            Math.max(0.16, item.yNorm),
            '#9ef5a2'
          );
          return { action: 'hung_bag', kind: 'bag', pan };
        } else {
          this.addCallout(
            stockingSeason
              ? `MAX ${MAX_HEARTH_BAGS} STOCKINGS HUNG!`
              : `MAX ${MAX_HEARTH_BAGS} BAGS HUNG!`,
            item.xNorm,
            Math.max(0.18, item.yNorm),
            '#ff9c7a'
          );
        }
      } else {
        this.addCallout(
          stockingSeason ? 'HANG HIGH ON ARCH!' : 'HANG HIGH ON WALL!',
          item.xNorm,
          Math.max(0.18, item.yNorm - 0.05),
          '#ffd166'
        );
      }

      item.landed = false;
      item.targetY = clamp(Math.max(item.yNorm, 0.75 + Math.random() * 0.07), 0.72, 0.85);
      item.vy = 0.04;
      item.vx = clamp(item.dragVelX * 0.00018, -0.14, 0.14);
      return { action: 'none', pan };
    }

    // Special handling for Santa's 1-in-5 bag of 16 coal (fills 4 regular hearth bags with 4 coal each!)
    if (item.kind === 'coal_bundle_16') {
      if (inActiveFlames()) {
        this.drops.splice(idx, 1);
        this.addCallout('16 COAL TOSSED ON FIRE!', item.xNorm, item.yNorm - 0.04, '#ff7d5c');
        return { action: 'burned', kind: 'coal_bundle_16', pan };
      }
      if (hitBagBox || item.yNorm < 0.68) {
        this.drops.splice(idx, 1);
        this.addCallout(
          stockingSeason ? '16 COAL -> 4 STOCKINGS!' : '16 COAL -> 4 BAGS!',
          hitBagBox ? hitBagBox.cx : item.xNorm,
          Math.max(0.16, hitBagBox ? hitBagBox.cy : item.yNorm),
          '#ffad70'
        );
        return { action: 'stashed_coal_bundle', kind: 'coal_bundle_16', pan };
      }

      item.landed = false;
      item.targetY = clamp(Math.max(item.yNorm, 0.75 + Math.random() * 0.07), 0.72, 0.85);
      item.vy = 0.04;
      item.vx = clamp(item.dragVelX * 0.00018, -0.14, 0.14);
      this.addCallout(`DROP IN ${containerName} OR FIRE!`, item.xNorm, Math.max(0.18, item.yNorm - 0.05), '#ffd166');
      return { action: 'none', pan };
    }

    // Special handling for Santa's single coal lump (stash in any bag/stocking or toss into the fire!)
    if (item.kind === 'coal') {
      if (hitBagBox) {
        if (!canStashExtra) {
          const victim = canAutoTriage ? canAutoTriage('coal') : null;
          if (victim) {
            this.drops.splice(idx, 1);
            this.addCallout(
              `TRIAGE: ${getDropLabel(victim)} -> COAL!`,
              hitBagBox.cx,
              Math.max(0.16, hitBagBox.cy),
              '#ffe066'
            );
            return { action: 'stashed', kind: 'coal', triagedOut: victim, pan };
          }
          item.landed = false;
          item.targetY = clamp(0.75 + Math.random() * 0.07, 0.72, 0.85);
          item.vy = 0.05;
          item.vx = (Math.random() - 0.5) * 0.08;
          this.addCallout(
            stockingSeason
              ? `STOCKINGS FULL! (${ITEMS_PER_BAG}/EA)`
              : `BAGS FULL! (${ITEMS_PER_BAG}/BAG)`,
            hitBagBox.cx,
            Math.max(0.16, hitBagBox.cy),
            '#ff8a6b'
          );
          return { action: 'none', pan };
        }
        this.drops.splice(idx, 1);
        this.addCallout(`+1 COAL IN ${containerName}!`, hitBagBox.cx, Math.max(0.16, hitBagBox.cy), '#ffad70');
        return { action: 'stashed', kind: 'coal', pan };
      }
      if (inActiveFlames()) {
        this.drops.splice(idx, 1);
        this.addCallout('COAL ADDED TO FIRE!', item.xNorm, item.yNorm - 0.04, '#ff7d5c');
        return { action: 'burned', kind: 'coal', pan };
      }
      item.landed = false;
      item.targetY = clamp(Math.max(item.yNorm, 0.75 + Math.random() * 0.07), 0.72, 0.85);
      item.vy = 0.04;
      item.vx = clamp(item.dragVelX * 0.00018, -0.14, 0.14);
      this.addCallout(`STASH OR BURN COAL!`, item.xNorm, Math.max(0.18, item.yNorm - 0.05), '#ffd166');
      return { action: 'none', pan };
    }

    // 0b. Dropping a Rat onto the fat cat feeds it for a big Cat Favor boost!
    if (item.kind === 'rat' && isOverCatZone && isOverCatZone(item.xNorm, item.yNorm)) {
      this.drops.splice(idx, 1);
      this.addCallout('FED RAT TO CAT! +FAVOR!', item.xNorm, Math.max(0.24, item.yNorm - 0.06), '#ffda78');
      return { action: 'fed_cat', kind: 'rat', pan };
    }

    // 1. Check if dropped into any hanging Xmas Stocking or Burlap Sack -> restocks pointy stick or stores extra (4 per bag!)
    if (hitBagBox) {
      const emptyStick = isStickEmpty(item.kind);
      if (!emptyStick && !canStashExtra) {
        // Full-Bag Auto-Triage: rarer drops automatically swap out the most common lower-rarity stored item!
        const victim = canAutoTriage ? canAutoTriage(item.kind) : null;
        if (victim) {
          this.drops.splice(idx, 1);
          this.addCallout(
            `TRIAGE: ${getDropLabel(victim)} -> ${getDropLabel(item.kind)}!`,
            hitBagBox.cx,
            Math.max(0.16, hitBagBox.cy),
            '#ffe066'
          );
          return { action: 'stashed', kind: item.kind, triagedOut: victim, pan };
        }
        // Strictly 4 items per bag — refuse extra storage until more bags are hung!
        item.landed = false;
        item.targetY = clamp(0.75 + Math.random() * 0.07, 0.72, 0.85);
        item.vy = 0.05;
        item.vx = (Math.random() - 0.5) * 0.08;
        this.addCallout(
          stockingSeason
            ? `STOCKINGS FULL! (${ITEMS_PER_BAG}/EA)`
            : `BAGS FULL! (${ITEMS_PER_BAG}/BAG)`,
          hitBagBox.cx,
          Math.max(0.16, hitBagBox.cy),
          '#ff8a6b'
        );
        return { action: 'none', pan };
      }

      this.drops.splice(idx, 1);
      const label = emptyStick
        ? `RESTOCKED ${getDropLabel(item.kind)}!`
        : `+1 ${getDropLabel(item.kind)} IN ${containerName}!`;
      this.addCallout(label, hitBagBox.cx, Math.max(0.16, hitBagBox.cy), '#9ef5a2');
      return { action: 'stashed', kind: item.kind, pan };
    }

    // 2. If dragged directly into roaring flames, it burns up!
    if (inActiveFlames()) {
      this.drops.splice(idx, 1);
      if (item.kind === 'voodoo') {
        this.spawnVoodooGhost(item.xNorm, item.yNorm);
      } else {
        this.addCallout(`${getDropLabel(item.kind)} BURNED!`, item.xNorm, item.yNorm - 0.04, '#ff7d5c');
      }
      return { action: 'burned', kind: item.kind, pan };
    }

    // 3. Released outside a bag/stocking -> falls back to the hearth floor (still subject to 20s burn timer!)
    item.landed = false;
    item.targetY = clamp(Math.max(item.yNorm, 0.75 + Math.random() * 0.07), 0.72, 0.85);
    item.vy = 0.04;
    item.vx = clamp(item.dragVelX * 0.00018, -0.14, 0.14);
    this.addCallout(`DROP IN ${containerName}!`, item.xNorm, Math.max(0.18, item.yNorm - 0.05), '#ffd166');
    return { action: 'none', pan };
  }

  public update(
    dt: number,
    unlockedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>>,
    depletedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>>,
    displayW: number,
    displayH: number,
    doubleDropActive = false
  ): DropUpdateFx {
    const safeDt = Math.min(dt, 0.08);
    this.animTime += safeDt;

    const fx: DropUpdateFx = {
      landed: [],
      burned: [],
      sparkBursts: [],
    };

    // Periodic drop roll for regular items (1/2 chance per roll; Double-Drop Charm spawns 2 drops!)
    if (unlockedRegularConsumables.length > 0) {
      this.dropRollTimer -= safeDt;
      if (this.dropRollTimer <= 0) {
        this.dropRollTimer = doubleDropActive ? 18 + Math.random() * 14 : 26 + Math.random() * 20;
        if (Math.random() < (doubleDropActive ? 0.72 : 0.5)) {
          const pool =
            depletedRegularConsumables.length > 0 && Math.random() < 0.65
              ? depletedRegularConsumables
              : unlockedRegularConsumables;
          const pick = pool[Math.floor(Math.random() * pool.length)];
          this.spawnDrop(pick);
          if (doubleDropActive) {
            const pick2 = pool[Math.floor(Math.random() * pool.length)];
            this.spawnDrop(pick2, clamp(0.24 + Math.random() * 0.52, 0.16, 0.84), 0.04);
          }
        }
      }
    }

    // Update each falling / resting / dragged item
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += safeDt;

      if (d.id === this.grabbedId) {
        // Gravity-pendulum pivot strictly around the grab origin!
        const vx = ((d.xNorm - d.lastPivotX) * displayW) / Math.max(0.004, safeDt);
        const vy = ((d.yNorm - d.lastPivotY) * displayH) / Math.max(0.004, safeDt);
        const ax = clamp((vx - d.dragVelX) / Math.max(0.012, safeDt), -3600, 3600);
        const ay = clamp((vy - d.dragVelY) / Math.max(0.012, safeDt), -3600, 3600);
        d.dragVelX = vx * 0.72;
        d.dragVelY = vy * 0.72;
        d.lastPivotX = d.xNorm;
        d.lastPivotY = d.yNorm;

        const rx = -d.grabLocalX * displayW;
        const baseRy = -d.grabLocalY * displayH;
        const ry = Math.hypot(rx, baseRy) < 8 ? baseRy + 14 : baseRy;
        const rSq = Math.max(220, rx * rx + ry * ry);
        const cos = Math.cos(d.angle);
        const sin = Math.sin(d.angle);
        const worldRx = rx * cos - ry * sin;
        const worldRy = rx * sin + ry * cos;

        const gravAlpha = (1400 * worldRx) / rSq;
        const dragAlpha = (ax * worldRy - ay * worldRx) / (rSq * 1.4);
        d.angularVel = (d.angularVel + (gravAlpha + dragAlpha) * safeDt) * Math.exp(-3.4 * safeDt);
        d.angularVel = clamp(d.angularVel, -15, 15);
        d.angle += d.angularVel * safeDt;
        continue;
      }

      // Unpicked drops burn up if not picked up under 20 seconds!
      d.unpickedSec += safeDt;
      const timeLeft = DROP_BURN_LIMIT_SEC - d.unpickedSec;

      if (timeLeft <= 5 && Math.random() < safeDt * (timeLeft <= 2.5 ? 10 : 4.5)) {
        fx.sparkBursts.push({
          normX: d.xNorm + (Math.random() - 0.5) * 0.02,
          normY: d.yNorm - 0.01,
          count: 1,
          color: timeLeft <= 2.5 ? [255, 92, 24] : [255, 174, 48],
        });
      }

      if (d.unpickedSec >= DROP_BURN_LIMIT_SEC) {
        const pan = clamp((d.xNorm - 0.5) * 1.4, -0.8, 0.8);
        if (d.kind === 'voodoo') {
          this.spawnVoodooGhost(d.xNorm, d.yNorm);
        } else {
          this.addCallout(`${getDropLabel(d.kind)} BURNED!`, d.xNorm, Math.max(0.18, d.yNorm - 0.04), '#ff704d');
        }
        fx.burned.push({ kind: d.kind, pan, normX: d.xNorm, normY: d.yNorm });
        this.drops.splice(i, 1);
        continue;
      }

      if (!d.landed) {
        d.vy += 0.95 * safeDt;
        d.xNorm = clamp(d.xNorm + d.vx * safeDt, 0.1, 0.9);
        d.yNorm += d.vy * safeDt;
        d.angle += d.angularVel * safeDt;

        if (d.yNorm >= d.targetY) {
          d.yNorm = d.targetY;
          d.vy = -d.vy * 0.28;
          d.vx *= 0.45;
          d.angularVel *= 0.4;
          if (Math.abs(d.vy) < 0.08) {
            d.vy = 0;
            d.vx = 0;
            d.landed = true;
            d.angle = clamp(d.angle, -0.35, 0.35);
            fx.landed.push({
              kind: d.kind,
              pan: clamp((d.xNorm - 0.5) * 1.4, -0.8, 0.8),
            });
          }
        }
      } else {
        if (d.kind === 'one_ring' && Math.random() < safeDt * 5) {
          fx.sparkBursts.push({
            normX: d.xNorm,
            normY: d.yNorm,
            count: 1,
            color: [255, 214, 72],
          });
        } else if (d.kind === 'bag' && Math.random() < safeDt * 3.5) {
          fx.sparkBursts.push({
            normX: d.xNorm,
            normY: d.yNorm - 0.01,
            count: 1,
            color: [164, 245, 168],
          });
        }
      }
    }

    // Update rising chimney spirits (Voodoo Ghost & Perfect-Cook Smiling Face!)
    for (let i = this.spirits.length - 1; i >= 0; i--) {
      const sp = this.spirits[i];
      sp.age += safeDt;
      // Gently drift into the center chimney flue while rising up and out the top!
      const riseSpeed = sp.kind === 'voodoo_ghost' ? 0.31 : 0.34;
      sp.yNorm -= riseSpeed * safeDt;
      const sway = Math.sin(sp.age * (sp.kind === 'voodoo_ghost' ? 5.2 : 4.2) + sp.phase) * 0.055;
      sp.xNorm = clamp(sp.xNorm + (0.5 + sway - sp.xNorm) * clamp(safeDt * 2.4, 0, 1), 0.2, 0.8);

      if (Math.random() < safeDt * 8) {
        fx.sparkBursts.push({
          normX: sp.xNorm + (Math.random() - 0.5) * 0.025,
          normY: sp.yNorm + 0.02,
          count: 1,
          color: sp.kind === 'voodoo_ghost' ? [216, 118, 255] : [255, 228, 92],
        });
      }

      if (sp.age >= sp.duration || sp.yNorm < -0.14) {
        this.spirits.splice(i, 1);
      }
    }

    // Update floating pixel callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].age += safeDt;
      this.callouts[i].yNorm -= safeDt * 0.028;
      if (this.callouts[i].age > 2.6) {
        this.callouts.splice(i, 1);
      }
    }

    return fx;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    cellSize: number
  ): void {
    const px = Math.max(3, Math.round(cellSize * 0.44));
    const snap = (v: number) => Math.round(v / px) * px;
    const stockingSeason = isStockingSeason();

    for (const d of this.drops) {
      const isGrabbed = d.id === this.grabbedId;
      const pivotX = d.xNorm * displayW;
      const pivotY = d.yNorm * displayH;
      const timeLeft = Math.max(0, DROP_BURN_LIMIT_SEC - d.unpickedSec);
      const lifeFrac = clamp(timeLeft / DROP_BURN_LIMIT_SEC, 0, 1);

      ctx.save();
      ctx.translate(snap(pivotX), snap(pivotY));
      ctx.rotate(d.angle);

      const offsetX = isGrabbed ? -d.grabLocalX * displayW : 0;
      const offsetY = isGrabbed ? -d.grabLocalY * displayH : 0;

      const put = (lx: number, ly: number, color: string, w = 1, h = 1) => {
        ctx.fillStyle = color;
        ctx.fillRect(snap(offsetX + lx * px), snap(offsetY + ly * px), px * w, px * h);
      };

      // Subtle warm glint pulse under resting items so they are easy to spot
      if (d.landed && Math.sin(this.animTime * 5 + d.id) > 0.25) {
        put(-2, 2.2, 'rgba(255, 214, 102, 0.32)', 4, 1);
      }

      if (d.kind === 'marshmallow') {
        put(-2, -2, '#180d09', 4, 4);
        put(-1.5, -1.5, timeLeft < 4 ? '#c77c40' : '#fcf6ea', 3, 3);
        put(-1.5, 0.5, timeLeft < 4 ? '#6e3418' : '#d9c6b4', 3, 1);
        put(-1, -1, timeLeft < 4 ? '#e8a864' : '#ffffff', 1, 1);
      } else if (d.kind === 'wiener') {
        const flop = isGrabbed ? Math.sin(this.animTime * 14) * 0.6 : 0.35;
        for (let s = -4; s <= 4; s++) {
          const t = Math.abs(s) / 4;
          const sy = t * t * (0.9 + flop);
          put(s * 0.9 - 0.5, sy - 1.2, '#1d0b08', 1.6, 2.8);
          put(s * 0.9 - 0.2, sy - 0.8, timeLeft < 4 ? '#822818' : '#d15c44', 1.1, 2.0);
          put(s * 0.9 - 0.2, sy - 0.8, timeLeft < 4 ? '#c9502e' : '#f28a70', 1.0, 0.7);
        }
      } else if (d.kind === 'smores') {
        put(-2.5, -2.5, '#1a0c08', 5, 5);
        put(-2, -2, '#d69a4e', 4, 1);
        put(-2, -1, '#472114', 4, 1);
        put(-2, 0, timeLeft < 4 ? '#b86c34' : '#faf4e8', 4, 1.5);
        put(-2, 1.5, '#c78a40', 4, 1);
      } else if (d.kind === 'chestnut') {
        put(-2, -2, '#180c08', 4, 4);
        put(-1.5, -1.5, timeLeft < 4 ? '#4a1d0d' : '#8a421e', 3, 3);
        put(-1, -1.2, '#c2703a', 1.4, 1.2);
        put(-1, 0.6, '#d9b580', 2, 0.9);
      } else if (d.kind === 'apple') {
        put(-0.4, -3.1, '#5c3318', 0.9, 1.2);
        put(0.4, -3.0, '#58b848', 1.2, 0.8);
        put(-2.2, -2, '#1c0908', 4.4, 4.2);
        put(-1.8, -1.6, timeLeft < 4 ? '#782214' : '#d62a2a', 3.6, 3.4);
        put(-1.2, -1.2, '#fa7666', 1.1, 1.5);
      } else if (d.kind === 'bannock') {
        put(-2.6, -1.5, '#1c1008', 5.2, 3.2);
        put(-2.2, -1.1, timeLeft < 4 ? '#78421a' : '#e8d4a4', 4.4, 2.4);
        put(-1.2, -1.1, '#ba8846', 0.8, 2.4);
        put(0.4, -1.1, '#ba8846', 0.8, 2.4);
      } else if (d.kind === 'rat') {
        put(-3, -1.5, '#170d0a', 6, 3.5);
        put(-2, -1, timeLeft < 4 ? '#5c3322' : '#846858', 4, 2.5);
        put(-3, -0.2, '#d98c8c', 1, 1);
        put(-2, -2, '#c98888', 1, 1);
        put(2, 0, '#b57b76', 2, 1);
        put(3.5, 0.8, '#b57b76', 1, 1);
      } else if (d.kind === 'voodoo') {
        // Stitched pixel burlap voodoo doll drop!
        const burl = timeLeft < 4 ? '#754128' : '#c29a66';
        const darkBurl = timeLeft < 4 ? '#422014' : '#8e6a40';
        put(-1.5, -3.5, '#170c0a', 3, 3);
        put(-1, -3, burl, 2, 2);
        put(-1, -2.5, '#e066ff', 0.8, 0.8);
        put(0.2, -2.5, '#e066ff', 0.8, 0.8);
        put(-2.5, -0.8, darkBurl, 5, 1);
        put(-1, -0.8, burl, 2, 2.5);
        put(-1, 1.6, darkBurl, 0.9, 1.5);
        put(0.1, 1.6, darkBurl, 0.9, 1.5);
        put(1.2, -2, '#ff3b5c', 0.9, 0.9);
      } else if (d.kind === 'one_ring') {
        const shimmer = Math.sin(this.animTime * 9) > 0;
        put(-2, -2.5, '#dea820', 4, 1);
        put(-1, -2.5, shimmer ? '#fff6bd' : '#ffe05c', 2, 1);
        put(-2, 1.5, '#dea820', 4, 1);
        put(-2.5, -1.5, '#dea820', 1, 3);
        put(1.5, -1.5, '#dea820', 1, 3);
        put(0, -2.5, '#ff7714', 1, 1);
      } else if (d.kind === 'coal') {
        // Faceted jet-black anthracite lump with dim smoldering crimson glint
        put(-2.2, -2, '#09070a', 4.4, 4);
        put(-1.6, -1.5, '#1e1b24', 3.2, 3);
        put(-1.2, -1.2, '#3a3544', 1.4, 1.2);
        put(0.4, 0.2, Math.sin(this.animTime * 6 + d.id) > 0 ? '#a82616' : '#5e140c', 1, 1);
      } else if (d.kind === 'coal_bundle_16') {
        // Santa's bulging soot-black 16-coal sack with red tie & glowing coal lumps peeking out
        put(-3.2, -3.5, '#09070a', 6.4, 7.2);
        put(-2, -3.1, '#2a2630', 4, 1.2);
        put(-2.2, -1.9, '#b82525', 4.4, 0.9); // festive red tie cord
        put(-2.8, -1, '#1c1a22', 5.6, 4.4);
        put(-2, -0.4, '#322f3c', 2, 2.2);
        put(0.4, 0.8, '#9e2618', 1.2, 1.2); // smoldering ember badge
        put(-1.2, -3.8, '#201d28', 1.4, 1.1); // peeking coal lumps
        put(0.2, -3.6, '#383444', 1.2, 1.0);
      } else if (d.kind === 'bag') {
        // Dubbi-dropped seasonal Xmas Stocking (Nov 12 – Jan 23) or Burlap Storage Bag!
        if (stockingSeason) {
          put(-2, -3.5, '#1a0c0c', 5, 7.5);
          put(-1.5, -3, '#f2e8dc', 3.5, 1.5);
          put(-1.5, -1.5, timeLeft < 4 ? '#7a1c18' : '#c92626', 3.5, 3.5);
          put(-1.5, 0, '#ffd166', 3.5, 1);
          put(0, 1.5, timeLeft < 4 ? '#7a1c18' : '#c92626', 3, 2);
          put(2, 1.5, '#f2e8dc', 1, 2);
        } else {
          put(-2.5, -3.2, '#1c110a', 5, 6.8);
          put(-1.5, -2.8, '#c49d68', 3, 1.2);
          put(-1.5, -1.6, '#4a2b16', 3, 0.8);
          put(-2, -0.8, timeLeft < 4 ? '#5e3c20' : '#a37b4b', 4, 4);
          put(-1, 0.2, '#c49d68', 1, 1);
          put(0.5, 1.4, '#70502c', 1, 1);
        }
      }

      // Flickering warning flames on the drop during the last 5 seconds before it burns to ash!
      if (!isGrabbed && timeLeft <= 5) {
        const flick = Math.sin(this.animTime * 24 + d.id * 3) > 0 ? 0 : 1;
        put(-1.2 + flick * 0.6, -3.8, '#ff5914', 2, 2);
        put(-0.5 + flick * 0.4, -4.8, '#ffe047', 1, 1.5);
      }

      ctx.restore();

      // Upright tiny 20-second burn countdown pixel bar directly beneath unpicked drops
      if (!isGrabbed && d.landed) {
        const barW = px * 6;
        const barH = Math.max(3, Math.round(px * 0.7));
        const bx = Math.round(pivotX - barW * 0.5);
        const by = Math.round(pivotY + px * 3.5);
        const fillW = Math.max(1, Math.round(barW * lifeFrac));
        ctx.save();
        ctx.fillStyle = '#0e0709';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle =
          timeLeft <= 5
            ? Math.sin(this.animTime * 18) > 0
              ? '#ff3b1f'
              : '#ff9224'
            : timeLeft <= 10
            ? '#f2901e'
            : '#ffd166';
        ctx.fillRect(bx, by, fillW, barH);
        ctx.restore();
      }
    }

    // Render rising pixel-art Chimney Spirits (Voodoo Ghost & Golden Smiling Face Icon!)
    for (const sp of this.spirits) {
      const sx = snap(sp.xNorm * displayW);
      const sy = snap(sp.yNorm * displayH);
      const fadeIn = clamp(sp.age / 0.22, 0, 1);
      const fadeOut = clamp((sp.duration - sp.age) / 0.55, 0, 1);
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.translate(sx, sy);

      const put = (lx: number, ly: number, color: string, w = 1, h = 1) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(lx * px), Math.round(ly * px), Math.ceil(px * w), Math.ceil(px * h));
      };

      if (sp.kind === 'voodoo_ghost') {
        // Spooky glowing violet/spectral pixel Voodoo Doll Ghost soaring up the chimney!
        const wave = Math.round(Math.sin(sp.age * 16 + sp.phase) * 0.8);
        ctx.globalAlpha = alpha * 0.35;
        put(-4.5, -5.5, '#c25cff', 9, 10);
        ctx.globalAlpha = alpha * 0.92;
        // Spectral stitched voodoo head
        put(-2.5, -5, '#e8d8ff', 5, 4);
        put(-1.5, -6, '#f6eeff', 3, 1);
        // Glowing mystic violet button eyes + stitched X mouth
        put(-1.8, -3.8, '#9b1cff', 1.2, 1.2);
        put(0.7, -3.8, '#9b1cff', 1.2, 1.2);
        put(-1.5, -3.5, '#fff0ff', 0.5, 0.5);
        put(1.0, -3.5, '#fff0ff', 0.5, 0.5);
        put(-1, -2, '#6e2899', 2, 0.8);
        // Outstretched spectral voodoo arms + torso
        put(-4.5, -0.8 + wave * 0.5, '#d7b8ff', 9, 1.4);
        put(-2.5, -1, '#e8d8ff', 5, 4);
        put(-1, 0, '#ffffff', 2, 2);
        // Glowing ghost pin still poking out of its shoulder!
        put(2.2, -3.2, '#ff5988', 1, 1);
        // Wavy ectoplasmic ghost tail trailing beneath
        put(-2.5, 3, '#c89eff', 1.4, 2 + (wave > 0 ? 1 : 0));
        put(-0.7, 3, '#d7b8ff', 1.4, 2.5 - (wave > 0 ? 1 : 0));
        put(1.1, 3, '#c89eff', 1.4, 2 + (wave < 0 ? 1 : 0));
      } else {
        // Cheerful bright golden pixel-art Smiling Face icon rising up the chimney!
        const bob = Math.sin(sp.age * 11 + sp.phase) * 0.35;
        ctx.globalAlpha = alpha * 0.32;
        put(-4.2, -4.2 + bob, '#ffe047', 8.4, 8.4);
        ctx.globalAlpha = alpha;
        // Crisp dark outline + golden round pixel face
        put(-2.5, -4 + bob, '#1f1005', 5, 1);
        put(-3.5, -3 + bob, '#1f1005', 7, 6);
        put(-2.5, 3 + bob, '#1f1005', 5, 1);
        put(-2, -3.2 + bob, '#ffe047', 4, 6.4);
        put(-2.8, -2.2 + bob, '#ffe047', 5.6, 4.4);
        // Warm highlight & bottom shading
        put(-1.8, -2.8 + bob, '#fff7b2', 2.4, 1);
        put(-2, 2 + bob, '#f2a91d', 4, 1);
        // Happy pixel eyes
        put(-1.6, -1.2 + bob, '#1f1005', 1, 1.4);
        put(0.7, -1.2 + bob, '#1f1005', 1, 1.4);
        // Rosy cheeks
        put(-2.4, 0.2 + bob, '#ff7d5c', 0.9, 0.8);
        put(1.6, 0.2 + bob, '#ff7d5c', 0.9, 0.8);
        // Big cheerful pixel smile!
        put(-1.8, 0.6 + bob, '#1f1005', 0.9, 0.9);
        put(-1.0, 1.3 + bob, '#1f1005', 2.1, 0.9);
        put(1.0, 0.6 + bob, '#1f1005', 0.9, 0.9);
      }

      ctx.restore();
    }

    // Render crisp pixel callouts
    if (this.callouts.length > 0) {
      ctx.save();
      ctx.font = `${Math.max(11, Math.round(px * 2.4))}px "Silkscreen", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const c of this.callouts) {
        const alpha = clamp(1 - Math.max(0, (c.age - 1.6) / 1.0), 0, 1);
        const cx = Math.round(c.xNorm * displayW);
        const cy = Math.round(c.yNorm * displayH);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#0c0608';
        ctx.fillText(c.text, cx + 2, cy + 2);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, cx, cy);
      }
      ctx.restore();
    }

    // Subtle crisp pixel Drop Rescue Edge Glint along left/right rim when unpicked drops rest on the hearth!
    const unpicked = this.drops.filter((d) => d.id !== this.grabbedId && d.landed);
    if (unpicked.length > 0) {
      let leftUrgent = 0;
      let rightUrgent = 0;
      for (const d of unpicked) {
        const timeLeft = Math.max(0, DROP_BURN_LIMIT_SEC - d.unpickedSec);
        const urgency = timeLeft <= 6 ? 2 : 1;
        if (d.xNorm <= 0.5) leftUrgent = Math.max(leftUrgent, urgency);
        if (d.xNorm >= 0.5) rightUrgent = Math.max(rightUrgent, urgency);
      }

      const drawEdgeGlint = (side: 'left' | 'right', urgency: number) => {
        if (urgency <= 0) return;
        const speed = urgency === 2 ? 12 : 5.5;
        const pulse = 0.22 + (0.5 + 0.5 * Math.sin(this.animTime * speed)) * (urgency === 2 ? 0.55 : 0.32);
        const edgeX = side === 'left' ? 0 : displayW - px * 2;
        const barH = Math.round(displayH * 0.28);
        const barY = Math.round(displayH * 0.54);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = urgency === 2 ? '#ff6424' : '#ffd859';
        ctx.fillRect(edgeX, barY, px * 1.4, barH);
        ctx.fillStyle = '#fff9d6';
        ctx.fillRect(
          side === 'left' ? 0 : displayW - px * 0.8,
          barY + Math.round(barH * 0.25),
          px * 0.8,
          Math.round(barH * 0.5)
        );
        ctx.restore();
      };

      drawEdgeGlint('left', leftUrgent);
      drawEdgeGlint('right', rightUrgent);
    }
  }
}
