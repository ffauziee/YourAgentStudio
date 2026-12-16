import type { IsoProjection } from '../isometric.ts';
import { INK, pxLine, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export type WallSide = 'back' | 'left';

export function drawWallClock(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pos: number,
  wall: WallSide = 'back',
  z = 36,
  tick = 0,
): void {
  const s = RENDER_SCALE;
  const center = wall === 'back' ? iso.pt(pos, 0, z) : iso.pt(0, pos, z);
  const depthDx = (wall === 'back' ? -2 : 2) * s;

  // Soft cast drop shadow on the wall beneath the clock body
  pxOval(ctx, center.x + depthDx, center.y + 3 * s, 7, 7, 'rgba(8,8,14,0.34)');

  // 2.5D extruded dark walnut / brushed gunmetal cylindrical casing
  pxOval(ctx, center.x + depthDx, center.y + s, 7, 7, '#1e293b', INK);
  // Metallic outer bezel rim with warm brass inner accent
  pxOval(ctx, center.x, center.y, 7, 7, '#475569', INK);
  pxOval(ctx, center.x, center.y, 6, 6, '#ca8a04', '#334155');
  // Recessed off-white enamel dial face
  pxOval(ctx, center.x, center.y, 5, 5, '#f8fafc', '#94a3b8');

  // Subtle recessed inner top-shadow arc inside the dial
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(center.x - 3 * s, center.y - 4 * s, 6 * s, s);
  ctx.fillRect(center.x - 4 * s, center.y - 3 * s, 2 * s, s);

  // Specular metallic highlight on top-left of bezel
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(center.x - 4 * s, center.y - 5 * s, 3 * s, s);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(center.x - 5 * s, center.y - 4 * s, s, 2 * s);

  // 12 hour markers: crisp cardinal ticks + intermediate hour dots
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(center.x, center.y - 4 * s, Math.max(1, s - 1), 2 * s); // 12
  ctx.fillRect(center.x, center.y + 3 * s, Math.max(1, s - 1), 2 * s); // 6
  ctx.fillRect(center.x - 4 * s, center.y, 2 * s, Math.max(1, s - 1)); // 9
  ctx.fillRect(center.x + 3 * s, center.y, 2 * s, Math.max(1, s - 1)); // 3
  ctx.fillStyle = '#94a3b8';
  for (const [dx, dy] of [
    [2, -3], [3, -2], [3, 2], [2, 3],
    [-2, 3], [-3, 2], [-3, -2], [-2, -3],
  ] as const) {
    ctx.fillRect(center.x + dx * s, center.y + dy * s, 1, 1);
  }

  if (tick > 0) {
    // Live ticking clock hands synced to system time
    const now = new Date();
    const sec = now.getSeconds();
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;

    const hrAngle = (hr / 12) * Math.PI * 2 - Math.PI / 2;
    const minAngle = (min / 60) * Math.PI * 2 - Math.PI / 2;
    const secAngle = (sec / 60) * Math.PI * 2 - Math.PI / 2;

    // Sturdy dark hour hand
    pxLine(
      ctx,
      center.x,
      center.y,
      center.x + Math.round(Math.cos(hrAngle) * 2.6 * s),
      center.y + Math.round(Math.sin(hrAngle) * 2.6 * s),
      INK,
    );
    // Longer minute hand
    pxLine(
      ctx,
      center.x,
      center.y,
      center.x + Math.round(Math.cos(minAngle) * 4 * s),
      center.y + Math.round(Math.sin(minAngle) * 4 * s),
      '#334155',
    );
    // Fine crimson second hand with counterweight tail
    pxLine(
      ctx,
      center.x - Math.round(Math.cos(secAngle) * 1.2 * s),
      center.y - Math.round(Math.sin(secAngle) * 1.2 * s),
      center.x + Math.round(Math.cos(secAngle) * 4 * s),
      center.y + Math.round(Math.sin(secAngle) * 4 * s),
      '#ef4444',
    );
  } else {
    // Static deterministic hands (10:10 gallery posture) for catalog/preview renders
    pxLine(ctx, center.x, center.y, center.x - 2 * s, center.y - 2 * s, INK);
    pxLine(ctx, center.x, center.y, center.x + 3 * s, center.y - 2 * s, '#334155');
    pxLine(ctx, center.x, center.y, center.x + s, center.y + 3 * s, '#ef4444');
  }

  // Polished brass center pin
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(center.x, center.y, s, s);

  // Curved glass dome reflection glint
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(center.x - 3 * s, center.y - 3 * s, 2 * s, s);
  ctx.fillRect(center.x - 3 * s, center.y - 2 * s, s, s);
}
