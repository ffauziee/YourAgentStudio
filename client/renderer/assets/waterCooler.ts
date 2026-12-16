import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const BODY_COLS: [string, string, string] = ['#f1f5f9', '#cbd5e1', '#94a3b8'];
const JUG_COLS: [string, string, string] = ['#60a5fa', '#3b82f6', '#1d4ed8'];

export function drawWaterCooler(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
): void {
  const dc = 0.78;
  const dr = 0.72;
  const front = r + dr;

  // Ground shadow
  pxPoly(
    ctx,
    [
      iso.pt(c - 0.04, r - 0.03),
      iso.pt(c + dc + 0.06, r - 0.03),
      iso.pt(c + dc + 0.06, front + 0.08),
      iso.pt(c - 0.04, front + 0.08),
    ],
    'rgba(8,8,14,0.42)',
  );

  // Dispenser cabinet body
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, 14.5, BODY_COLS);

  if (!iso.frontFaceHidden) {
    // Lower cabinet door seam
    pxPoly(
      ctx,
      [
        iso.pt(c + 0.1, front, 1.2),
        iso.pt(c + dc - 0.1, front, 1.2),
        iso.pt(c + dc - 0.1, front, 6.2),
        iso.pt(c + 0.1, front, 6.2),
      ],
      '#94a3b8',
      '#475569',
    );

    // Recessed dark dispenser alcove
    pxPoly(
      ctx,
      [
        iso.pt(c + 0.12, front, 7.6),
        iso.pt(c + dc - 0.12, front, 7.6),
        iso.pt(c + dc - 0.12, front, 12.6),
        iso.pt(c + 0.12, front, 12.6),
      ],
      '#1e293b',
      INK,
    );

    // Red (hot) and blue (cold) water taps
    const s = RENDER_SCALE;
    const hotTap = iso.pt(c + 0.26, front, 11.4);
    const coldTap = iso.pt(c + dc - 0.28, front, 11.4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(hotTap.x, hotTap.y, 2 * s, 2 * s);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(coldTap.x, coldTap.y, 2 * s, 2 * s);

    // Power / chill indicator LEDs above alcove
    const chillPulse = Math.floor(tick / 900) % 2 === 0;
    const ledCold = iso.pt(c + dc - 0.22, front, 13.5);
    ctx.fillStyle = chillPulse ? '#38bdf8' : '#0284c7';
    ctx.fillRect(ledCold.x, ledCold.y, 1, 1);
    const ledHot = iso.pt(c + 0.22, front, 13.5);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(ledHot.x, ledHot.y, 1, 1);

    // Metallic drip grate
    const gA = iso.pt(c + 0.16, front, 8.0);
    const gB = iso.pt(c + dc - 0.16, front, 8.0);
    pxLine(ctx, gA.x, gA.y, gB.x, gB.y, '#cbd5e1');
  }

  // Jug collar ring
  pxIsoPrism(ctx, iso, c + 0.16, r + 0.14, 14.5, dc - 0.32, dr - 0.28, 1.6, [
    '#e2e8f0',
    '#94a3b8',
    '#64748b',
  ]);

  // Translucent blue 5-gallon water jug
  pxIsoPrism(ctx, iso, c + 0.08, r + 0.08, 16.1, dc - 0.16, dr - 0.16, 7.4, JUG_COLS);
  // Rounded jug shoulder cap
  pxIsoPrism(ctx, iso, c + 0.18, r + 0.16, 23.5, dc - 0.36, dr - 0.32, 1.5, [
    '#93c5fd',
    '#60a5fa',
    '#2563eb',
  ]);

  // Animated water level ripple & rising air bubbles inside jug
  const ripple = Math.sin(tick / 650 + c) * 0.28;
  const wA = iso.pt(c + 0.14, front - 0.08, 21.0 + ripple);
  const wB = iso.pt(c + dc - 0.14, front - 0.08, 21.0 - ripple);
  pxLine(ctx, wA.x, wA.y, wB.x, wB.y, '#bae6fd');

  // Periodic rising glug-glug bubbles
  const cycle = ((tick / 1000 + (c + r) * 0.7) % 3.4);
  if (cycle < 1.5) {
    const t = cycle / 1.5;
    const b1 = iso.pt(
      c + dc * 0.45 + Math.sin(t * 7) * 0.04,
      front - 0.08,
      16.6 + t * 4.2,
    );
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(b1.x, b1.y, 1, 1);
    if (cycle > 0.35 && cycle < 1.35) {
      const t2 = (cycle - 0.35) / 1.0;
      const b2 = iso.pt(
        c + dc * 0.58 - Math.sin(t2 * 6) * 0.03,
        front - 0.08,
        16.8 + t2 * 3.8,
      );
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b2.x, b2.y, 1, 1);
    }
  }

  // Crisp icy highlight
  const hA = iso.pt(c + 0.2, front - 0.08, 17.5);
  const hB = iso.pt(c + 0.2, front - 0.08, 22.4);
  pxLine(ctx, hA.x, hA.y, hB.x, hB.y, '#e0f2fe');
}
