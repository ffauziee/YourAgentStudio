import type { IsoProjection } from '../isometric.ts';
import { INK, pxLine, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoCatTree(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick: number,
  hasPercher: boolean,
): void {
  const s = RENDER_SCALE;
  const base = iso.pt(c + 0.85, r + 0.55, 0);
  pxOval(ctx, base.x, base.y + s, 8, 4, 'rgba(8,8,14,0.42)');
  pxOval(ctx, base.x, base.y, 7, 3, '#94a3b8', INK);
  pxOval(ctx, base.x, base.y - s, 7, 3, '#cbd5e1', INK);
  ctx.fillStyle = INK;
  ctx.fillRect(base.x - 2 * s, base.y - 18 * s, 5 * s, 17 * s);
  for (let y = base.y - 17 * s; y < base.y - s; y += 1) {
    ctx.fillStyle = Math.floor(y / s) % 2 === 0 ? '#d6b482' : '#b8925d';
    ctx.fillRect(base.x - 2 * s + 1, y, 5 * s - 2, 1);
    ctx.fillStyle = '#8f6e40';
    ctx.fillRect(base.x + s, y, s - 1 || 1, 1);
  }
  pxOval(ctx, base.x, base.y - 18 * s, 7, 3, '#94a3b8', INK);
  pxOval(ctx, base.x, base.y - 19 * s, 7, 3, '#e2e8f0', INK);
  pxOval(ctx, base.x, base.y - 19 * s, 5, 2, '#f8fafc');

  // Hanging pom-pom toy under the perch rim (swings eagerly when a cat perches)
  const swing = hasPercher && tick > 0 ? Math.round(Math.sin(tick / 220) * 2 * s) : 0;
  pxLine(ctx, base.x + 5 * s, base.y - 17 * s, base.x + 5 * s + swing, base.y - 11 * s, '#cbd5e1');
  pxOval(ctx, base.x + 5 * s + swing, base.y - 10 * s, 2, 2, '#f472b6', INK);
}
