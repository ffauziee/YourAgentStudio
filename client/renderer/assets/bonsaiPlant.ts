import type { IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const BONSAI_SPRITE = [
  '......OOOOO......',
  '....OOlLLLlOO....',
  '...OlLGGGGLlO....',
  '....OOGddGOO.....',
  '.......OBO..OOO..',
  '..OOOO.OBO.OlLlO.',
  '.OlLLlOOBO.OGGdO.',
  '.OGGGdOBbOOOGOO..',
  '..OOOdOBbBOOO....',
  '......OBbO.......',
  '.....OBbBO.......',
  '....OOBBBOO......',
];

const BONSAI_PAL: Record<string, string> = {
  O: INK,
  l: '#9ae6a0',
  L: '#58b967',
  G: '#2f8245',
  d: '#1b4f2b',
  B: '#855834',
  b: '#5c3a21',
};

export function drawBonsaiPlant(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
): void {
  const cx = c + 0.5;
  const cy = r + 0.5;
  const s = 0.64;
  const sc = cx - s * 0.5;
  const sr = cy - s * 0.5;
  const p0 = iso.pt(cx, cy, 0);
  pxOval(ctx, p0.x, p0.y + 1, 7, 3, 'rgba(8,8,14,0.42)');

  // Glazed cyan-blue bonsai ceramic pot
  pxIsoPrism(ctx, iso, sc + 0.05, sr + 0.05, 0, s - 0.1, s - 0.1, 4.4, [
    '#4a3220',
    '#349eb5',
    '#1f6d82',
  ]);
  pxIsoPrism(ctx, iso, sc, sr, 3.8, s, s, 1.8, ['#3f2a1a', '#5ec5d8', '#2a859c']);

  const soil = iso.pt(cx, cy, 5.6);
  const sPx = RENDER_SCALE;
  const sway = tick > 0 ? Math.sin(tick / 1150 + c * 0.9 + r * 0.4) * 1.05 * sPx : 0;
  blitPixelGrid(ctx, BONSAI_SPRITE, BONSAI_PAL, soil.x, soil.y + 2 * sPx, sPx, false, sway);
  // Occasional slow drifting leaf petal from the bonsai canopy
  if (tick > 0) {
    const petalCycle = ((tick / 1000 + c * 0.5) % 4.6);
    if (petalCycle < 1.8) {
      const t = petalCycle / 1.8;
      const px = Math.round(soil.x + (2 + Math.sin(t * 5) * 2.5 + t * 2) * sPx);
      const py = Math.round(soil.y + (-8 + t * 8) * sPx);
      ctx.fillStyle = '#9ae6a0';
      ctx.fillRect(px, py, sPx, sPx);
    }
  }
}
