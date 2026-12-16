import type { IsoProjection } from '../isometric.ts';
import { INK, pxPoly } from '../pixelArt.ts';

export function drawWallDoor(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
): void {
  pxPoly(
    ctx,
    [iso.pt(col, 0, 0), iso.pt(col + 2, 0, 0), iso.pt(col + 2, 0, 40), iso.pt(col, 0, 40)],
    '#6e4a2e',
    INK,
  );
  pxPoly(
    ctx,
    [iso.pt(col + 0.25, 0, 4), iso.pt(col + 1.75, 0, 4), iso.pt(col + 1.75, 0, 36), iso.pt(col + 0.25, 0, 36)],
    '#593a23',
    INK,
  );
  const knob = iso.pt(col + 0.5, 0, 18);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(knob.x, knob.y, 2, 2);
}
