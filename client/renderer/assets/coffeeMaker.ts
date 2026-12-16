import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawCoffeeMaker(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zBase = 0,
  tick = 0,
): void {
  const dc = 0.72;
  const dr = 0.56;
  const front = r + dr;

  if (zBase <= 0.1) {
    pxPoly(
      ctx,
      [iso.pt(c, r), iso.pt(c + dc, r), iso.pt(c + dc, front), iso.pt(c, front)],
      'rgba(8,8,14,0.40)',
    );
  }

  // Lower base & silver drip tray
  pxIsoPrism(ctx, iso, c, r, zBase, dc, dr, 2.2, ['#94a3b8', '#475569', '#1e293b']);
  const drawReservoir = () => pxIsoPrism(ctx, iso, c + 0.04, r + 0.04, zBase + 2.2, dc - 0.08, 0.24, 5,
    ['#64748b', '#334155', '#1e293b']);
  const drawMugs = () => {
    // Two crisp white coffee mugs resting on the drip tray
    const drawCup = (mc: number) => {
      pxIsoPrism(ctx, iso, mc, r + 0.32, zBase + 2.2, 0.21, 0.21, 3.3, [
        '#78350f',
        '#ffffff',
        '#cbd5e1',
      ]);
      if (iso.rightFaceHidden) return;
      const handle = iso.pt(mc + 0.21, r + 0.42, zBase + 3.8);
      ctx.fillStyle = INK;
      ctx.fillRect(handle.x, handle.y, 1, 2);
    };
    drawIsoLayers(iso, 'col', () => drawCup(c + 0.1), () => drawCup(c + 0.42));

    // Subtle animated steam wisp
    const st = Math.floor(tick / 320) % 3;
    const steam = iso.pt(c + 0.36, r + 0.4, zBase + 5.8 + st);
    ctx.fillStyle = 'rgba(241,245,249,0.6)';
    ctx.fillRect(steam.x + (st % 2), steam.y, 1, 1);
  };
  drawIsoLayers(iso, 'row', drawReservoir, drawMugs);

  // Top brew hood overhanging the mugs
  pxIsoPrism(ctx, iso, c, r, zBase + 7.2, dc, dr, 3.8, ['#94a3b8', '#475569', '#263040']);
  const topA = iso.pt(c + 0.06, r + 0.06, zBase + 11.0);
  const topB = iso.pt(c + dc - 0.06, r + 0.06, zBase + 11.0);
  pxLine(ctx, topA.x, topA.y, topB.x, topB.y, '#cbd5e1');
  if (iso.frontFaceHidden) return;
  const rimA = iso.pt(c + 0.06, front, zBase + 9.2);
  const rimB = iso.pt(c + dc - 0.06, front, zBase + 9.2);
  pxLine(ctx, rimA.x, rimA.y, rimB.x, rimB.y, '#cbd5e1');

  // Brew indicator LED
  const led = iso.pt(c + dc - 0.16, front, zBase + 8.3);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(led.x, led.y, 1, 1);
}
