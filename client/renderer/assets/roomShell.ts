import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxPoly } from '../pixelArt.ts';
import type { IsoPaletteStyle } from './palette.ts';

export function drawRoomShell(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pal: IsoPaletteStyle,
  cols: number,
  rows: number,
  wallHeight: number,
  slabHeight: number,
): void {
  // 1. Cutaway Floor Slab
  const f00 = iso.pt(0, 0);
  const f10 = iso.pt(cols, 0);
  const f11 = iso.pt(cols, rows);
  const f01 = iso.pt(0, rows);
  const b10 = iso.pt(cols, 0, -slabHeight);
  const b11 = iso.pt(cols, rows, -slabHeight);
  const b01 = iso.pt(0, rows, -slabHeight);
  pxPoly(ctx, [f01, f11, b11, b01], pal.slabL, INK);
  pxPoly(ctx, [f10, f11, b11, b10], pal.slabR, INK);

  // 2. Steel Slate-Blue Back-Left & Back-Right Walls
  const wL0 = iso.pt(0, 0, wallHeight);
  const wL1 = iso.pt(0, rows, wallHeight);
  const wR1 = iso.pt(cols, 0, wallHeight);
  pxPoly(ctx, [f00, f01, wL1, wL0], pal.wallL, INK);
  pxPoly(ctx, [f00, f10, wR1, wL0], pal.wallR, INK);
  pxPoly(
    ctx,
    [wL0, wL1, iso.pt(-0.35, rows, wallHeight), iso.pt(-0.35, 0, wallHeight)],
    pal.wallTop,
    INK,
  );
  pxPoly(
    ctx,
    [wL0, wR1, iso.pt(cols, -0.35, wallHeight), iso.pt(-0.35, -0.35, wallHeight)],
    pal.wallTop,
    INK,
  );
  // Baseboards
  pxPoly(
    ctx,
    [iso.pt(0, 0, 0), iso.pt(0, rows, 0), iso.pt(0, rows, 7), iso.pt(0, 0, 7)],
    pal.wallBaseL,
    INK,
  );
  pxPoly(
    ctx,
    [iso.pt(0, 0, 0), iso.pt(cols, 0, 0), iso.pt(cols, 0, 7), iso.pt(0, 0, 7)],
    pal.wallBaseR,
    INK,
  );
}

export function drawParquetFloor(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pal: IsoPaletteStyle,
  cols: number,
  rows: number,
): void {
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      pxPoly(
        ctx,
        [iso.pt(c, r), iso.pt(c + 1, r), iso.pt(c + 1, r + 1), iso.pt(c, r + 1)],
        (c + r) % 2 === 0 ? pal.floorA : pal.floorB,
        pal.floorLine,
      );
      if ((c * 7 + r * 13) % 5 === 0) {
        const g = iso.pt(c + 0.5, r + 0.5);
        ctx.fillStyle = pal.floorGrain;
        ctx.fillRect(g.x - 1, g.y, 2, 1);
      }
    }
  }
}

export function drawFrontCutawayRim(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pal: IsoPaletteStyle,
  cols: number,
  rows: number,
): void {
  pxIsoPrism(ctx, iso, 0, rows - 0.22, 0, cols, 0.22, 4, [
    pal.wallTop,
    pal.wallL,
    pal.wallR,
  ]);
  pxIsoPrism(ctx, iso, cols - 0.22, 0, 0, 0.22, rows, 4, [
    pal.wallTop,
    pal.wallL,
    pal.wallR,
  ]);
}
