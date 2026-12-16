import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';

export function drawBlueSwivelChairSeat(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
  row: number,
): void {
  const c = col + 0.5;
  const r = row + 0.48;
  const center = iso.pt(c, r, 1.5);
  pxOval(ctx, center.x, center.y + 2, 7, 3, 'rgba(8,8,14,0.4)');

  for (const [dc, dr] of [[-0.38, 0.05], [0.31, -0.23], [0.38, 0.19], [0, 0.34], [-0.06, -0.35]] as const) {
    const end = iso.pt(c + dc, r + dr, 1);
    pxLine(ctx, center.x, center.y + 1, end.x, end.y + 1, INK);
    pxLine(ctx, center.x, center.y, end.x, end.y, '#b3bbc2');
    ctx.fillStyle = '#333945';
    ctx.fillRect(end.x - 1, end.y + 1, 2, 2);
  }

  pxIsoPrism(ctx, iso, c - 0.09, r - 0.09, 1.5, 0.18, 0.18, 4.7, ['#c8d3de', '#758598', '#4c5a6a']);
  pxIsoPrism(ctx, iso, c - 0.38, r - 0.33, 6.2, 0.76, 0.68, 2.4, ['#498ae7', '#295bb1', '#1d4184']);
}

export function drawBlueSwivelChairBack(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
  row: number,
): void {
  const c = col + 0.5;
  const r = row + 0.48;
  pxIsoPrism(ctx, iso, c - 0.09, r + 0.34, 8, 0.18, 0.14, 4, ['#c8d3de', '#758598', '#4c5a6a']);
  const back = r + 0.38;
  pxPoly(ctx, [
    iso.pt(c - 0.34, back, 11.1), iso.pt(c + 0.34, back, 11.1),
    iso.pt(c + 0.37, back, 18.7), iso.pt(c + 0.27, back, 20.3),
    iso.pt(c - 0.27, back, 20.3), iso.pt(c - 0.37, back, 18.7),
  ], '#2c61bc', INK);
  const a = iso.pt(c - 0.25, back, 19.1);
  const b = iso.pt(c + 0.25, back, 19.1);
  pxLine(ctx, a.x, a.y, b.x, b.y, '#72a9f3');
}

export function drawBlueSwivelChair(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
  row: number,
): void {
  if (iso.frontFaceHidden) {
    drawBlueSwivelChairBack(ctx, iso, col, row);
    drawBlueSwivelChairSeat(ctx, iso, col, row);
  } else {
    drawBlueSwivelChairSeat(ctx, iso, col, row);
    drawBlueSwivelChairBack(ctx, iso, col, row);
  }
}
