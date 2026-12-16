import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';

export function drawIsoChairSeat(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  _accentHex: number | string,
): void {
  const cx = c + 0.45;
  const cy = r + 0.45;
  const center = iso.pt(cx, cy, 0);
  pxOval(ctx, center.x, center.y + 1, 7, 3, 'rgba(8,8,14,0.42)');
  // 5-star caster legs
  const legs: Array<[number, number]> = [
    [cx - 0.34, cy - 0.12],
    [cx + 0.34, cy - 0.12],
    [cx - 0.3, cy + 0.3],
    [cx + 0.32, cy + 0.26],
    [cx, cy - 0.34],
  ];
  for (const [lx, ly] of legs) {
    const tip = iso.pt(lx, ly, 0);
    pxLine(ctx, center.x, center.y - 1, tip.x, tip.y, '#334155');
    ctx.fillStyle = INK;
    ctx.fillRect(tip.x - 1, tip.y - 1, 2, 2);
  }
  // Chrome piston
  pxIsoPrism(ctx, iso, cx - 0.08, cy - 0.08, 0, 0.16, 0.16, 4.5, [
    '#cbd5e1',
    '#94a3b8',
    '#475569',
  ]);
  // 2.5D Padded Swivel Seat Cushion + Armrests
  pxIsoPrism(ctx, iso, c + 0.08, r + 0.12, 4.5, 0.74, 0.66, 2.3, [
    '#498ae7',
    '#295bb1',
    '#1d4184',
  ]);
  const hA = iso.pt(c + 0.18, r + 0.22, 6.8);
  const hB = iso.pt(c + 0.72, r + 0.22, 6.8);
  pxLine(ctx, hA.x, hA.y, hB.x, hB.y, '#80aff3');
  pxIsoPrism(ctx, iso, c + 0.06, r + 0.24, 6.8, 0.12, 0.42, 2.6, [
    '#4675b6',
    '#315a91',
    '#244470',
  ]);
  pxIsoPrism(ctx, iso, c + 0.7, r + 0.24, 6.8, 0.12, 0.42, 2.6, [
    '#4675b6',
    '#315a91',
    '#244470',
  ]);
}

export function drawIsoChairBack(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  _accentHex: number | string,
): void {
  pxIsoPrism(ctx, iso, c + 0.1, r + 0.64, 6.8, 0.7, 0.15, 8.4, [
    '#6398e5',
    '#346abb',
    '#214a91',
  ]);
  if (iso.frontFaceHidden) return;
  const m0 = iso.pt(c + 0.2, r + 0.79, 8.0);
  const m1 = iso.pt(c + 0.7, r + 0.79, 8.0);
  const m2 = iso.pt(c + 0.7, r + 0.79, 13.8);
  const m3 = iso.pt(c + 0.2, r + 0.79, 13.8);
  pxPoly(ctx, [m0, m1, m2, m3], '#2c61bc', '#1c3d7b');
  const rA = iso.pt(c + 0.14, r + 0.68, 15.2);
  const rB = iso.pt(c + 0.76, r + 0.68, 15.2);
  pxLine(ctx, rA.x, rA.y, rB.x, rB.y, '#72a9f3');
}
