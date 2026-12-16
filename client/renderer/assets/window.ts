import type { IsoProjection } from '../isometric.ts';
import { INK, pxLine, pxPoly } from '../pixelArt.ts';
import type { AtmosphereTime } from '../renderTypes.ts';

export function drawWallWindow(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  wr: number,
  ww: number,
  timeMode: AtmosphereTime,
): void {
  const winBg =
    timeMode === 'morning'
      ? '#f8fafc'
      : timeMode === 'sunset'
        ? '#fed7aa'
        : '#1e293b';
  pxPoly(
    ctx,
    [iso.pt(0, wr, 15), iso.pt(0, wr + ww, 15), iso.pt(0, wr + ww, 49), iso.pt(0, wr, 49)],
    '#8c5e3a',
    INK,
  );
  pxPoly(
    ctx,
    [
      iso.pt(0, wr + 0.25, 17),
      iso.pt(0, wr + ww - 0.25, 17),
      iso.pt(0, wr + ww - 0.25, 47),
      iso.pt(0, wr + 0.25, 47),
    ],
    winBg,
    INK,
  );
  for (let g = 1; g < 4; g += 1) {
    const pA = iso.pt(0, wr + 0.25 + (ww - 0.5) * (g / 4), 17);
    const pB = iso.pt(0, wr + 0.25 + (ww - 0.5) * (g / 4), 47);
    pxLine(ctx, pA.x, pA.y, pB.x, pB.y, INK);
  }
  for (let h = 1; h < 3; h += 1) {
    const pA = iso.pt(0, wr + 0.25, 17 + 30 * (h / 3));
    const pB = iso.pt(0, wr + ww - 0.25, 17 + 30 * (h / 3));
    pxLine(ctx, pA.x, pA.y, pB.x, pB.y, INK);
  }
}
