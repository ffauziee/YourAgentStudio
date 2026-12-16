import type { IsoProjection } from '../isometric.ts';
import { INK, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoPetBedBase(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
  napping = false,
): void {
  const s = RENDER_SCALE;
  const p = iso.pt(c + 0.85, r + 0.5, 0);
  pxOval(ctx, p.x, p.y + s, 9, 5, 'rgba(8,8,14,0.38)');
  pxOval(ctx, p.x, p.y, 8, 4, '#475569', INK);
  pxOval(ctx, p.x, p.y - s, 8, 4, '#64748b', INK);
  const plushPulse = napping && tick > 0 && Math.sin(tick / 900) > 0.3;
  pxOval(ctx, p.x, p.y - s, 5, 2, plushPulse ? '#f1f5f9' : '#e2e8f0', '#94a3b8');
  if (napping && tick > 0) {
    // Cozy warm halo on the cushion rim while a pet is napping
    pxOval(ctx, p.x, p.y - s, 6, 3, null, 'rgba(253,224,71,0.35)');
  }
}

export function drawIsoPetBedFrontRim(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
  napping = false,
): void {
  // Subtle floating sleepy sparkle / Zzz pixel above the napping pet
  if (!napping || tick <= 0) return;
  const s = RENDER_SCALE;
  const p = iso.pt(c + 0.85, r + 0.5, 8);
  const t = ((tick / 1400) % 1);
  const zx = Math.round(p.x + (4 + Math.sin(t * 5) * 1.5) * s);
  const zy = Math.round(p.y - t * 6 * s);
  ctx.fillStyle = `rgba(224,242,254,${Math.sin(t * Math.PI) * 0.9})`;
  ctx.fillRect(zx, zy, 2 * s, s);
  ctx.fillRect(zx + s, zy + s, s, s);
  ctx.fillRect(zx, zy + 2 * s, 2 * s, s);
}
