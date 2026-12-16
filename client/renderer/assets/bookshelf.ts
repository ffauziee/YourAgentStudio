import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval, pxPoly } from '../pixelArt.ts';

export function drawIsoBookshelf(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  h: number,
): void {
  const dc = Math.max(2.0, w);
  const dr = Math.min(0.7, h);
  const height = 22;
  pxPoly(
    ctx,
    [
      iso.pt(c - 0.06, r - 0.06),
      iso.pt(c + dc + 0.1, r - 0.06),
      iso.pt(c + dc + 0.1, r + dr + 0.12),
      iso.pt(c - 0.06, r + dr + 0.12),
    ],
    'rgba(8,8,14,0.44)',
  );
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, height, ['#bd8758', '#875734', '#5c3921']);
  const thA = iso.pt(c + 0.08, r + 0.08, height);
  const thB = iso.pt(c + dc - 0.08, r + 0.08, height);
  pxLine(ctx, thA.x, thA.y, thB.x, thB.y, '#d6a172');

  const shelfPalettes = [
    ['#2dd4bf', '#818cf8', '#f59e0b', '#fb7185', '#38bdf8', '#e2e8f0', '#2dd4bf'],
    ['#38bdf8', '#fb7185', '#e2e8f0', '#2dd4bf', '#f59e0b', '#818cf8', '#fb7185'],
    ['#f59e0b', '#2dd4bf', '#818cf8', '#e2e8f0', '#38bdf8', '#fb7185', '#f59e0b'],
  ];
  const bookHeights = [
    [4.4, 3.8, 4.6, 3.4, 4.2, 4.6, 3.6],
    [4.2, 4.6, 3.5, 4.4, 3.9, 4.5, 3.8],
    [4.5, 3.7, 4.3, 4.6, 3.6, 4.2, 4.4],
  ];
  const bayZ = [2.2, 8.8, 15.4];
  const bayH = 5.2;
  const bookStep = (dc - 0.42) / 7;

  if (!iso.frontFaceHidden) {
    for (let sIdx = 0; sIdx < 3; sIdx += 1) {
      const bz = bayZ[sIdx]!;
      pxPoly(
        ctx,
        [
          iso.pt(c + 0.14, r + dr, bz),
          iso.pt(c + dc - 0.14, r + dr, bz),
          iso.pt(c + dc - 0.14, r + dr, bz + bayH),
          iso.pt(c + 0.14, r + dr, bz + bayH),
        ],
        '#221712',
        INK,
      );
      const cols = shelfPalettes[sIdx]!;
      const hts = bookHeights[sIdx]!;
      for (let bi = 0; bi < 7; bi += 1) {
        const bc0 = c + 0.2 + bi * bookStep;
        const bc1 = bc0 + bookStep * 0.8;
        const bh = hts[bi]!;
        pxPoly(
          ctx,
          [
            iso.pt(bc0, r + dr, bz + 0.5),
            iso.pt(bc1, r + dr, bz + 0.5),
            iso.pt(bc1, r + dr, bz + 0.5 + bh),
            iso.pt(bc0, r + dr, bz + 0.5 + bh),
          ],
          cols[bi]!,
          INK,
        );
      }
    }
  }
  // Mini succulent & trophy on top
  pxIsoPrism(ctx, iso, c + 0.28, r + 0.18, height, 0.28, 0.28, 2.2, [
    '#4a2e1b',
    '#d99a59',
    '#9e6731',
  ]);
  const sp = iso.pt(c + 0.42, r + 0.32, height + 3.2);
  pxOval(ctx, sp.x, sp.y, 2, 2, '#6ac470', INK);
  pxIsoPrism(ctx, iso, c + dc - 0.54, r + 0.2, height, 0.24, 0.24, 1.4, [
    '#78350f',
    '#451a03',
    '#290f02',
  ]);
  pxIsoPrism(ctx, iso, c + dc - 0.5, r + 0.24, height + 1.4, 0.16, 0.16, 3.0, [
    '#fef08a',
    '#facc15',
    '#ca8a04',
  ]);
}
