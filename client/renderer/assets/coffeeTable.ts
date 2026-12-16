import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxPoly } from '../pixelArt.ts';
import { WHITE_TABLE_SURFACE } from './palette.ts';

export function drawIsoCoffeeTable(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  h: number,
): void {
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + w, r), iso.pt(c + w, r + h), iso.pt(c, r + h)],
    'rgba(8,8,14,0.38)',
  );
  pxIsoPrism(ctx, iso, c, r, 2.5, w, h, 2.5, WHITE_TABLE_SURFACE);
  const mp = iso.pt(c + 0.7, r + h * 0.5, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(mp.x, mp.y - 2, 2, 2);
  const mg = iso.pt(c + w - 0.9, r + h * 0.5, 5);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(mg.x - 2, mg.y - 1, 4, 2);
}
