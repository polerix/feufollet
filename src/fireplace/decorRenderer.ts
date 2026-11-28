/**
 * Procedural pixel-art seasonal & fun hearth decoration renderer.
 * Every decoration (each stocking, candle, potion vial, garland, lights, pumpkin, tinsel)
 * is a completely separate item with its own hitbox, Monkey-Hand drag offset,
 * fire scorching/burning visuals, and One-Ring room darkening.
 */

import { DecorItemId, DecorOffsets, HearthDecorState } from './progression';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface DecorRenderBounds {
  gridW: number;
  gridH: number;
  sideWidth: number;
  hearthY: number;
}

export interface DecorHitBox {
  id: DecorItemId;
  // Normalized 0..1 viewport bounding box
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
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
    roomDarkness = 0
  ): void {
    const anyActive = DECOR_DRAW_ORDER.some((id) => decor[id]);
    if (!anyActive) return;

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
      const jitterX = burn > 0.04 ? Math.sin(time * 38 + id.length * 3) * px * 0.45 * burn : 0;
      const jitterY = isGrabbed ? Math.sin(time * 12) * px * 0.25 : 0;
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

    const drawSingleStocking = (
      put: (x: number, y: number, color: string, w?: number, h?: number) => void,
      baseX: number,
      baseY: number,
      mainCol: string,
      stripeCol: string,
      flip: 1 | -1,
      phase: number
    ) => {
      const sway = Math.round(Math.sin(time * 1.9 + phase) * 0.55) * px;
      const sx = baseX + sway;
      put(sx, baseY, '#f2e8dc', 4, 2);
      put(sx, baseY + px * 1, '#cfc0b0', 4, 1);
      put(sx, baseY + px * 2, mainCol, 4, 5);
      put(sx, baseY + px * 4, stripeCol, 4, 1);
      const toeX = flip === 1 ? sx + px * 2 : sx - px * 2;
      put(toeX, baseY + px * 6, mainCol, 4, 3);
      put(flip === 1 ? toeX + px * 3 : toeX, baseY + px * 6, '#f2e8dc', 1, 3);
      put(sx, baseY + px * 9, 'rgba(10,4,6,0.45)', 4, 1);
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

    // 4. Separate Red Knit Holiday Stocking (left upper masonry)
    if (decor.stocking_left) {
      renderWithOffset('stocking_left', (put) => {
        const leftX = cavityLeftPx + px * 2;
        drawSingleStocking(put, leftX, px * 4.2, '#c92626', '#2b7a3d', 1, 0);
      });
    }

    // 5. Separate Green Knit Holiday Stocking (right upper masonry)
    if (decor.stocking_right) {
      renderWithOffset('stocking_right', (put) => {
        const rightX = cavityRightPx - px * 6;
        drawSingleStocking(put, rightX, px * 4.2, '#236e37', '#e8a838', -1, 2.2);
      });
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
