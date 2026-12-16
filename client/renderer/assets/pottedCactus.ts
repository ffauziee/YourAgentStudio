import type { IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const CACTUS_SPRITE = [
  '....OOO....',
  '...OlGLo...',
  '..OlGGLGO..',
  '..OGlGdlO..',
  '.OOGGdlGOO.',
  '.OlGGdGGLo.',
  '..OGlGdlO..',
  '..OlGdlGO..',
  '..OGGdlGO..',
  '..OlGdlGO..',
  '...OGdGO...',
];

const CACTUS_PAL: Record<string, string> = {
  O: INK,
  o: INK,
  l: '#a3e635',
  L: '#65c449',
  G: '#2ea043',
  d: '#1b632d',
};

export function drawPottedCactus(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
): void {
  const cx = c + 0.5;
  const cy = r + 0.5;
  const s = 0.58;
  const sc = cx - s * 0.5;
  const sr = cy - s * 0.5;
  const p0 = iso.pt(cx, cy, 0);
  pxOval(ctx, p0.x, p0.y + 1, 6, 3, 'rgba(8,8,14,0.42)');

  // Bright golden-yellow ceramic pot
  pxIsoPrism(ctx, iso, sc + 0.05, sr + 0.05, 0, s - 0.1, s - 0.1, 4.8, [
    '#5e3a1f',
    '#eab308',
    '#b45309',
  ]);
  pxIsoPrism(ctx, iso, sc, sr, 4.2, s, s, 1.8, ['#4a2e18', '#fde047', '#ca8a04']);

  const soil = iso.pt(cx, cy, 6.0);
  const sPx = RENDER_SCALE;
  const sway = tick > 0 ? Math.sin(tick / 1300 + c * 1.1) * 0.65 * sPx : 0;
  blitPixelGrid(ctx, CACTUS_SPRITE, CACTUS_PAL, soil.x, soil.y + 2 * sPx, sPx, false, sway);
  // Cute tiny desert blossom perched on the cactus crown gently bobbing & twinkling
  const bloomBob = tick > 0 && Math.sin(tick / 650 + r) > 0.25 ? -sPx : 0;
  const bx = Math.round(soil.x + sway);
  const by = soil.y - 10 * sPx + bloomBob;
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(bx - sPx, by, 3 * sPx, 2 * sPx);
  ctx.fillStyle = Math.floor(tick / 600) % 2 === 0 ? '#fef08a' : '#fda4af';
  ctx.fillRect(bx, by, sPx, sPx);
}
