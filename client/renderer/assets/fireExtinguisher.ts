import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval } from '../pixelArt.ts';

export function drawFireExtinguisher(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
): void {
  const cx = c + 0.45;
  const cy = r + 0.45;
  const p0 = iso.pt(cx, cy, 0);
  pxOval(ctx, p0.x, p0.y + 1, 5, 2, 'rgba(8,8,14,0.42)');

  // Red cylindrical tank
  pxIsoPrism(ctx, iso, cx - 0.18, cy - 0.18, 0, 0.36, 0.36, 8.2, [
    '#f87171',
    '#dc2626',
    '#991b1b',
  ]);
  // Rounded dome shoulder
  pxIsoPrism(ctx, iso, cx - 0.14, cy - 0.14, 8.2, 0.28, 0.28, 1.4, [
    '#fca5a5',
    '#ef4444',
    '#b91c1c',
  ]);

  // White safety inspection label band
  const lblA = iso.pt(cx - 0.14, cy + 0.18, 4.4);
  const lblB = iso.pt(cx + 0.14, cy + 0.18, 4.4);
  pxLine(ctx, lblA.x, lblA.y, lblB.x, lblB.y, '#f8fafc');
  const lblC = iso.pt(cx - 0.14, cy + 0.18, 3.4);
  const lblD = iso.pt(cx + 0.14, cy + 0.18, 3.4);
  pxLine(ctx, lblC.x, lblC.y, lblD.x, lblD.y, '#e2e8f0');

  // Metallic valve neck & squeeze lever
  pxIsoPrism(ctx, iso, cx - 0.07, cy - 0.07, 9.6, 0.14, 0.14, 2.0, [
    '#e2e8f0',
    '#94a3b8',
    '#475569',
  ]);
  const hA = iso.pt(cx, cy, 11.4);
  const hB = iso.pt(cx + 0.22, cy, 12.2);
  pxLine(ctx, hA.x, hA.y, hB.x, hB.y, '#334155');

  // Black rubber hose curving down the side
  const n0 = iso.pt(cx - 0.08, cy + 0.06, 10.6);
  const n1 = iso.pt(cx - 0.24, cy + 0.12, 9.2);
  const n2 = iso.pt(cx - 0.22, cy + 0.16, 4.8);
  pxLine(ctx, n0.x, n0.y, n1.x, n1.y, INK);
  pxLine(ctx, n1.x, n1.y, n2.x, n2.y, '#1e293b');
}
