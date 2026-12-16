import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawDesktopPrinter(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop = 0,
  tick = 0,
): void {
  const dc = 0.84;
  const dr = 0.62;
  const front = r + dr;
  const cycle = (tick / 1000 + c * 0.6) % 5.2;
  const printing = tick > 0 && cycle < 1.8;
  const feed = printing ? Math.sin((cycle / 1.8) * Math.PI) : 0;

  if (zTop <= 0.1) {
    pxPoly(
      ctx,
      [iso.pt(c, r), iso.pt(c + dc, r), iso.pt(c + dc, front), iso.pt(c, front)],
      'rgba(8,8,14,0.38)',
    );
  }

  // The edge of an ejected sheet can still peek past the chassis from behind.
  const drawPage = () => pxIsoPrism(ctx, iso, c + 0.22, front - 0.04, zTop + 0.8, 0.4, 0.24 + feed * 0.16, 0.7,
    ['#ffffff', '#e2e8f0', '#cbd5e1']);
  if (iso.frontFaceHidden) drawPage();

  // Main printer chassis
  pxIsoPrism(ctx, iso, c, r, zTop, dc, dr, 4.4, ['#e2e8f0', '#cbd5e1', '#94a3b8']);

  // Rear upright paper input sheet (dips subtly while feeding)
  const inH = 3.2 - feed * 0.8;
  pxIsoPrism(ctx, iso, c + 0.2, r + 0.06, zTop + 4.4, 0.44, 0.1, inH, [
    '#ffffff',
    '#f1f5f9',
    '#cbd5e1',
  ]);
  if (iso.frontFaceHidden) return;
  const sA = iso.pt(c + 0.24, r + 0.16, zTop + 4.4 + inH * 0.65);
  const sB = iso.pt(c + 0.58, r + 0.16, zTop + 4.4 + inH * 0.65);
  pxLine(ctx, sA.x, sA.y, sB.x, sB.y, '#94a3b8');

  // Front dark output slot
  pxPoly(ctx, [
    iso.pt(c + 0.16, front, zTop + 1.0),
    iso.pt(c + dc - 0.16, front, zTop + 1.0),
    iso.pt(c + dc - 0.16, front, zTop + 2.6),
    iso.pt(c + 0.16, front, zTop + 2.6),
  ], '#334155', INK);
  drawPage();

  // Power & blinking activity LEDs on top front corner
  const blinkFast = Math.floor(tick / 180) % 2 === 0;
  const blinkSlow = Math.floor(tick / 850) % 2 === 0;
  const ledG = iso.pt(c + dc - 0.16, front, zTop + 3.5);
  ctx.fillStyle = printing ? (blinkFast ? '#86efac' : '#22c55e') : (blinkSlow ? '#22c55e' : '#15803d');
  ctx.fillRect(ledG.x, ledG.y, 1, 1);
  const ledR = iso.pt(c + dc - 0.26, front, zTop + 3.5);
  ctx.fillStyle = printing && !blinkFast ? '#fbbf24' : '#ef4444';
  ctx.fillRect(ledR.x, ledR.y, 1, 1);
}
