import type { IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const PLANT_LEAVES = [
  '......OOOO........',
  '....OOlLLlOO......',
  '...OlLLGGLLlO.OO..',
  '.OOOLGGddGGLLOlLO.',
  'OlLLGddLLddGGlLGO.',
  'OLGGdGLLLLGdGLGGO.',
  '.OOGdGLllLGdGGddO.',
  '..OOGdGLLGdGGddO..',
  '.OOOGGGddGGGGOO...',
  'OlLLGGddddGGLLlO..',
  '.OOGGddddddGGOO...',
  '...OOOGddGOOO.....',
  '.....OOBBOO.......',
];
const PLANT_PAL: Record<string, string> = {
  O: INK,
  l: '#a7e8a1',
  L: '#6ac470',
  G: '#3e8f4b',
  d: '#1f542c',
  B: '#593a24',
};

export function drawIsoPlant(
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
  pxIsoPrism(ctx, iso, sc + 0.06, sr + 0.06, 0, s - 0.12, s - 0.12, 6, [
    '#593a24',
    '#c9884a',
    '#8c5a2b',
  ]);
  pxIsoPrism(ctx, iso, sc, sr, 5, s, s, 2, ['#4a2e1b', '#e0a463', '#a66e35']);
  const soil = iso.pt(cx, cy, 7);
  const sway = tick > 0 ? Math.sin(tick / 920 + c * 0.8 + r * 0.6) * 1.15 * RENDER_SCALE : 0;
  blitPixelGrid(ctx, PLANT_LEAVES, PLANT_PAL, soil.x, soil.y + 2 * RENDER_SCALE, RENDER_SCALE, false, sway);
}
