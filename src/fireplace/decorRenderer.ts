/**
 * Procedural pixel-art seasonal & fun hearth decoration renderer.
 * Every decoration (each stocking, candle, potion vial, garland, lights, pumpkin, tinsel)
 * is a completely separate item with its own hitbox, Monkey-Hand drag offset,
 * fire scorching/burning visuals, and One-Ring room darkening.
 */

import {
  DecorItemId,
  DecorOffsets,
  HearthDecorState,
  isStockingSeason,
  ITEMS_PER_BAG,
  MAX_EXTRA_BAGS,
} from './progression';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface DecorRenderBounds {
  gridW: number;
  gridH: number;
  sideWidth: number;
  hearthY: number;
}

export interface StorageBagBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface DecorHitBox extends StorageBagBox {
  id: DecorItemId;
}

export interface DecorPivotTransform {
  pivotX: number; // screen-space pixel X of grab origin
  pivotY: number; // screen-space pixel Y of grab origin
  angle: number;  // gravity-pendulum angle in radians
}

const DECOR_DRAW_ORDER: DecorItemId[] = [
  'garland',
  'tinsel',
  'lights',
  'stocking_left',
  'stocking_right',
  'candle_left',
  'candle_right',
  'pumpkin',
  'potion_red',
  'potion_blue',
];

export class HearthDecorRenderer {
  private getLayoutMetrics(displayW: number, displayH: number, bounds: DecorRenderBounds) {
    const { gridW, gridH, sideWidth, hearthY } = bounds;
    const cellW = displayW / gridW;
    const cellH = displayH / gridH;
    const px = Math.max(3, Math.round(Math.min(cellW, cellH) * 0.48));
    const cavityLeftPx = (sideWidth + 0.5) * cellW;
    const cavityRightPx = (gridW - sideWidth - 0.5) * cellW;
    const cavitySpanPx = Math.max(40, cavityRightPx - cavityLeftPx);
    const hearthFloorPx = hearthY * cellH;
    return { cellW, cellH, px, cavityLeftPx, cavityRightPx, cavitySpanPx, hearthFloorPx };
  }

  /**
   * Computes normalized (0..1) hitboxes for all currently enabled individual decorations.
   */
  public getHitBoxes(
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    decor: HearthDecorState,
    offsets: DecorOffsets
  ): DecorHitBox[] {
    const safeW = Math.max(1, displayW);
    const safeH = Math.max(1, displayH);
    const { cellW, px, cavityLeftPx, cavityRightPx, cavitySpanPx, hearthFloorPx } =
      this.getLayoutMetrics(safeW, safeH, bounds);
    const { sideWidth } = bounds;

    const boxes: DecorHitBox[] = [];

    const pushBox = (id: DecorItemId, rawX: number, rawY: number, rawW: number, rawH: number) => {
      const off = offsets[id];
      const ox = (off?.dx ?? 0) * safeW;
      const oy = (off?.dy ?? 0) * safeH;
      const x = (rawX + ox) / safeW;
      const y = (rawY + oy) / safeH;
      const w = rawW / safeW;
      const h = rawH / safeH;
      boxes.push({ id, x, y, w, h, cx: x + w * 0.5, cy: y + h * 0.5 });
    };

    if (decor.garland) {
      pushBox('garland', cavityLeftPx - px * 2, px * 0.4, cavitySpanPx + px * 4, px * 6.5);
    }
    if (decor.tinsel) {
      pushBox('tinsel', cavityLeftPx, px * 1.8, cavitySpanPx, px * 9.5);
    }
    if (decor.lights) {
      pushBox('lights', cavityLeftPx, px * 1.2, cavitySpanPx, px * 6.0);
    }
    if (decor.stocking_left) {
      const leftX = cavityLeftPx + px * 2;
      pushBox('stocking_left', leftX - px * 0.5, px * 3.8, px * 7, px * 10.5);
    }
    if (decor.stocking_right) {
      const rightX = cavityRightPx - px * 6;
      pushBox('stocking_right', rightX - px * 2.5, px * 3.8, px * 7, px * 10.5);
    }
    if (decor.candle_left) {
      const leftWallX = Math.max(px * 1.5, sideWidth * cellW * 0.42);
      const baseY = hearthFloorPx - px * 12;
      pushBox('candle_left', leftWallX - px * 1.5, baseY - px * 9.5, px * 6, px * 11);
    }
    if (decor.candle_right) {
      const rightWallX = safeW - Math.max(px * 4.5, sideWidth * cellW * 0.65);
      const baseY = hearthFloorPx - px * 15;
      pushBox('candle_right', rightWallX - px * 1.5, baseY - px * 8.5, px * 6, px * 10);
    }
    if (decor.pumpkin) {
      const jx = Math.max(px, sideWidth * cellW * 0.22);
      const jy = hearthFloorPx - px * 7;
      pushBox('pumpkin', jx - px, jy - px * 2, px * 8, px * 9);
    }
    if (decor.potion_red) {
      const rx = safeW - Math.max(px * 6.8, sideWidth * cellW * 0.84);
      const shelfY = hearthFloorPx - px * 5;
      pushBox('potion_red', rx - px * 1.2, shelfY - px * 3.8, px * 4.2, px * 5.6);
    }
    if (decor.potion_blue) {
      const rx = safeW - Math.max(px * 3.2, sideWidth * cellW * 0.42);
      const shelfY = hearthFloorPx - px * 5;
      pushBox('potion_blue', rx - px * 1.2, shelfY - px * 4.8, px * 4.2, px * 6.6);
    }

    return boxes;
  }

  private getExtraBagSlots(
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    extraBags: number
  ): Array<{
    baseX: number;
    baseY: number;
    mainCol: string;
    stripeCol: string;
    flip: 1 | -1;
    phase: number;
  }> {
    const count = clamp(Math.floor(extraBags), 0, MAX_EXTRA_BAGS);
    if (count <= 0) return [];
    const { cellW, px, cavityLeftPx, cavitySpanPx, hearthFloorPx } = this.getLayoutMetrics(
      displayW,
      displayH,
      bounds
    );
    const { sideWidth } = bounds;
    const leftWallX = Math.max(px * 1.3, sideWidth * cellW * 0.22);
    const rightWallX = displayW - Math.max(px * 5.8, sideWidth * cellW * 0.78);
    const jambStep = Math.max(px * 8.5, Math.min(px * 11, (hearthFloorPx - px * 20) / 3));

    const allSlots: Array<{
      baseX: number;
      baseY: number;
      mainCol: string;
      stripeCol: string;
      flip: 1 | -1;
      phase: number;
    }> = [
      // Upper mantel arch (8 evenly spaced bags between starter stockings 1 & 2, slots 3..10)
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.16 - px * 2,
        baseY: px * 4.5,
        mainCol: '#b83227',
        stripeCol: '#ffd166',
        flip: 1,
        phase: 0.7,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.84 - px * 2,
        baseY: px * 4.5,
        mainCol: '#247347',
        stripeCol: '#e85d4a',
        flip: -1,
        phase: 2.9,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.26 - px * 2,
        baseY: px * 4.7,
        mainCol: '#2e5ea8',
        stripeCol: '#f2e8dc',
        flip: 1,
        phase: 1.5,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.74 - px * 2,
        baseY: px * 4.7,
        mainCol: '#9e2b6b',
        stripeCol: '#ffd166',
        flip: -1,
        phase: 4.1,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.36 - px * 2,
        baseY: px * 4.9,
        mainCol: '#c44b23',
        stripeCol: '#2b7a3d',
        flip: 1,
        phase: 2.2,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.64 - px * 2,
        baseY: px * 4.9,
        mainCol: '#2b6b54',
        stripeCol: '#ffd166',
        flip: -1,
        phase: 5.0,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.45 - px * 2,
        baseY: px * 5.0,
        mainCol: '#7b3294',
        stripeCol: '#f2e8dc',
        flip: 1,
        phase: 3.4,
      },
      {
        baseX: cavityLeftPx + cavitySpanPx * 0.55 - px * 2,
        baseY: px * 5.0,
        mainCol: '#c92647',
        stripeCol: '#ffd166',
        flip: -1,
        phase: 1.1,
      },
      // Left & right brick jamb pegs (6 side bags, slots 11..16)
      {
        baseX: leftWallX,
        baseY: px * 6.0,
        mainCol: '#a63820',
        stripeCol: '#ffd166',
        flip: 1,
        phase: 0.4,
      },
      {
        baseX: rightWallX,
        baseY: px * 6.0,
        mainCol: '#1f6e52',
        stripeCol: '#e85d4a',
        flip: -1,
        phase: 2.6,
      },
      {
        baseX: leftWallX,
        baseY: px * 6.0 + jambStep,
        mainCol: '#2c5296',
        stripeCol: '#ffd166',
        flip: 1,
        phase: 1.8,
      },
      {
        baseX: rightWallX,
        baseY: px * 6.0 + jambStep,
        mainCol: '#8f2957',
        stripeCol: '#f2e8dc',
        flip: -1,
        phase: 4.5,
      },
      {
        baseX: leftWallX,
        baseY: px * 6.0 + jambStep * 2,
        mainCol: '#b8681f',
        stripeCol: '#2b7a3d',
        flip: 1,
        phase: 3.1,
      },
      {
        baseX: rightWallX,
        baseY: px * 6.0 + jambStep * 2,
        mainCol: '#287a3d',
        stripeCol: '#ffd166',
        flip: -1,
        phase: 5.5,
      },
    ];
    return allSlots.slice(0, count);
  }

  /**
   * Returns normalized (0..1) drop-zone hitboxes for all extra bags/stockings dropped by Dubbi.
   */
  public getExtraBagHitBoxes(
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    extraBags: number
  ): StorageBagBox[] {
    if (extraBags <= 0) return [];
    const safeW = Math.max(1, displayW);
    const safeH = Math.max(1, displayH);
    const { px } = this.getLayoutMetrics(safeW, safeH, bounds);
    const slots = this.getExtraBagSlots(safeW, safeH, bounds, extraBags);
    return slots.map((s) => {
      const rawX = s.flip === 1 ? s.baseX - px * 0.5 : s.baseX - px * 2.5;
      const rawY = s.baseY - px * 0.4;
      const x = rawX / safeW;
      const y = rawY / safeH;
      const w = (px * 7) / safeW;
      const h = (px * 10.5) / safeH;
      return { x, y, w, h, cx: x + w * 0.5, cy: y + h * 0.5 };
    });
  }

  /**
   * Returns the top-most placed individual decoration under normalized coordinates (normX, normY).
   * Checks smaller foreground items before wide overhead garlands.
   */
  public hitTest(
    normX: number,
    normY: number,
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    decor: HearthDecorState,
    offsets: DecorOffsets
  ): DecorHitBox | null {
    const boxes = this.getHitBoxes(displayW, displayH, bounds, decor, offsets);
    const pad = 0.018;

    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (
        normX >= b.x - pad &&
        normX <= b.x + b.w + pad &&
        normY >= b.y - pad &&
        normY <= b.y + b.h + pad
      ) {
        return b;
      }
    }
    return null;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    decor: HearthDecorState,
    offsets: DecorOffsets,
    burnProgress: Partial<Record<DecorItemId, number>>,
    grabbedDecorId: DecorItemId | null,
    time: number,
    liveHeat: number,
    roomDarkness = 0,
    pivots?: Partial<Record<DecorItemId, DecorPivotTransform>>,
    sackItemCount = 0,
    highlightSacks = false,
    extraBags = 0,
    grandMantel = false
  ): void {
    const anyActive = DECOR_DRAW_ORDER.some((id) => decor[id]) || extraBags > 0 || grandMantel;
    if (!anyActive) return;
    const stockingSeason = isStockingSeason();

    const { cellW, px, cavityLeftPx, cavityRightPx, cavitySpanPx, hearthFloorPx } =
      this.getLayoutMetrics(displayW, displayH, bounds);
    const { sideWidth } = bounds;
    const snap = (v: number) => Math.round(v / px) * px;

    const renderWithOffset = (
      id: DecorItemId,
      drawFn: (
        put: (x: number, y: number, color: string, w?: number, h?: number) => void,
        ox: number,
        oy: number,
        burn: number
      ) => void
    ) => {
      const off = offsets[id];
      const burn = clamp(burnProgress[id] ?? 0, 0, 1);
      const isGrabbed = grabbedDecorId === id;
      const pivot = pivots?.[id];
      const jitterX = burn > 0.04 ? Math.sin(time * 38 + id.length * 3) * px * 0.45 * burn : 0;
      const jitterY = isGrabbed ? Math.sin(time * 12) * px * 0.15 : 0;
      const ox = (off?.dx ?? 0) * displayW + jitterX;
      const oy = (off?.dy ?? 0) * displayH + jitterY;

      const put = (x: number, y: number, color: string, w = 1, h = 1) => {
        let finalColor = color;
        if (burn > 0.06) {
          const hash = Math.abs(Math.sin((x + y) * 0.13 + time * 8));
          if (burn > 0.72 && hash > 1.0 - (burn - 0.65) * 2.1) {
            return; // crumbling away to ash!
          }
          if (hash < burn * 0.65) {
            finalColor = hash < burn * 0.26 ? '#ff7814' : '#241410';
          }
        }
        ctx.fillStyle = finalColor;
        ctx.fillRect(snap(x + ox), snap(y + oy), px * w, px * h);
      };

      ctx.save();
      if (roomDarkness > 0.02) {
        ctx.globalAlpha = clamp(1 - roomDarkness * 0.62, 0.28, 1);
      }
      // Gravity-pendulum pivot strictly around the exact grab origin!
      if (pivot && Math.abs(pivot.angle) > 0.002) {
        ctx.translate(pivot.pivotX, pivot.pivotY);
        ctx.rotate(pivot.angle);
        ctx.translate(-pivot.pivotX, -pivot.pivotY);
      }
      drawFn(put, ox, oy, burn);

      // Subtle glowing ember flame tongues licking off a burning decoration
      if (burn > 0.08) {
        const hitBoxes = this.getHitBoxes(displayW, displayH, bounds, { ...decor }, offsets);
        const box = hitBoxes.find((b) => b.id === id);
        if (box) {
          const flameCount = 3 + Math.floor(burn * 6);
          for (let f = 0; f < flameCount; f++) {
            const fx = (box.x + ((f + 0.5) / flameCount) * box.w) * displayW;
            const fy = (box.y + box.h * 0.45) * displayH - ((time * 28 + f * 9) % (px * 4));
            ctx.fillStyle = f % 2 === 0 ? '#ff6a14' : '#ffd84c';
            ctx.fillRect(snap(fx), snap(fy), px, px * 1.4);
          }
        }
      }
      ctx.restore();
    };

    // Distinct holiday color segment palettes (4 festive stripes per stocking, high contrast against base color)
    const getStockingSegmentColors = (mainCol: string, bagIdx: number): [string, string, string, string] => {
      const palettes: Array<[string, string, string, string]> = [
        ['#ffd147', '#2fa84f', '#48b8ff', '#f5f0e1'], // gold, holly green, ice blue, snow cream
        ['#e63232', '#ffd147', '#48b8ff', '#f5f0e1'], // berry red, gold, ice blue, snow cream
        ['#ffd147', '#e63975', '#34c759', '#f5f0e1'], // gold, cranberry, bright green, snow cream
        ['#34c759', '#ffd147', '#ff6b35', '#70d6ff'], // holly green, gold, tangerine, frost blue
      ];
      // Pick palette whose colors contrast cleanly with this stocking's knit base
      if (mainCol === '#c92626' || mainCol === '#b83227' || mainCol === '#a63820' || mainCol === '#c44b23') {
        return palettes[0];
      }
      if (mainCol === '#236e37' || mainCol === '#247347' || mainCol === '#2b6b54' || mainCol === '#1f6e52' || mainCol === '#287a3d') {
        return palettes[1];
      }
      return palettes[(bagIdx + 2) % palettes.length];
    };

    // Earthy brown, green, and beige woven segment palettes for burlap bags (no two adjacent stripes share a color)
    const BAG_SEGMENT_PALETTES: Array<[string, string, string, string]> = [
      ['#4d2912', '#3f6e34', '#e6d2aa', '#4d2912'], // brown, green, beige, brown
      ['#3f6e34', '#e6d2aa', '#4d2912', '#3f6e34'], // green, beige, brown, green
      ['#e6d2aa', '#4d2912', '#3f6e34', '#e6d2aa'], // beige, brown, green, beige
    ];
    const BAG_SEGMENT_HIGHLIGHT: Record<string, string> = {
      '#4d2912': '#6e3d1d', // warm saddle brown weave accent
      '#3f6e34': '#578f49', // moss green weave accent
      '#e6d2aa': '#f5e7c9', // linen beige weave accent
    };

    const drawSingleStocking = (
      put: (x: number, y: number, color: string, w?: number, h?: number) => void,
      baseX: number,
      baseY: number,
      mainCol: string,
      _stripeCol: string,
      flip: 1 | -1,
      phase: number,
      storedCount: number,
      bagIdx: number
    ) => {
      const filled = clamp(Math.floor(storedCount), 0, ITEMS_PER_BAG);
      const sway = Math.round(Math.sin(time * 1.9 + phase) * 0.55) * px;
      const sx = baseX + sway;

      // Drop-target golden pulse border when player is dragging a falling item
      if (highlightSacks) {
        const pulse = Math.sin(time * 10) > 0 ? '#ffd166' : '#ff9924';
        put(sx - px, baseY - px, pulse, 6, 1);
        put(sx - px, baseY + px * 10, pulse, 6, 1);
        put(sx - px, baseY, pulse, 1, 10);
        put(sx + px * 5, baseY, pulse, 1, 10);
      }

      if (stockingSeason) {
        // Festive Xmas Stocking (Nov 12 – Jan 23):
        // One vibrant holiday color stripe per added object (0..4, filling bottom to top!)
        const legW = filled >= 2 ? 5 : 4;
        const segColors = getStockingSegmentColors(mainCol, bagIdx);

        if (filled >= ITEMS_PER_BAG) {
          // Peeking festive treats at top cuff when completely full (4/4)
          put(sx + px * 0.5, baseY - px, '#d15c44', 1, 1);
          put(sx + px * 2, baseY - px, '#fff5e0', 1, 1);
          put(sx + px * 3, baseY - px, '#ffd147', 1, 1);
        }

        // Fluffy white cuff (rows 0..1)
        put(sx, baseY, '#f2e8dc', 4, 1);
        put(sx, baseY + px * 1, '#cfc0b0', 4, 1);

        // Knit stocking shaft (rows 2..6) and foot (rows 7..9)
        put(sx, baseY + px * 2, mainCol, legW, 5);
        const footW = legW + 2;
        const footStartX = flip === 1 ? sx : sx - px * 2;
        put(footStartX, baseY + px * 7, mainCol, footW, 3);
        // White heel/toe trim cap flush at toe tip
        const toeCapX = flip === 1 ? footStartX + px * (footW - 1) : footStartX;
        put(toeCapX, baseY + px * 7, '#f2e8dc', 1, 3);

        // 1 crisp colored holiday stripe per stored item (bottom-up: row 8 -> 6 -> 4 -> 2)
        if (filled >= 1) {
          // Segment 1 across foot (flush against white toe cap)
          const seg1X = flip === 1 ? footStartX : footStartX + px;
          put(seg1X, baseY + px * 8, segColors[0], footW - 1, 1);
        }
        if (filled >= 2) {
          // Segment 2 across lower shaft
          put(sx, baseY + px * 6, segColors[1], legW, 1);
        }
        if (filled >= 3) {
          // Segment 3 across mid shaft
          put(sx, baseY + px * 4, segColors[2], legW, 1);
        }
        if (filled >= 4) {
          // Segment 4 across upper shaft
          put(sx, baseY + px * 2, segColors[3], legW, 1);
        }

        put(sx, baseY + px * 10, 'rgba(10,4,6,0.45)', legW, 1);
      } else {
        // Weathered Stitched Burlap Bag (Jan 24 – Nov 11):
        // One woven brown, green, or beige segment stripe per added object (0..4, bottom to top!)
        const burlapMain = flip === 1 ? '#8c683e' : '#805e37';
        const burlapShade = '#4a321a';
        const burlapLight = '#b8915c';
        const bagPalette = BAG_SEGMENT_PALETTES[bagIdx % BAG_SEGMENT_PALETTES.length];

        // Iron wall peg + gathered burlap neck + hemp twine tie (rows -1..1)
        put(sx + px * 1.5, baseY - px, '#3d333b', 1, 1);
        put(sx + px * 0.5, baseY, burlapLight, 3, 1);
        put(sx + px * 0.5, baseY + px * 1, '#3b2110', 3, 1);

        if (filled >= ITEMS_PER_BAG) {
          // Tiny peeking goodies at sack rim when completely full (4/4)
          put(sx + px * 1, baseY - px, '#d15c44', 1, 1);
          put(sx + px * 2.5, baseY - px, '#ffd147', 1, 1);
        }

        // Plump stitched burlap belly (rows 2..9)
        const wCells = filled >= 2 ? 6 : 5;
        const leftShift = filled >= 2 ? -px * 0.5 : 0;
        const innerX = sx + leftShift + px * 0.5;
        const innerW = wCells - 1;
        put(sx + leftShift, baseY + px * 2, burlapShade, wCells, 8);
        put(innerX, baseY + px * 2, burlapMain, innerW, 7);

        // Subtle empty burlap weave texture when unfilled
        if (filled === 0) {
          put(innerX + px * 0.5, baseY + px * 4, burlapLight, 1, 1);
          put(innerX + px * 2.5, baseY + px * 6, burlapLight, 1, 1);
        }

        // 1 brown, green, or beige woven stripe segment per stored item (bottom-up: row 8 -> 6 -> 4 -> 2)
        const segRows = [8, 6, 4, 2];
        for (let s = 0; s < filled; s++) {
          const segCol = bagPalette[s];
          const accentCol = BAG_SEGMENT_HIGHLIGHT[segCol] ?? segCol;
          const ry = baseY + px * segRows[s];
          put(innerX, ry, segCol, innerW, 1);
          // Tiny woven stitch highlight pixel so the stripe reads as textured sack cloth
          put(innerX + px * ((s % 2) + 1), ry, accentCol, 1, 1);
        }

        // Bottom shadow under sack
        put(sx + leftShift, baseY + px * 10, 'rgba(10,4,6,0.45)', wCells, 1);
      }
    };

    const drawSingleCandle = (
      put: (x: number, y: number, color: string, w?: number, h?: number) => void,
      ox: number,
      oy: number,
      cx: number,
      baseY: number,
      heightCells: number,
      phase: number
    ) => {
      put(cx - px, baseY, '#2b1b20', 5, 1);
      put(cx, baseY + px, '#170d10', 3, 1);
      const topY = baseY - px * heightCells;
      put(cx, topY, '#f0dec2', 3, heightCells);
      put(cx + px * 2, topY, '#c7ab87', 1, heightCells);
      put(cx, topY + px, '#fff2db', 1, 2);
      put(cx + px * 2, topY + px, '#e8cfa9', 1, 3);
      put(cx + px, topY - px, '#1a1210');
      const flick = Math.round(Math.sin(time * 13 + phase) * 0.5) * px;
      const fx = cx + px + flick * 0.4;
      const fy = topY - px * 3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 168, 48, 0.25)';
      ctx.fillRect(snap(fx + ox - px * 1.5), snap(fy + oy - px), px * 4, px * 4);
      ctx.restore();
      put(fx, fy, '#ff8814');
      put(fx, fy + px, '#ffe45e');
      put(fx, fy + px * 1.2, '#fffbe6', 0.7, 0.7);
    };

    // 0. Grand Hearth Mantel (50-Smile Milestone: gilded filigree lintel bar, center golden crest & twin brass candelabra!)
    if (grandMantel) {
      ctx.save();
      if (roomDarkness > 0.02) {
        ctx.globalAlpha = clamp(1 - roomDarkness * 0.58, 0.32, 1);
      }
      const putM = (x: number, y: number, col: string, w = 1, h = 1) => {
        ctx.fillStyle = col;
        ctx.fillRect(snap(x), snap(y), Math.ceil(px * w), Math.ceil(px * h));
      };
      // Ornate gilded mantel trim bar across the top lintel
      const trimCols = Math.floor(cavitySpanPx / px);
      for (let i = -3; i <= trimCols + 3; i++) {
        const mx = cavityLeftPx + i * px;
        const isNotch = i % 4 === 0;
        putM(mx, 0, '#5e3c0c', 1, 1.8);
        putM(mx, px * 0.3, isNotch ? '#fff0a6' : '#d9a42e', 1, 1);
        if (isNotch) {
          putM(mx, px * 1.4, '#b8821c', 1, 0.8);
        }
      }
      // Center radiant golden hearth medallion crest
      const midX = cavityLeftPx + cavitySpanPx * 0.5;
      const shimmer = Math.sin(time * 4.5) > 0;
      putM(midX - px * 4, px * 0.2, '#2b1908', 8, 4.4);
      putM(midX - px * 3.4, px * 0.5, '#c9921e', 6.8, 3.6);
      putM(midX - px * 2.4, px * 1.0, '#ffd859', 4.8, 2.4);
      putM(midX - px * 1.0, px * 1.4, shimmer ? '#fffbe0' : '#ff9924', 2, 1.4);
      // Scroll finials at left & right arch corners
      for (const fx of [cavityLeftPx - px * 2, cavityRightPx + px * 0.5]) {
        putM(fx, px * 0.5, '#a87416', 2.4, 2.4);
        putM(fx + px * 0.4, px * 0.8, '#ffe278', 1.4, 1.2);
      }
      // Twin gilded 3-branch mantel candelabra on left & right brick piers!
      const drawCandelabrum = (cx: number, baseY: number, phase: number) => {
        putM(cx - px * 2.2, baseY, '#a67418', 5.4, 1.1);
        putM(cx, baseY - px * 4, '#d9a42e', 1.2, 4.2);
        putM(cx - px * 2.4, baseY - px * 3.2, '#e6b83c', 6.0, 1.0);
        for (const off of [-2.2, 0, 2.2]) {
          const bx = cx + off * px;
          const by = baseY - px * (off === 0 ? 5.6 : 4.6);
          putM(bx, by, '#f5e8cc', 1.2, off === 0 ? 2.4 : 1.6);
          const flick = Math.round(Math.sin(time * 13 + phase + off) * 0.4) * px;
          putM(bx + flick * 0.4, by - px * 1.6, '#ff8814', 1.1, 1.4);
          putM(bx + flick * 0.4, by - px * 1.0, '#fff299', 0.8, 0.8);
        }
      };
      drawCandelabrum(Math.max(px * 3.2, sideWidth * cellW * 0.48), px * 9.5, 0.4);
      drawCandelabrum(displayW - Math.max(px * 4.2, sideWidth * cellW * 0.54), px * 9.5, 2.8);
      ctx.restore();
    }

    // 1. Pine Garland draped across the top hearth lintel with red holly berries
    if (decor.garland) {
      renderWithOffset('garland', (put) => {
        const cols = Math.floor(cavitySpanPx / px);
        for (let i = -2; i <= cols + 2; i++) {
          const t = i / Math.max(1, cols);
          const sag = Math.sin(t * Math.PI) * px * 2.8 + Math.sin(t * Math.PI * 3) * px * 0.9;
          const gx = cavityLeftPx + i * px;
          const gy = px * 0.8 + sag;

          put(gx, gy + px * 2, '#0d1f12');
          put(gx, gy, i % 3 === 0 ? '#1d4d27' : '#153a1d');
          put(gx, gy + px, i % 2 === 0 ? '#276332' : '#1b4724');
          if (i % 4 === 1) {
            put(gx, gy + px * 2, '#1f5228');
          }
          if (i > 1 && i < cols - 1 && i % 9 === 4) {
            put(gx, gy + px, '#d92626');
            put(gx + px, gy + px, '#ff5940');
          } else if (i % 7 === 2) {
            put(gx, gy + px * 1, liveHeat > 0.65 ? '#488a3c' : '#316e32');
          }
        }
      });
    }

    // 2. Shimmering Metallic Festive Tinsel & Pixel Baubles
    if (decor.tinsel) {
      renderWithOffset('tinsel', (put) => {
        const cols = Math.floor(cavitySpanPx / px);
        const baubleColors = ['#e83333', '#38a3ff', '#ffd138', '#d442f5'];
        for (let i = 0; i <= cols; i++) {
          const t = i / Math.max(1, cols);
          const drape = Math.sin(t * Math.PI * 2) * px * 1.4 + Math.sin(t * Math.PI) * px * 3.8;
          const tx = cavityLeftPx + i * px;
          const ty = px * 2.2 + drape;
          const shimmer = ((Math.floor(time * 5) + i) % 5) === 0;
          put(tx, ty, shimmer ? '#fff4c2' : i % 2 === 0 ? '#d4a64a' : '#8f6929');
          if (i % 3 === 0) {
            put(tx, ty + px, shimmer ? '#ffe082' : '#a87d32');
          }
          if (i > 4 && i < cols - 4 && i % 14 === 7) {
            const bCol = baubleColors[Math.floor(i / 14) % baubleColors.length];
            put(tx, ty + px * 2, '#d9c58c');
            put(tx - px, ty + px * 3, bCol, 3, 2);
            put(tx, ty + px * 3, '#ffffff');
            put(tx, ty + px * 5, bCol);
          }
        }
      });
    }

    // 3. Twinkling Fairy Lights along the firebox arch
    if (decor.lights) {
      renderWithOffset('lights', (put, ox, oy) => {
        const lightCount = clamp(Math.floor(cavitySpanPx / (px * 7)), 6, 16);
        const palette = ['#ff5947', '#ffd644', '#4be37b', '#52b4ff', '#ff8c38'];
        const cordSteps = Math.floor(cavitySpanPx / px);
        for (let i = 0; i <= cordSteps; i++) {
          const t = i / Math.max(1, cordSteps);
          const sag = Math.sin(t * Math.PI) * px * 3.2;
          put(cavityLeftPx + i * px, px * 1.6 + sag, '#141016');
        }
        for (let i = 0; i < lightCount; i++) {
          const t = (i + 0.5) / lightCount;
          const sag = Math.sin(t * Math.PI) * px * 3.2;
          const lx = cavityLeftPx + t * cavitySpanPx;
          const ly = px * 2.4 + sag;
          const color = palette[i % palette.length];
          const blink = Math.sin(time * 3.4 + i * 1.7) > -0.35;

          if (blink) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.24;
            ctx.fillRect(snap(lx + ox - px), snap(ly + oy - px), px * 3, px * 3);
            ctx.restore();
            put(lx, ly, color);
            put(lx, ly, '#fff9e6', 0.6, 0.6);
          } else {
            put(lx, ly, '#3a2d33');
          }
        }
      });
    }

    // 4. Separate Left Xmas Stocking / Burlap Storage Sack
    let bagRenderIdx = 0;
    if (decor.stocking_left) {
      const idx = bagRenderIdx;
      const storedCount = clamp(sackItemCount - idx * ITEMS_PER_BAG, 0, ITEMS_PER_BAG);
      bagRenderIdx++;
      renderWithOffset('stocking_left', (put) => {
        const leftX = cavityLeftPx + px * 2;
        drawSingleStocking(put, leftX, px * 4.2, '#c92626', '#2b7a3d', 1, 0, storedCount, idx);
      });
    }

    // 5. Separate Right Xmas Stocking / Burlap Storage Sack
    if (decor.stocking_right) {
      const idx = bagRenderIdx;
      const storedCount = clamp(sackItemCount - idx * ITEMS_PER_BAG, 0, ITEMS_PER_BAG);
      bagRenderIdx++;
      renderWithOffset('stocking_right', (put) => {
        const rightX = cavityRightPx - px * 6;
        drawSingleStocking(put, rightX, px * 4.2, '#236e37', '#e8a838', -1, 2.2, storedCount, idx);
      });
    }

    // 5b. Extra Hanging Xmas Stockings / Burlap Sacks gifted by Dubbi the house elf (+4 storage each!)
    if (extraBags > 0) {
      const extraSlots = this.getExtraBagSlots(displayW, displayH, bounds, extraBags);
      const putPlain = (x: number, y: number, color: string, w = 1, h = 1) => {
        ctx.fillStyle = color;
        ctx.fillRect(snap(x), snap(y), px * w, px * h);
      };
      ctx.save();
      if (roomDarkness > 0.02) {
        ctx.globalAlpha = clamp(1 - roomDarkness * 0.62, 0.28, 1);
      }
      for (const slot of extraSlots) {
        const idx = bagRenderIdx;
        const storedCount = clamp(sackItemCount - idx * ITEMS_PER_BAG, 0, ITEMS_PER_BAG);
        bagRenderIdx++;
        drawSingleStocking(
          putPlain,
          slot.baseX,
          slot.baseY,
          slot.mainCol,
          slot.stripeCol,
          slot.flip,
          slot.phase,
          storedCount,
          idx
        );
      }
      ctx.restore();
    }

    // 6. Separate Left Beeswax Candle
    if (decor.candle_left) {
      renderWithOffset('candle_left', (put, ox, oy) => {
        const leftWallX = Math.max(px * 1.5, sideWidth * cellW * 0.42);
        drawSingleCandle(put, ox, oy, leftWallX, hearthFloorPx - px * 12, 6, 0.5);
      });
    }

    // 7. Separate Right Beeswax Candle
    if (decor.candle_right) {
      renderWithOffset('candle_right', (put, ox, oy) => {
        const rightWallX = displayW - Math.max(px * 4.5, sideWidth * cellW * 0.65);
        drawSingleCandle(put, ox, oy, rightWallX, hearthFloorPx - px * 15, 5, 2.7);
      });
    }

    // 8. Glowing Carved Autumn Jack-o'-Lantern perched beside the lower left hearth pillar
    if (decor.pumpkin) {
      renderWithOffset('pumpkin', (put) => {
        const jx = Math.max(px, sideWidth * cellW * 0.22);
        const jy = hearthFloorPx - px * 7;
        const glowFlick = 0.75 + 0.25 * Math.sin(time * 11.5);

        put(jx + px * 2, jy - px, '#2f6e27', 2, 1);
        put(jx, jy, '#c94f12', 6, 6);
        put(jx + px, jy, '#eb6b1a', 4, 6);
        put(jx + px * 2, jy, '#ff8424', 2, 6);
        put(jx, jy + px * 5, '#8a2f0b', 6, 1);
        const eyeCol = glowFlick > 0.85 ? '#fff394' : '#ffbf29';
        put(jx + px, jy + px * 1.5, eyeCol);
        put(jx + px * 4, jy + px * 1.5, eyeCol);
        put(jx + px, jy + px * 3.8, eyeCol, 4, 1);
        put(jx + px * 2, jy + px * 3.8, '#8a2f0b');
      });
    }

    // 9. Separate Red Health Potion Vial
    if (decor.potion_red) {
      renderWithOffset('potion_red', (put) => {
        const rx = displayW - Math.max(px * 6.8, sideWidth * cellW * 0.84);
        const shelfY = hearthFloorPx - px * 5;
        const pulse = Math.sin(time * 4.2) > 0;
        put(rx - px, shelfY, '#42261b', 3.5, 1);
        put(rx - px * 0.5, shelfY + px, '#21110b', 2.5, 1);
        put(rx, shelfY - px * 3, '#c7b8a8', 1, 1);
        put(rx - px * 0.5, shelfY - px * 2, '#d92338', 2, 2);
        put(rx, shelfY - px * 2, pulse ? '#ff8090' : '#ff475e', 1, 1);
      });
    }

    // 10. Separate Blue Mana Potion Vial
    if (decor.potion_blue) {
      renderWithOffset('potion_blue', (put) => {
        const rx = displayW - Math.max(px * 3.2, sideWidth * cellW * 0.42);
        const shelfY = hearthFloorPx - px * 5;
        const pulse = Math.sin(time * 4.2 + 1.6) > 0;
        put(rx - px, shelfY, '#42261b', 3.5, 1);
        put(rx - px * 0.5, shelfY + px, '#21110b', 2.5, 1);
        put(rx, shelfY - px * 4, '#c7b8a8', 1, 1);
        put(rx - px * 0.5, shelfY - px * 3, '#2694f5', 2, 3);
        put(rx, shelfY - px * 2, pulse ? '#a8ecff' : '#57c7ff', 1, 1);
      });
    }
  }
}
