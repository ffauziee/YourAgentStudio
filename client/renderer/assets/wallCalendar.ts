import type { IsoProjection } from '../isometric.ts';
import { INK, pxLine, pxPoly } from '../pixelArt.ts';
import type { WallSide } from './wallClock.ts';

export function drawWallCalendar(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pos: number,
  wall: WallSide = 'back',
  zBottom = 25,
): void {
  const w = 1.45;
  const h = 15.5;
  const wp = (u: number, v: number) =>
    wall === 'back' ? iso.pt(pos + u, 0, zBottom + v) : iso.pt(0, pos + u, zBottom + v);

  // Subtle drop shadow & white calendar page
  pxPoly(ctx, [wp(0.05, -0.6), wp(w + 0.05, -0.6), wp(w + 0.05, h - 0.6), wp(0.05, h - 0.6)], 'rgba(8,8,14,0.3)');
  pxPoly(ctx, [wp(0, 0), wp(w, 0), wp(w, h), wp(0, h)], '#f1f5f9', INK);

  // Top metallic binding bar
  pxPoly(ctx, [wp(0, h - 1.6), wp(w, h - 1.6), wp(w, h), wp(0, h)], '#94a3b8', INK);

  // Scenic mountain/sky illustration header
  pxPoly(
    ctx,
    [wp(0.16, h * 0.48), wp(w - 0.16, h * 0.48), wp(w - 0.16, h - 2.2), wp(0.16, h - 2.2)],
    '#38bdf8',
    '#1e3a5f',
  );
  pxPoly(
    ctx,
    [wp(0.24, h * 0.49), wp(w - 0.24, h * 0.49), wp(w * 0.54, h - 3.2)],
    '#f59e0b',
    '#b45309',
  );

  // Date grid cells (3 rows x 4 columns)
  for (let row = 0; row < 3; row += 1) {
    const vz = 1.8 + row * 1.9;
    for (let col = 0; col < 4; col += 1) {
      const u = 0.22 + col * 0.28;
      const pt = wp(u, vz);
      ctx.fillStyle = row === 1 && col === 2 ? '#ef4444' : '#475569';
      ctx.fillRect(pt.x, pt.y, 2, 1);
    }
  }

  // Crisp page edge highlight
  const eA = wp(0.08, 0.5);
  const eB = wp(0.08, h - 2.0);
  pxLine(ctx, eA.x, eA.y, eB.x, eB.y, '#ffffff');
}
