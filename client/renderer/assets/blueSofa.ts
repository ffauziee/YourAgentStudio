import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine } from '../pixelArt.ts';

export function drawBlueSofa(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  col: number,
  row: number,
  width: number,
  depth: number,
): void {
  const c = col + 0.1;
  const r = row + 0.16;
  const w = width - 0.2;
  const d = depth - 0.32;

  pxIsoPrism(ctx, iso, c, r, 0, w, d, 4.5, ['#294d8d', '#1b3566', '#12264d']);

  const drawBackrest = () => {
    pxIsoPrism(ctx, iso, c, r, 4.5, w, 0.36, 10, ['#578ded', '#295bb1', '#1d4387']);
    const cushionWidth = (w - 0.6) / 2;
    for (const offset of [0.28, 0.32 + cushionWidth]) {
      const start = c + offset;
      const left = iso.pt(start + 0.14, r + 0.36, 12.9);
      const right = iso.pt(start + cushionWidth - 0.12, r + 0.36, 12.9);
      pxLine(ctx, left.x, left.y, right.x, right.y, '#6494e7');
    }
  };
  const drawSeatAndArms = () => {
    const cushionWidth = (w - 0.6) / 2;
    for (const offset of [0.28, 0.32 + cushionWidth]) {
      const start = c + offset;
      pxIsoPrism(ctx, iso, start, r + 0.39, 4.5, cushionWidth, d - 0.44, 2.1, [
        '#4077d5', '#2656aa', '#1a4386',
      ]);
    }
    for (const start of [c, c + w - 0.27]) {
      pxIsoPrism(ctx, iso, start, r + 0.34, 4.5, 0.27, d - 0.34, 5, [
        '#4a81db', '#285aaa', '#1a3e7d',
      ]);
    }
    const pillowCol = c + 0.68;
    const pillowRow = r + 0.6;
    pxIsoPrism(ctx, iso, pillowCol, pillowRow, 6.6, 0.6, 0.46, 2.8, [
      '#ffc078', '#e68637', '#b85c26',
    ], '#6b3928');
    const seam = iso.pt(pillowCol + 0.18, pillowRow + 0.32, 9.4);
    const edge = iso.pt(pillowCol + 0.5, pillowRow + 0.32, 9.4);
    pxLine(ctx, seam.x, seam.y, edge.x, edge.y, '#ffe0a4');
  };

  if (iso.frontFaceHidden) {
    drawSeatAndArms();
    drawBackrest();
  } else {
    drawBackrest();
    drawSeatAndArms();
  }

  if (!iso.frontFaceHidden) {
    const baseStart = iso.pt(c + 0.2, r + d, 1.2);
    const baseEnd = iso.pt(c + w - 0.2, r + d, 1.2);
    pxLine(ctx, baseStart.x, baseStart.y, baseEnd.x, baseEnd.y, INK);
  }
}
