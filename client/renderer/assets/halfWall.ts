import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import type { IsoPaletteStyle } from './palette.ts';

export function drawHalfWall(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pal: IsoPaletteStyle,
  c: number,
  r: number,
  dc: number,
  dr: number,
  height = 9,
  withGlass = true,
): void {
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, height, [pal.wallTop, pal.wallL, pal.wallR]);
  if (withGlass) {
    const gdc = dc <= dr ? Math.min(dc, 0.25) : dc;
    const gdr = dc <= dr ? dr : Math.min(dr, 0.25);
    const gc = c + (dc - gdc) / 2;
    const gr = r + (dr - gdr) / 2;
    const g00 = iso.pt(gc, gr, height + 6);
    const g10 = iso.pt(gc + gdc, gr, height + 6);
    const g11 = iso.pt(gc + gdc, gr + gdr, height + 6);
    const g01 = iso.pt(gc, gr + gdr, height + 6);
    const t10 = iso.pt(gc + gdc, gr, height);
    const t11 = iso.pt(gc + gdc, gr + gdr, height);
    const t01 = iso.pt(gc, gr + gdr, height);
    pxPoly(ctx, [t01, t11, g11, g01], 'rgba(186,230,253,0.26)', 'rgba(186,230,253,0.45)', true);
    pxPoly(ctx, [t10, t11, g11, g10], 'rgba(147,197,253,0.20)', 'rgba(186,230,253,0.45)', true);
    pxLine(ctx, g00.x, g00.y, g01.x, g01.y, pal.wallTop);
    pxLine(ctx, g00.x, g00.y, g10.x, g10.y, pal.wallTop);
  }
}
