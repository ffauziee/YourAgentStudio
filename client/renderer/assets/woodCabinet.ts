import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

const WOOD_CABINET: [string, string, string] = ['#dfa567', '#bd8046', '#8a562a'];
const WOOD_TOP_TRIM: [string, string, string] = ['#efc089', '#ca8d52', '#966132'];

export function drawWoodCabinet(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  width = 1.5,
  depth = 0.8,
): void {
  const dc = Math.max(1.2, width);
  const dr = Math.max(0.65, depth);
  const height = 21;
  const front = r + dr;

  // Ground shadow
  pxPoly(
    ctx,
    [
      iso.pt(c - 0.05, r - 0.04),
      iso.pt(c + dc + 0.08, r - 0.04),
      iso.pt(c + dc + 0.08, front + 0.1),
      iso.pt(c - 0.05, front + 0.1),
    ],
    'rgba(8,8,14,0.42)',
  );

  // Main wooden wardrobe/cabinet body
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, height - 2.2, WOOD_CABINET);
  // Crown / top overhang lid
  pxIsoPrism(ctx, iso, c - 0.03, r - 0.03, height - 2.2, dc + 0.06, dr + 0.06, 2.2, WOOD_TOP_TRIM);

  const topA = iso.pt(c + 0.06, r + 0.06, height);
  const topB = iso.pt(c + dc - 0.06, r + 0.06, height);
  pxLine(ctx, topA.x, topA.y, topB.x, topB.y, '#fae0b8');
  if (iso.frontFaceHidden) return;

  // Recessed double doors on front face
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.1, front, 1.4),
      iso.pt(c + dc - 0.1, front, 1.4),
      iso.pt(c + dc - 0.1, front, height - 3.2),
      iso.pt(c + 0.1, front, height - 3.2),
    ],
    '#c88a4e',
    '#6e421f',
  );

  // Center vertical door split
  const midC = c + dc * 0.5;
  const sBot = iso.pt(midC, front, 1.4);
  const sTop = iso.pt(midC, front, height - 3.2);
  pxLine(ctx, sBot.x, sBot.y, sTop.x, sTop.y, INK);

  // Subtle vertical wood grain highlight on left door
  const gA = iso.pt(c + 0.24, front, 3.0);
  const gB = iso.pt(c + 0.24, front, height - 4.4);
  pxLine(ctx, gA.x, gA.y, gB.x, gB.y, '#dba063');

  // Dual vertical dark-wood handles
  const hL = iso.pt(midC - 0.12, front, 10.2);
  const hR = iso.pt(midC + 0.12, front, 10.2);
  ctx.fillStyle = '#472812';
  ctx.fillRect(hL.x, hL.y, 1, 3);
  ctx.fillRect(hR.x, hR.y, 1, 3);
}
