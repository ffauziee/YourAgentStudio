import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

const METAL_BODY: [string, string, string] = ['#c4cfd9', '#92a1b0', '#606f7f'];

export function drawBinderCabinet(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  width = 1.5,
  depth = 0.78,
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

  // Main metallic cabinet shell
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, height, METAL_BODY);
  const topA = iso.pt(c + 0.08, r + 0.08, height);
  const topB = iso.pt(c + dc - 0.08, r + 0.08, height);
  pxLine(ctx, topA.x, topA.y, topB.x, topB.y, '#e2eaf2');
  if (iso.frontFaceHidden) return;

  // Lower double-door compartment
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.1, front, 1.4),
      iso.pt(c + dc - 0.1, front, 1.4),
      iso.pt(c + dc - 0.1, front, 9.2),
      iso.pt(c + 0.1, front, 9.2),
    ],
    '#7d8c9c',
    INK,
  );
  const midC = c + dc * 0.5;
  const seamBot = iso.pt(midC, front, 1.4);
  const seamTop = iso.pt(midC, front, 9.2);
  pxLine(ctx, seamBot.x, seamBot.y, seamTop.x, seamTop.y, INK);

  // Two dark handles near door center
  const hLeft = iso.pt(midC - 0.12, front, 6.2);
  const hRight = iso.pt(midC + 0.12, front, 6.2);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(hLeft.x, hLeft.y, 1, 2);
  ctx.fillRect(hRight.x, hRight.y, 1, 2);

  // Upper recessed open shelf
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.12, front, 11.2),
      iso.pt(c + dc - 0.12, front, 11.2),
      iso.pt(c + dc - 0.12, front, 18.8),
      iso.pt(c + 0.12, front, 18.8),
    ],
    '#2c3645',
    INK,
  );

  // Left document tray / white box
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.2, front, 11.7),
      iso.pt(c + dc * 0.52, front, 11.7),
      iso.pt(c + dc * 0.52, front, 16.4),
      iso.pt(c + 0.2, front, 16.4),
    ],
    '#dce5ef',
    '#475569',
  );

  // Three colorful vertical binders (green, yellow, red)
  const binders = [
    { offset: 0.57, col: '#22c55e' },
    { offset: 0.7, col: '#facc15' },
    { offset: 0.82, col: '#ef4444' },
  ];
  for (const b of binders) {
    const bc0 = c + dc * b.offset;
    const bc1 = bc0 + dc * 0.1;
    pxPoly(
      ctx,
      [
        iso.pt(bc0, front, 11.7),
        iso.pt(bc1, front, 11.7),
        iso.pt(bc1, front, 17.8),
        iso.pt(bc0, front, 17.8),
      ],
      b.col,
      INK,
    );
  }
}
