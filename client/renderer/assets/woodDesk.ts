import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { drawDesktopPc } from './desktopPc.ts';

const WOOD_TOP: [string, string, string] = ['#d89f64', '#b47741', '#875329'];
const WOOD_APRON: [string, string, string] = ['#b87d47', '#9c6434', '#724621'];
const WOOD_LEG: [string, string, string] = ['#966032', '#784822', '#522e14'];

export function drawWoodDesk(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  width = 2.0,
  depth = 1.05,
): void {
  const dc = Math.max(1.4, width);
  const dr = Math.max(0.8, depth);
  const deskZ = 9.0;
  const topThick = 2.2;

  // Soft ground shadow
  const s00 = iso.pt(c, r, 0);
  const s10 = iso.pt(c + dc, r, 0);
  const s11 = iso.pt(c + dc, r + dr, 0);
  const s01 = iso.pt(c, r + dr, 0);
  pxPoly(
    ctx,
    [
      { x: s00.x, y: s00.y + 1 },
      { x: s10.x + 1, y: s10.y + 1 },
      { x: s11.x, y: s11.y + 2 },
      { x: s01.x - 1, y: s01.y + 1 },
    ],
    'rgba(8,8,14,0.42)',
  );

  // Four warm-oak corner legs
  const legW = 0.2;
  const legs: ReadonlyArray<readonly [number, number]> = [
    [c + 0.08, r + 0.08],
    [c + dc - 0.08 - legW, r + 0.08],
    [c + 0.08, r + dr - 0.08 - legW],
    [c + dc - 0.08 - legW, r + dr - 0.08 - legW],
  ];
  for (const [lc, lr] of legs) {
    pxIsoPrism(ctx, iso, lc, lr, 0, legW, legW, deskZ, WOOD_LEG);
  }

  // Front & side apron/modesty panels under the worktop
  pxIsoPrism(ctx, iso, c + 0.14, r + 0.12, 3.0, dc - 0.28, dr - 0.24, deskZ - 3.0, WOOD_APRON);
  const apA = iso.pt(c + 0.22, r + dr - 0.12, 6.2);
  const apB = iso.pt(c + dc - 0.22, r + dr - 0.12, 6.2);
  pxLine(ctx, apA.x, apA.y, apB.x, apB.y, '#c78c54');

  // Beveled warm wooden tabletop
  pxIsoPrism(ctx, iso, c, r, deskZ, dc, dr, topThick, WOOD_TOP);

  // Signature diagonal pixel sheen on the wood top
  const topZ = deskZ + topThick;
  pxPoly(
    ctx,
    [
      iso.pt(c + dc * 0.2, r + 0.08, topZ),
      iso.pt(c + dc * 0.44, r + 0.08, topZ),
      iso.pt(c + dc * 0.8, r + dr - 0.08, topZ),
      iso.pt(c + dc * 0.56, r + dr - 0.08, topZ),
    ],
    '#e8b982',
    null,
  );
  // Crisp sunlit rim highlight
  const h00 = iso.pt(c + 0.06, r + 0.06, topZ);
  const h10 = iso.pt(c + dc - 0.06, r + 0.06, topZ);
  const h01 = iso.pt(c + 0.06, r + dr - 0.06, topZ);
  pxLine(ctx, h00.x, h00.y, h10.x, h10.y, '#f5d2a4');
  pxLine(ctx, h00.x, h00.y, h01.x, h01.y, '#e8b982');
}

export function drawWoodWorkstationDesk(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  active = true,
  tick = 0,
): void {
  drawWoodDesk(ctx, iso, c, r, 2.05, 1.05);
  drawDesktopPc(ctx, iso, c + 0.34, r + 0.08, 11.2, active, tick);
}
