import type { IsoProjection } from '../isometric.ts';
import { INK, pxLine, pxPoly } from '../pixelArt.ts';
import type { WallSide } from './wallClock.ts';

export function drawWallChartBoard(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pos: number,
  wall: WallSide = 'back',
  zBottom = 26,
  tick = 0,
): void {
  const w = 2.45;
  const h = 13.5;
  const wp = (u: number, v: number) =>
    wall === 'back' ? iso.pt(pos + u, 0, zBottom + v) : iso.pt(0, pos + u, zBottom + v);

  // Drop shadow
  pxPoly(
    ctx,
    [wp(0.05, -0.7), wp(w + 0.05, -0.7), wp(w + 0.05, h - 0.7), wp(0.05, h - 0.7)],
    'rgba(8,8,14,0.32)',
  );

  // Silver metallic frame
  pxPoly(ctx, [wp(0, 0), wp(w, 0), wp(w, h), wp(0, h)], '#94a3b8', INK);
  // Crisp light whiteboard surface
  pxPoly(
    ctx,
    [wp(0.14, 1.3), wp(w - 0.14, 1.3), wp(w - 0.14, h - 1.3), wp(0.14, h - 1.3)],
    '#e2e8f0',
    '#64748b',
  );

  // Axis ticks along left & bottom
  const axOrigin = wp(0.32, 2.6);
  const axTop = wp(0.32, h - 2.4);
  const axRight = wp(w - 0.28, 2.6);
  pxLine(ctx, axOrigin.x, axOrigin.y, axTop.x, axTop.y, '#64748b');
  pxLine(ctx, axOrigin.x, axOrigin.y, axRight.x, axRight.y, '#64748b');

  // Rising red trend polyline matching the reference chart
  const trend: ReadonlyArray<readonly [number, number]> = [
    [0.42, 3.4],
    [0.78, 6.2],
    [1.06, 5.1],
    [1.46, 8.2],
    [1.72, 7.2],
    [2.12, 10.6],
  ];
  for (let i = 0; i + 1 < trend.length; i += 1) {
    const a = wp(trend[i]![0], trend[i]![1]);
    const b = wp(trend[i + 1]![0], trend[i + 1]![1]);
    pxLine(ctx, a.x, a.y, b.x, b.y, '#ef4444');
  }
  const peak = wp(2.12, 10.6);
  const peakBlink = tick > 0 && Math.floor(tick / 650) % 2 === 0;
  ctx.fillStyle = peakBlink ? '#fb7185' : '#dc2626';
  ctx.fillRect(peak.x - 1, peak.y - 1, 2, 2);

  // Animated tracer dot moving smoothly along the trend segments
  if (tick > 0) {
    const segCount = trend.length - 1;
    const progress = ((tick / 3200) % 1) * segCount;
    const idx = Math.min(segCount - 1, Math.floor(progress));
    const localT = progress - idx;
    const [u0, v0] = trend[idx]!;
    const [u1, v1] = trend[idx + 1]!;
    const dot = wp(u0 + (u1 - u0) * localT, v0 + (v1 - v0) * localT);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(dot.x, dot.y, 2, 2);
  }
}
