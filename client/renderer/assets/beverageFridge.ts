import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

const FRIDGE_BODY: [string, string, string] = ['#c6d1dc', '#93a2b2', '#5f6f7f'];

export function drawBeverageFridge(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  width = 1.48,
  depth = 0.84,
  tick = 0,
): void {
  const dc = Math.max(1.2, width);
  const dr = Math.max(0.7, depth);
  const height = 22;
  const front = r + dr;
  const shimmerPhase = ((tick / 1000 + c * 0.4) % 4.5);

  // Ground shadow
  pxPoly(
    ctx,
    [
      iso.pt(c - 0.05, r - 0.04),
      iso.pt(c + dc + 0.08, r - 0.04),
      iso.pt(c + dc + 0.08, front + 0.1),
      iso.pt(c - 0.05, front + 0.1),
    ],
    'rgba(8,8,14,0.44)',
  );

  // Main appliance casing
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, height, FRIDGE_BODY);
  const rimA = iso.pt(c + 0.08, r + 0.08, height);
  const rimB = iso.pt(c + dc - 0.08, r + 0.08, height);
  pxLine(ctx, rimA.x, rimA.y, rimB.x, rimB.y, '#e6eef5');
  if (iso.frontFaceHidden) return;

  // Glowing cool-blue glass display window
  const winL = c + 0.12;
  const winR = c + dc * 0.77;
  pxPoly(
    ctx,
    [
      iso.pt(winL, front, 5.2),
      iso.pt(winR, front, 5.2),
      iso.pt(winR, front, 19.2),
      iso.pt(winL, front, 19.2),
    ],
    '#0ea5e9',
    INK,
  );
  // Inner deeper glass recess with subtle cool interior light pulse
  const coolBright = Math.sin(tick / 1100 + c) > 0.35;
  pxPoly(
    ctx,
    [
      iso.pt(winL + 0.06, front, 5.8),
      iso.pt(winR - 0.06, front, 5.8),
      iso.pt(winR - 0.06, front, 18.6),
      iso.pt(winL + 0.06, front, 18.6),
    ],
    coolBright ? '#2563eb' : '#1d4ed8',
    null,
  );

  // Two interior shelves stocked with chilled blue/cyan bottles
  const glintBottle = Math.floor(tick / 750) % 6;
  for (const [shelfIdx, shelfZ] of [7.2, 13.0].entries()) {
    const sA = iso.pt(winL + 0.06, front, shelfZ);
    const sB = iso.pt(winR - 0.06, front, shelfZ);
    pxLine(ctx, sA.x, sA.y, sB.x, sB.y, '#bae6fd');

    const slotW = (winR - winL - 0.24) / 3;
    for (let i = 0; i < 3; i += 1) {
      const bx0 = winL + 0.12 + i * slotW;
      const bx1 = bx0 + slotW * 0.72;
      const isGlint = shelfIdx * 3 + i === glintBottle && shimmerPhase < 2.2;
      pxPoly(
        ctx,
        [
          iso.pt(bx0, front, shelfZ + 0.6),
          iso.pt(bx1, front, shelfZ + 0.6),
          iso.pt(bx1, front, shelfZ + 4.2),
          iso.pt(bx0, front, shelfZ + 4.2),
        ],
        isGlint ? '#7dd3fc' : '#38bdf8',
        '#0c4a6e',
      );
      const cap = iso.pt((bx0 + bx1) * 0.5, front, shelfZ + 4.5);
      ctx.fillStyle = isGlint ? '#ffffff' : '#e0f2fe';
      ctx.fillRect(cap.x, cap.y, 1, 1);
    }
  }

  // Sweeping diagonal glass reflection glint
  const sweep = shimmerPhase < 1.6 ? (shimmerPhase / 1.6) * (winR - winL - 0.42) : 0;
  const gA = iso.pt(winL + 0.12 + sweep, front, 8.2);
  const gB = iso.pt(winL + 0.36 + sweep, front, 17.8);
  pxLine(
    ctx,
    gA.x,
    gA.y,
    gB.x,
    gB.y,
    shimmerPhase < 1.6 ? 'rgba(224,242,254,0.78)' : 'rgba(224,242,254,0.45)',
  );

  // Right-side keypad & pulsing cooling indicator LED
  const padC = c + dc * 0.86;
  const activeKey = Math.floor(tick / 650) % 4;
  for (let row = 0; row < 4; row += 1) {
    const bp = iso.pt(padC, front, 16.5 - row * 2.2);
    ctx.fillStyle =
      row === 0
        ? (Math.floor(tick / 550) % 2 === 0 ? '#38bdf8' : '#7dd3fc')
        : row === activeKey
          ? '#a5f3fc'
          : '#e2e8f0';
    ctx.fillRect(bp.x, bp.y, 2, 1);
  }

  // Lower dark dispensing bin
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.14, front, 1.3),
      iso.pt(c + dc * 0.76, front, 1.3),
      iso.pt(c + dc * 0.76, front, 3.8),
      iso.pt(c + 0.14, front, 3.8),
    ],
    '#273240',
    INK,
  );
}
