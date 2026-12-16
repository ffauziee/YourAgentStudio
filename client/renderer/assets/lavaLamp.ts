import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoLavaLamp(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  liquidHex: number | string,
  tick = 0,
): void {
  const s = RENDER_SCALE;
  const fillCol =
    typeof liquidHex === 'number'
      ? `#${liquidHex.toString(16).padStart(6, '0')}`
      : liquidHex;
  const phase = tick / 750 + (c + r) * 0.9;
  const p = iso.pt(c + 0.5, r + 0.5, 0);
  pxOval(ctx, p.x, p.y + s, 5, 2, 'rgba(8,8,14,0.4)');
  pxIsoPrism(ctx, iso, c + 0.2, r + 0.2, 0, 0.58, 0.58, 10, [
    '#64748b',
    '#475569',
    '#2b3445',
  ]);
  const lp = iso.pt(c + 0.5, r + 0.5, 13);
  // Glass body
  pxOval(ctx, lp.x, lp.y, 4, 5, '#1e1b4b', INK);
  // Animated rising & sinking lava blobs
  const blob1Y = Math.round(Math.sin(phase) * 2.4 * s);
  const blob1X = Math.round(Math.cos(phase * 0.7) * s);
  const blob2Y = Math.round(Math.sin(phase * 0.85 + 2.3) * 2.2 * s);
  const blob2X = Math.round(Math.sin(phase * 0.55 + 1.1) * 1.1 * s);
  pxOval(ctx, lp.x + blob1X, lp.y + blob1Y, 2, 2, fillCol);
  pxOval(ctx, lp.x + blob2X, lp.y + blob2Y, 2, 1, fillCol);
  // Warm core pixel in upper blob
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(lp.x + blob1X, lp.y + blob1Y - s, s, s);
  // Metallic cap
  ctx.fillStyle = '#64748b';
  ctx.fillRect(lp.x - 2 * s, lp.y - 5 * s, 4 * s, s);
  // Crisp glass specular shimmer
  const glintY = Math.floor((tick / 420) % 2) * s;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(lp.x - 2 * s, lp.y - 2 * s + glintY, s, 2 * s);
}
