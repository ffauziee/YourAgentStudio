import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoToyBasket(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick: number,
  playing: boolean,
): void {
  const s = RENDER_SCALE;
  pxIsoPrism(ctx, iso, c + 0.25, r + 0.2, 0, 0.9, 0.65, 4, [
    '#d9a05b',
    '#b57f3d',
    '#875b27',
  ]);
  const tp = iso.pt(c + 0.65, r + 0.5, 4);
  const bounce1 = playing && tick > 0 ? Math.abs(Math.round(Math.sin(tick / 180) * 2 * s)) : 0;
  const bounce2 = playing && tick > 0 ? Math.abs(Math.round(Math.cos(tick / 210) * 2 * s)) : 0;
  pxOval(ctx, tp.x - 2 * s, tp.y - s - bounce1, 2, 2, '#f472b6', INK);
  pxOval(ctx, tp.x + 2 * s, tp.y - s - bounce2, 2, 2, '#2dd4bf', INK);
}
