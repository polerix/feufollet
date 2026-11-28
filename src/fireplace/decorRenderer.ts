/**
 * Procedural pixel-art seasonal & fun hearth decoration renderer.
 * Renders pine garland, hanging knit stockings, twinkling fairy lights,
 * dripping beeswax candles, glowing jack-o'-lantern, shimmering tinsel,
 * and glowing alchemist potion vials cleanly on the chunky pixel grid.
 */

import { HearthDecorState } from './progression';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface DecorRenderBounds {
  gridW: number;
  gridH: number;
  sideWidth: number;
  hearthY: number;
}

export class HearthDecorRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    displayW: number,
    displayH: number,
    bounds: DecorRenderBounds,
    decor: HearthDecorState,
    time: number,
    liveHeat: number
  ): void {
    const anyActive =
      decor.garland ||
      decor.stockings ||
      decor.candles ||
      decor.lights ||
      decor.pumpkin ||
      decor.tinsel ||
      decor.potions;

    if (!anyActive) return;

    const { gridW, gridH, sideWidth, hearthY } = bounds;
    const cellW = displayW / gridW;
    const cellH = displayH / gridH;
    // Use crisp 0.5-brick sub-pixel blocks so decor looks authentically pixelated yet richly detailed
    const px = Math.max(3, Math.round(Math.min(cellW, cellH) * 0.48));
    const snap = (v: number) => Math.round(v / px) * px;

    const cavityLeftPx = (sideWidth + 0.5) * cellW;
    const cavityRightPx = (gridW - sideWidth - 0.5) * cellW;
    const cavitySpanPx = Math.max(40, cavityRightPx - cavityLeftPx);
    const hearthFloorPx = hearthY * cellH;

    const put = (x: number, y: number, color: string, w = 1, h = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(snap(x), snap(y), px * w, px * h);
    };

    ctx.save();

    // 1. Pine Garland draped across the top hearth lintel with red holly berries
    if (decor.garland) {
      const cols = Math.floor(cavitySpanPx / px);
      for (let i = -2; i <= cols + 2; i++) {
        const t = i / Math.max(1, cols);
        const sag = Math.sin(t * Math.PI) * px * 2.8 + Math.sin(t * Math.PI * 3) * px * 0.9;
        const gx = cavityLeftPx + i * px;
        const gy = px * 0.8 + sag;

        // Shadow underside
        put(gx, gy + px * 2, '#0d1f12');
        // Rich pine needle layers
        put(gx, gy, i % 3 === 0 ? '#1d4d27' : '#153a1d');
        put(gx, gy + px, i % 2 === 0 ? '#276332' : '#1b4724');
        if (i % 4 === 1) {
          put(gx, gy + px * 2, '#1f5228');
        }
        // Bright red holly berries & warm firelit needle glints
        if (i > 1 && i < cols - 1 && i % 9 === 4) {
          put(gx, gy + px, '#d92626');
          put(gx + px, gy + px, '#ff5940');
        } else if (i % 7 === 2) {
          put(gx, gy + px * 1, liveHeat > 0.65 ? '#488a3c' : '#316e32');
        }
      }
    }

    // 2. Shimmering Metallic Festive Tinsel & Pixel Baubles
    if (decor.tinsel) {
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
        // Hanging round pixel ornaments
        if (i > 4 && i < cols - 4 && i % 14 === 7) {
          const bCol = baubleColors[(Math.floor(i / 14)) % baubleColors.length];
          put(tx, ty + px * 2, '#d9c58c');
          put(tx - px, ty + px * 3, bCol, 3, 2);
          put(tx, ty + px * 2 + px, '#ffffff');
          put(tx, ty + px * 5, bCol);
        }
      }
    }

    // 3. Twinkling Fairy Lights along the firebox arch
    if (decor.lights) {
      const lightCount = clamp(Math.floor(cavitySpanPx / (px * 7)), 6, 16);
      const palette = ['#ff5947', '#ffd644', '#4be37b', '#52b4ff', '#ff8c38'];
      // Dark cord wire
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
          ctx.fillRect(snap(lx - px), snap(ly - px), px * 3, px * 3);
          ctx.restore();
          put(lx, ly, color);
          put(lx, ly, '#fff9e6', 0.6, 0.6);
        } else {
          put(lx, ly, '#3a2d33');
        }
      }
    }

    // 4. Hanging Knit Holiday Stockings (left & right upper side masonry)
    if (decor.stockings) {
      const drawStocking = (baseX: number, baseY: number, mainCol: string, stripeCol: string, flip: 1 | -1, phase: number) => {
        const sway = Math.round(Math.sin(time * 1.9 + phase) * 0.55) * px;
        const sx = baseX + sway;
        // White fluffy cuff
        put(sx, baseY, '#f2e8dc', 4, 2);
        put(sx, baseY + px * 1, '#cfc0b0', 4, 1);
        // Stocking leg
        put(sx, baseY + px * 2, mainCol, 4, 5);
        put(sx, baseY + px * 4, stripeCol, 4, 1);
        // Heel & toe
        const toeX = flip === 1 ? sx + px * 2 : sx - px * 2;
        put(toeX, baseY + px * 6, mainCol, 4, 3);
        put(flip === 1 ? toeX + px * 3 : toeX, baseY + px * 6, '#f2e8dc', 1, 3);
        // Dark outline shadow on inner fire side
        put(sx, baseY + px * 9, 'rgba(10,4,6,0.45)', 4, 1);
      };

      const leftX = cavityLeftPx + px * 2;
      const rightX = cavityRightPx - px * 6;
      const stockY = px * 4.2;
      drawStocking(leftX, stockY, '#c92626', '#2b7a3d', 1, 0);
      drawStocking(rightX, stockY, '#236e37', '#e8a838', -1, 2.2);
    }

    // 5. Dripping Beeswax Candles perched on brick side ledges with flickering flames
    if (decor.candles) {
      const drawCandle = (cx: number, baseY: number, heightCells: number, phase: number) => {
        // Dark stone shelf bracket
        put(cx - px, baseY, '#2b1b20', 5, 1);
        put(cx, baseY + px, '#170d10', 3, 1);
        // Wax body
        const topY = baseY - px * heightCells;
        put(cx, topY, '#f0dec2', 3, heightCells);
        put(cx + px * 2, topY, '#c7ab87', 1, heightCells); // warm shaded side
        // Melted wax drips
        put(cx, topY + px, '#fff2db', 1, 2);
        put(cx + px * 2, topY + px, '#e8cfa9', 1, 3);
        // Wick
        put(cx + px, topY - px, '#1a1210');
        // Flickering pixel candle flame
        const flick = Math.round(Math.sin(time * 13 + phase) * 0.5) * px;
        const fx = cx + px + flick * 0.4;
        const fy = topY - px * 3;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255, 168, 48, 0.25)';
        ctx.fillRect(snap(fx - px * 1.5), snap(fy - px), px * 4, px * 4);
        ctx.restore();
        put(fx, fy, '#ff8814');
        put(fx, fy + px, '#ffe45e');
        put(fx, fy + px * 1.2, '#fffbe6', 0.7, 0.7);
      };

      const leftWallX = Math.max(px * 1.5, sideWidth * cellW * 0.42);
      const rightWallX = displayW - Math.max(px * 4.5, sideWidth * cellW * 0.65);
      drawCandle(leftWallX, hearthFloorPx - px * 12, 6, 0.5);
      drawCandle(rightWallX, hearthFloorPx - px * 15, 5, 2.7);
    }

    // 6. Glowing Carved Autumn Jack-o'-Lantern perched beside the lower left hearth pillar
    if (decor.pumpkin) {
      const jx = Math.max(px, sideWidth * cellW * 0.22);
      const jy = hearthFloorPx - px * 7;
      const glowFlick = 0.75 + 0.25 * Math.sin(time * 11.5);

      // Green stem
      put(jx + px * 2, jy - px, '#2f6e27', 2, 1);
      // Ribbed pixel pumpkin body
      put(jx, jy, '#c94f12', 6, 6);
      put(jx + px, jy, '#eb6b1a', 4, 6);
      put(jx + px * 2, jy, '#ff8424', 2, 6);
      put(jx, jy + px * 5, '#8a2f0b', 6, 1);
      // Glowing carved eyes & toothy grin
      const eyeCol = glowFlick > 0.85 ? '#fff394' : '#ffbf29';
      put(jx + px, jy + px * 1.5, eyeCol);
      put(jx + px * 4, jy + px * 1.5, eyeCol);
      put(jx + px, jy + px * 3.8, eyeCol, 4, 1);
      put(jx + px * 2, jy + px * 3.8, '#8a2f0b'); // carved tooth
    }

    // 7. Alchemist Glowing Potion Vials along the right brick pillar
    if (decor.potions) {
      const rx = displayW - Math.max(px * 6, sideWidth * cellW * 0.78);
      const shelfY = hearthFloorPx - px * 5;
      // Dark wooden shelf
      put(rx - px, shelfY, '#42261b', 7, 1);
      put(rx, shelfY + px, '#21110b', 5, 1);

      const pulse = Math.sin(time * 4.2) > 0;
      // Red Health Vial
      put(rx, shelfY - px * 3, '#c7b8a8', 1, 1); // cork
      put(rx - px * 0.5, shelfY - px * 2, '#d92338', 2, 2);
      put(rx, shelfY - px * 2, pulse ? '#ff8090' : '#ff475e', 1, 1);

      // Cyan Mana Vial
      put(rx + px * 3, shelfY - px * 4, '#c7b8a8', 1, 1);
      put(rx + px * 2.5, shelfY - px * 3, '#2694f5', 2, 3);
      put(rx + px * 3, shelfY - px * 2, pulse ? '#a8ecff' : '#57c7ff', 1, 1);
    }

    ctx.restore();
  }
}
