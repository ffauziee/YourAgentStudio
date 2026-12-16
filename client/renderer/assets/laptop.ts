import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawLaptop(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active = true,
  tick = 0,
): void {
  // Metallic silver/slate laptop base deck
  pxIsoPrism(ctx, iso, c, r + 0.14, zTop, 0.76, 0.5, 0.9, [
    '#cbd5e1',
    '#94a3b8',
    '#475569',
  ]);

  // Recessed pixel keyboard grid
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.08, r + 0.2, zTop + 0.9),
      iso.pt(c + 0.68, r + 0.2, zTop + 0.9),
      iso.pt(c + 0.68, r + 0.44, zTop + 0.9),
      iso.pt(c + 0.08, r + 0.44, zTop + 0.9),
    ],
    '#334155',
    null,
  );
  for (const kr of [0.26, 0.34, 0.41]) {
    const kA = iso.pt(c + 0.11, r + kr, zTop + 0.9);
    const kB = iso.pt(c + 0.65, r + kr, zTop + 0.9);
    pxLine(ctx, kA.x, kA.y, kB.x, kB.y, '#94a3b8');
  }
  // Trackpad accent
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.28, r + 0.49, zTop + 0.9),
      iso.pt(c + 0.48, r + 0.49, zTop + 0.9),
      iso.pt(c + 0.48, r + 0.6, zTop + 0.9),
      iso.pt(c + 0.28, r + 0.6, zTop + 0.9),
    ],
    '#64748b',
    null,
  );

  // Hinged upright display lid
  const lidH = 6.2;
  pxIsoPrism(ctx, iso, c + 0.02, r + 0.06, zTop + 0.9, 0.72, 0.1, lidH, [
    '#94a3b8',
    '#475569',
    '#1e293b',
  ]);
  if (iso.frontFaceHidden) return;

  // Glowing cyan-blue laptop display
  const s0 = iso.pt(c + 0.08, r + 0.16, zTop + 1.6);
  const s1 = iso.pt(c + 0.68, r + 0.16, zTop + 1.6);
  const s2 = iso.pt(c + 0.68, r + 0.16, zTop + 0.9 + lidH - 0.8);
  const s3 = iso.pt(c + 0.08, r + 0.16, zTop + 0.9 + lidH - 0.8);
  pxPoly(ctx, [s0, s1, s2, s3], active ? '#38bdf8' : '#1e293b', INK);

  if (active) {
    const glA = iso.pt(c + 0.14, r + 0.16, zTop + 5.2);
    const glB = iso.pt(c + 0.56, r + 0.16, zTop + 5.2);
    pxLine(ctx, glA.x, glA.y, glB.x, glB.y, '#bae6fd');
    const lnA = iso.pt(c + 0.14, r + 0.16, zTop + 3.4);
    const lnB = iso.pt(c + 0.48, r + 0.16, zTop + 3.4);
    pxLine(ctx, lnA.x, lnA.y, lnB.x, lnB.y, '#e0f2fe');
    if (Math.floor(tick / 450) % 2 === 0) {
      const cur = iso.pt(c + 0.52, r + 0.16, zTop + 2.4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cur.x, cur.y, 1, 1);
    }
  } else {
    // Gentle standby screensaver pixel & breathing sleep LED
    const sleepPulse = Math.sin(tick / 900 + c) > 0;
    const led = iso.pt(c + 0.64, r + 0.62, zTop + 0.7);
    ctx.fillStyle = sleepPulse ? '#38bdf8' : '#1e3a5f';
    ctx.fillRect(led.x, led.y, 1, 1);
    const saverX = 0.18 + ((tick / 1800) % 0.42);
    const saver = iso.pt(c + saverX, r + 0.16, zTop + 3.6);
    ctx.fillStyle = 'rgba(125,211,252,0.45)';
    ctx.fillRect(saver.x, saver.y, 2, 1);
  }
}
