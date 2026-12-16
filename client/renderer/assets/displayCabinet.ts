import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawDisplayCabinet(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
  row: number,
): void {
  const c = col + 0.17;
  const r = row + 0.14;
  const width = 1.32;
  const depth = 0.72;
  const front = r + depth;
  const top = 26;

  pxIsoPrism(ctx, iso, c, r, 0, width, depth, top, ['#83a8d8', '#42648d', '#29476e']);
  if (!iso.frontFaceHidden) {
    pxPoly(ctx, [
      iso.pt(c + 0.12, front, 2), iso.pt(c + width - 0.12, front, 2),
      iso.pt(c + width - 0.12, front, 24), iso.pt(c + 0.12, front, 24),
    ], '#293646', INK);

    const shelfProps = [
      { z: 2, colors: ['#c6bbac', '#e2ddcd', '#a99d8b'] },
      { z: 9, colors: ['#657f9f', '#9eb6c9', '#d1c5ab'] },
      { z: 16, colors: ['#9dacc2', '#e9aa59', '#cf7838'] },
    ];
    for (const { z, colors } of shelfProps) {
      for (const [index, color] of colors.entries()) {
        const x = c + 0.23 + index * 0.28;
        pxPoly(ctx, [
          iso.pt(x, front, z + 0.9), iso.pt(x + 0.2, front, z + 0.9),
          iso.pt(x + 0.2, front, z + 6.1 - index * 0.45), iso.pt(x, front, z + 6.1 - index * 0.45),
        ], color, '#263444');
      }
      const a = iso.pt(c + 0.1, front, z);
      const b = iso.pt(c + width - 0.1, front, z);
      pxLine(ctx, a.x, a.y, b.x, b.y, '#adc3dc');
    }

    const glassFoot = iso.pt(c + 0.25, front, 12);
    const glassTop = iso.pt(c + 0.52, front, 23);
    pxLine(ctx, glassFoot.x, glassFoot.y, glassTop.x, glassTop.y, 'rgba(220,239,255,0.45)');
    const handle = iso.pt(c + width - 0.18, front, 12);
    ctx.fillStyle = '#d6e4e9';
    ctx.fillRect(handle.x, handle.y, 1, 3);
  }

  pxIsoPrism(ctx, iso, c + 0.47, r + 0.24, top, 0.24, 0.25, 3.2, ['#eee0bf', '#a5825c', '#725238']);
  const pot = iso.pt(c + 0.59, r + 0.36, top + 3.2);
  pxLine(ctx, pot.x, pot.y, pot.x, pot.y - 5, '#639055');
  pxLine(ctx, pot.x, pot.y - 2, pot.x - 2, pot.y - 4, '#80a967');
  ctx.fillStyle = '#dc6255';
  ctx.fillRect(pot.x - 1, pot.y - 6, 3, 2);
  ctx.fillStyle = '#ffc384';
  ctx.fillRect(pot.x, pot.y - 6, 1, 1);
}
