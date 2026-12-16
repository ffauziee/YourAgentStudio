import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { drawCoffeeMaker } from './coffeeMaker.ts';

export function drawIsoCoffeeBar(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  h: number,
  tick = 0,
): void {
  const height = 13;
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + w, r), iso.pt(c + w, r + h), iso.pt(c, r + h)],
    'rgba(8,8,14,0.42)',
  );
  pxIsoPrism(ctx, iso, c, r, 0, w, h, height, ['#a6aebc', '#7f8794', '#5b626e']);
  const t00 = iso.pt(c, r, height);
  const t10 = iso.pt(c + w, r, height);
  pxLine(ctx, t00.x + 1, t00.y + 1, t10.x - 1, t10.y + 1, '#cbd5e1');
  if (!iso.frontFaceHidden) {
    for (let d = 1; d <= 2; d += 1) {
      const yz = (height / 3) * d;
      const pA = iso.pt(c + 0.1, r + h, yz);
      const pB = iso.pt(c + w - 0.1, r + h, yz);
      pxLine(ctx, pA.x, pA.y, pB.x, pB.y, '#474d59');
    }
  }

  drawIsoLayers(iso, 'col',
    () => drawBrewer(ctx, iso, c + 0.4, r + 0.35, height, tick),
    () => pxIsoPrism(ctx, iso, c + 1.8, r + 0.85, height, 0.24, 0.24, 3,
      ['#92400e', '#f8fafc', '#cbd5e1']),
    () => pxIsoPrism(ctx, iso, c + 2.35, r + 0.95, height, 0.24, 0.24, 3,
      ['#92400e', '#e0f2fe', '#94a3b8']),
    () => drawCoffeeMaker(ctx, iso, c + 3.6, r + 0.55, height, tick),
  );
}

function drawBrewer(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  z: number,
  tick: number,
): void {
  const steel: [string, string, string] = ['#64748b', '#475569', '#2b3445'];
  // The carafe sits in the opening between the tray and the brew head.
  pxIsoPrism(ctx, iso, c, r, z, 0.85, 0.85, 1, steel);
  drawIsoLayers(iso, 'row',
    () => pxIsoPrism(ctx, iso, c, r, z + 1, 0.85, 0.44, 4.5, steel),
    () => pxIsoPrism(ctx, iso, c + 0.18, r + 0.45, z + 1, 0.4, 0.36, 3.8,
      ['#f59e0b', '#d97706', '#92400e']),
  );
  pxIsoPrism(ctx, iso, c, r, z + 5.5, 0.85, 0.85, 3.5, steel);
  if (!iso.frontFaceHidden) {
    const led = iso.pt(c + 0.6, r + 0.85, z + 7);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(led.x, led.y, 2, 1);
  }
  const st = Math.floor(tick / 300) % 3;
  const steam = iso.pt(c + 0.42, r + 0.6, z + 11 + st);
  ctx.fillStyle = 'rgba(241,245,249,0.65)';
  ctx.fillRect(steam.x + (st % 2), steam.y, 1, 1);
}
