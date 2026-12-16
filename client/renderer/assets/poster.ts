import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawWallPoster(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pc: number,
  purple: boolean,
): void {
  const w = 1.9;
  const z0 = 25;
  const z1 = 44.5;
  const wp = (u: number, z: number) => iso.pt(pc + u, 0, z);

  // Soft cast shadow against the back wall
  pxPoly(
    ctx,
    [wp(0.08, z0 - 1.1), wp(w + 0.12, z0 - 1.1), wp(w + 0.12, z1 - 0.8), wp(0.08, z1 - 0.8)],
    'rgba(8,8,14,0.34)',
  );

  // 2.5D extruded dark walnut / charcoal gallery frame projecting from the wall
  pxIsoPrism(ctx, iso, pc, 0, z0, w, 0.16, z1 - z0, ['#475569', '#2b3445', '#171e2b']);
  const topRimA = iso.pt(pc + 0.05, 0.14, z1);
  const topRimB = iso.pt(pc + w - 0.05, 0.14, z1);
  pxLine(ctx, topRimA.x, topRimA.y, topRimB.x, topRimB.y, '#64748b');

  // Cream gallery mat board on the front face (r = 0.16)
  const fp = (u: number, z: number) => iso.pt(pc + u, 0.16, z);
  pxPoly(
    ctx,
    [fp(0.14, z0 + 1.5), fp(w - 0.14, z0 + 1.5), fp(w - 0.14, z1 - 1.5), fp(0.14, z1 - 1.5)],
    '#efeae0',
    '#334155',
  );

  // Inner artwork window
  const aL = 0.28;
  const aR = w - 0.28;
  const aB = z0 + 3.2;
  const aT = z1 - 2.6;
  const variant = purple ? 1 : pc > 25 ? 2 : 0;

  if (variant === 0) {
    // Sunset Mountain & Lake gallery print
    pxPoly(ctx, [fp(aL, aB), fp(aR, aB), fp(aR, aT), fp(aL, aT)], '#312e81', '#1e293b');
    // Warm sunset sky bands
    pxPoly(ctx, [fp(aL, aB + 5.8), fp(aR, aB + 5.8), fp(aR, aT - 3.0), fp(aL, aT - 3.0)], '#e11d48');
    pxPoly(ctx, [fp(aL, aB + 4.4), fp(aR, aB + 4.4), fp(aR, aB + 7.2), fp(aL, aB + 7.2)], '#fb923c');
    // Setting sun disc
    const sun = fp(w * 0.52, aB + 8.6);
    pxOval(ctx, sun.x, sun.y, 2, 2, '#fef08a');
    pxOval(ctx, sun.x, sun.y, 1, 1, '#ffffff');
    // Layered dark mountain peaks
    pxPoly(
      ctx,
      [fp(aL, aB + 3.0), fp(aL + 0.45, aB + 7.8), fp(aL + 0.92, aB + 4.5), fp(aR, aB + 6.4), fp(aR, aB + 3.0)],
      '#1e1b4b',
    );
    // Dusk lake & golden shimmer reflection
    pxPoly(ctx, [fp(aL, aB), fp(aR, aB), fp(aR, aB + 3.0), fp(aL, aB + 3.0)], '#1d4ed8');
    const refA = fp(aL + 0.35, aB + 1.8);
    const refB = fp(aR - 0.35, aB + 1.8);
    pxLine(ctx, refA.x, refA.y, refB.x, refB.y, '#fdba74');
  } else if (variant === 1) {
    // Cosmic / Bauhaus Orbital studio print
    pxPoly(ctx, [fp(aL, aB), fp(aR, aB), fp(aR, aT), fp(aL, aT)], '#1e1b4b', '#0f172a');
    // Diagonal cosmic nebula band
    pxPoly(
      ctx,
      [fp(aL, aB + 2.0), fp(aR, aB + 6.5), fp(aR, aB + 10.2), fp(aL, aB + 5.6)],
      '#4f46e5',
    );
    // Glowing moon/planet + ring
    const orb = fp(w * 0.5, aB + 7.2);
    pxOval(ctx, orb.x, orb.y, 3, 3, '#38bdf8');
    pxOval(ctx, orb.x - RENDER_SCALE, orb.y - RENDER_SCALE, 1.5, 1.5, '#a5f3fc');
    const ringA = fp(aL + 0.16, aB + 5.2);
    const ringB = fp(aR - 0.16, aB + 9.2);
    pxLine(ctx, ringA.x, ringA.y, ringB.x, ringB.y, '#fde047');
    // Crisp star pixels
    for (const [su, sz] of [[0.42, 11.4], [1.38, 11.8], [0.5, 4.0], [1.42, 4.6]] as const) {
      const sp = fp(su, aB + sz - 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sp.x, sp.y, 1, 1);
    }
  } else {
    // Minimalist Botanical studio print
    pxPoly(ctx, [fp(aL, aB), fp(aR, aB), fp(aR, aT), fp(aL, aT)], '#f5efe6', '#64748b');
    // Terracotta pot silhouette
    pxPoly(
      ctx,
      [fp(w * 0.36, aB + 0.8), fp(w * 0.64, aB + 0.8), fp(w * 0.68, aB + 4.0), fp(w * 0.32, aB + 4.0)],
      '#c25e3e',
      INK,
    );
    // Layered emerald botanical stems & leaves
    const stemB = fp(w * 0.5, aB + 4.0);
    const stemT = fp(w * 0.5, aB + 10.6);
    pxLine(ctx, stemB.x, stemB.y, stemT.x, stemT.y, '#166534');
    pxPoly(
      ctx,
      [fp(w * 0.5, aB + 5.4), fp(w * 0.24, aB + 7.8), fp(w * 0.32, aB + 9.4), fp(w * 0.5, aB + 7.4)],
      '#15803d',
    );
    pxPoly(
      ctx,
      [fp(w * 0.5, aB + 6.4), fp(w * 0.76, aB + 8.6), fp(w * 0.68, aB + 10.4), fp(w * 0.5, aB + 8.4)],
      '#22c55e',
    );
    const tip = fp(w * 0.5, aB + 11.0);
    const s = RENDER_SCALE;
    ctx.fillStyle = '#86efac';
    ctx.fillRect(tip.x - s, tip.y - s, 3 * s, 2 * s);
  }

  // Minimalist typographic caption line below artwork on the mat
  const capA = fp(aL + 0.16, z0 + 2.2);
  const capB = fp(aR - 0.16, z0 + 2.2);
  pxLine(ctx, capA.x, capA.y, capB.x, capB.y, '#94a3b8');

  // Subtle diagonal glass glare across upper corner
  const glA = fp(aL + 0.1, aT - 4.2);
  const glB = fp(aL + 0.52, aT - 0.4);
  pxLine(ctx, glA.x, glA.y, glB.x, glB.y, 'rgba(255,255,255,0.38)');
}
