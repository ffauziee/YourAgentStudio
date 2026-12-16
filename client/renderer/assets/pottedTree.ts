import type { IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const TREE_CANOPY = [
  '.....OOOOOO......',
  '...OOlLLLLlOO....',
  '..OlLLGGGGLLlO...',
  '.OlLGGLLLLGGLlO..',
  '.OLGGdGGGGdGGLO..',
  'OlLGdGLLLLGdGLlO.',
  'OLGGdGGLLGGdGGLO.',
  '.OGGddGGGGddGGO..',
  '..OOGGddddGGOO...',
  '....OOOGGOOO.....',
  '......OBBO.......',
  '......OBbO.......',
  '......OBBO.......',
  '.....OOBBOO......',
];

const TREE_PAL: Record<string, string> = {
  O: INK,
  l: '#86efac',
  L: '#4ade80',
  G: '#22a047',
  d: '#15602d',
  B: '#7c4a26',
  b: '#593319',
};

export function drawPottedTree(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
): void {
  const cx = c + 0.5;
  const cy = r + 0.5;
  const s = 0.62;
  const sc = cx - s * 0.5;
  const sr = cy - s * 0.5;
  const p0 = iso.pt(cx, cy, 0);
  pxOval(ctx, p0.x, p0.y + 1, 7, 3, 'rgba(8,8,14,0.42)');

  // Terracotta clay pot
  pxIsoPrism(ctx, iso, sc + 0.06, sr + 0.06, 0, s - 0.12, s - 0.12, 5.6, [
    '#5c361e',
    '#d16b3b',
    '#9c4521',
  ]);
  pxIsoPrism(ctx, iso, sc, sr, 4.8, s, s, 2.0, ['#4a2b17', '#e3834f', '#b5542b']);

  const soil = iso.pt(cx, cy, 6.8);
  const sPx = RENDER_SCALE;
  const sway = tick > 0 ? Math.sin(tick / 1050 + c * 0.7 + r * 0.5) * 1.15 * sPx : 0;
  blitPixelGrid(ctx, TREE_CANOPY, TREE_PAL, soil.x, soil.y + 2 * sPx, sPx, false, sway);
  // Subtle dappled sunlight sparkle on upper leaves
  if (tick > 0 && Math.sin(tick / 700 + c * 1.3) > 0.72) {
    ctx.fillStyle = '#dcfce7';
    ctx.fillRect(soil.x - 2 * sPx + Math.round(sway), soil.y - 9 * sPx, sPx, sPx);
  }
}
