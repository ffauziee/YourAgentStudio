import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const OAK_STAND: [string, string, string] = ['#dca268', '#b87a42', '#7f4f28'];

export function drawIsoPetBowls(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick: number,
  eating: boolean,
): void {
  // Soft ground shadow under the silicone feeding mat
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.04, r + 0.1),
      iso.pt(c + 1.88, r + 0.1),
      iso.pt(c + 1.88, r + 0.96),
      iso.pt(c + 0.04, r + 0.96),
    ],
    'rgba(8,8,14,0.38)',
  );

  // Slate-blue waterproof feeding mat
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.08, r + 0.14, 0.2),
      iso.pt(c + 1.82, r + 0.14, 0.2),
      iso.pt(c + 1.82, r + 0.9, 0.2),
      iso.pt(c + 0.08, r + 0.9, 0.2),
    ],
    '#3b4a5e',
    '#1f2937',
  );

  // 2.5D raised oak wooden twin-bowl feeder stand
  const standC = c + 0.18;
  const standR = r + 0.22;
  const standW = 1.54;
  const standD = 0.58;
  const standH = 3.2;
  pxIsoPrism(ctx, iso, standC, standR, 0.3, standW, standD, standH, OAK_STAND);

  // Crisp light oak bevel highlight along top rear edge
  const rimA = iso.pt(standC + 0.06, standR + 0.06, 0.3 + standH);
  const rimB = iso.pt(standC + standW - 0.06, standR + 0.06, 0.3 + standH);
  pxLine(ctx, rimA.x, rimA.y, rimB.x, rimB.y, '#f2ca98');

  // Tiny cream bone emblem on the front oak apron
  const s = RENDER_SCALE;
  const emblem = iso.pt(standC + standW * 0.5, standR + standD, 1.8);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(emblem.x - s, emblem.y, 3 * s, s);
  ctx.fillRect(emblem.x - 2 * s, emblem.y - s, s, 2 * s);
  ctx.fillRect(emblem.x + 2 * s, emblem.y - s, s, 2 * s);

  // Twin recessed ceramic/stainless bowls mounted into the top deck
  const topZ = 0.3 + standH;
  const food = iso.pt(standC + 0.42, standR + standD * 0.5, topZ);
  const water = iso.pt(standC + standW - 0.42, standR + standD * 0.5, topZ);

  // Left bowl: ceramic rim + heaped textured kibble pellets
  pxOval(ctx, food.x, food.y, 5, 3, '#e2e8f0', INK);
  pxOval(ctx, food.x, food.y, 4, 2, '#92400e', '#64748b');
  pxOval(ctx, food.x, food.y - s, 3, 2, '#b45309');
  // Individual kibble nuggets & warm highlights
  ctx.fillStyle = '#d97706';
  ctx.fillRect(food.x - 2 * s, food.y - s, 2 * s, s);
  ctx.fillRect(food.x + s, food.y - s, 2 * s, s);
  ctx.fillRect(food.x - s, food.y - 2 * s, 2 * s, s);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(food.x - s, food.y - s, s, s);
  ctx.fillRect(food.x + s, food.y - 2 * s, s, s);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(food.x, food.y - 2 * s, s, s);

  // Right bowl: ceramic rim + clear layered blue water with crescent shine
  pxOval(ctx, water.x, water.y, 5, 3, '#e2e8f0', INK);
  pxOval(ctx, water.x, water.y, 4, 2, '#0284c7', '#64748b');
  pxOval(ctx, water.x, water.y, 3, 1, '#38bdf8');
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(water.x - 2 * s, water.y - s, 2 * s, s);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(water.x - s, water.y - s, s, s);

  if (eating && tick > 0) {
    // Active kibble crunch sparkle & animated concentric water ripples while pet eats/drinks
    const phase = Math.floor(tick / 200) % 3;
    ctx.fillStyle = phase === 0 ? '#fef08a' : '#fbbf24';
    ctx.fillRect(food.x + (-1 + phase) * s, food.y + (-2 - (phase % 2)) * s, s, s);
    ctx.fillStyle = phase === 1 ? '#ffffff' : '#e0f2fe';
    ctx.fillRect(water.x + (-2 + phase) * s, water.y - (phase % 2) * s, 2 * s, s);
  }
}
