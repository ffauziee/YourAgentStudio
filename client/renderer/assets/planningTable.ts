import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { WHITE_TABLE_SUPPORT, WHITE_TABLE_SURFACE } from './palette.ts';

export function drawIsoPlanningTable(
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
    'rgba(8,8,14,0.4)',
  );
  for (const [lc, lr] of [
    [c + 0.18, r + 0.18],
    [c + w - 0.24, r + 0.18],
    [c + 0.18, r + h - 0.24],
    [c + w - 0.24, r + h - 0.24],
  ] as const) {
    const a = iso.pt(lc, lr, 0);
    const b = iso.pt(lc, lr, 8.5);
    pxLine(ctx, a.x, a.y, b.x, b.y, WHITE_TABLE_SUPPORT[0]);
    pxLine(ctx, a.x + 1, a.y, b.x + 1, b.y, INK);
  }
  pxIsoPrism(ctx, iso, c, r, 8.5, w, h, 2.0, WHITE_TABLE_SURFACE);
  // Architecture blueprint sheet on table
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.6, r + 0.35, 10.5),
      iso.pt(c + w - 0.8, r + 0.35, 10.5),
      iso.pt(c + w - 0.8, r + h - 0.35, 10.5),
      iso.pt(c + 0.6, r + h - 0.35, 10.5),
    ],
    '#0284c7',
    '#e0f2fe',
  );
}
