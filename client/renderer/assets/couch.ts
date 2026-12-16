import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoCouch(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  h: number,
  couchCols: [string, string, string],
): void {
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + w, r), iso.pt(c + w, r + h), iso.pt(c, r + h)],
    'rgba(8,8,14,0.42)',
  );
  pxIsoPrism(ctx, iso, c, r, 1, w, h, 4.5, couchCols);
  // Tufted cushion divider lines
  const m1 = iso.pt(c + w * 0.5, r, 5.5);
  const m2 = iso.pt(c + w * 0.5, r + h, 5.5);
  pxLine(ctx, m1.x, m1.y, m2.x, m2.y, '#283242');

  const drawBack = () => {
    pxIsoPrism(ctx, iso, c, r + h - 0.45, 5.5, w, 0.45, 6.5, [
      '#63748f',
      couchCols[1],
      couchCols[2],
    ]);
  };
  const drawPillows = () => {
    const s = RENDER_SCALE;
    const p1 = iso.pt(c + 0.85, r + h - 0.65, 6.5);
    pxOval(ctx, p1.x, p1.y - 2 * s, 3, 2, '#14b8a6', INK);
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(p1.x - s, p1.y - 3 * s, 2 * s, s);
    const p2 = iso.pt(c + w - 0.85, r + h - 0.65, 6.5);
    pxOval(ctx, p2.x, p2.y - 2 * s, 3, 2, '#818cf8', INK);
    ctx.fillStyle = '#c7d2fe';
    ctx.fillRect(p2.x - s, p2.y - 3 * s, 2 * s, s);
  };

  if (iso.frontFaceHidden) {
    drawBack();
    drawPillows();
  } else {
    drawPillows();
    drawBack();
  }
}
