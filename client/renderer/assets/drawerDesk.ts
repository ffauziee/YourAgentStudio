import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawDrawerDesk(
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
  const d = depth - 0.48;
  const drawerWidth = w * 0.36;
  const front = r + d - 0.12;

  const panelStart = c + 0.16 + drawerWidth;
  const leg = c + w - 0.34;
  drawIsoLayers(iso, 'col',
    () => pxIsoPrism(ctx, iso, c + 0.16, r + 0.16, 0, drawerWidth, d - 0.28, 11,
      ['#d7c7b0', '#afa08b', '#786d61']),
    () => pxIsoPrism(ctx, iso, panelStart, r + 0.18, 6.6, leg - panelStart, 0.13, 4.4,
      ['#c5b6a1', '#9e907f', '#6b6057']),
    () => pxIsoPrism(ctx, iso, leg, r + 0.16, 0, 0.19, d - 0.28, 11,
      ['#dfd0bb', '#a99a87', '#786d61']),
  );

  if (!iso.frontFaceHidden) {
    const left = c + 0.23;
    const right = c + drawerWidth + 0.09;
    for (const z of [1.05, 4.1, 7.15]) {
      pxPoly(ctx, [
        iso.pt(left, front, z), iso.pt(right, front, z),
        iso.pt(right, front, z + 2.6), iso.pt(left, front, z + 2.6),
      ], '#c0b19b', '#64584e');
      const a = iso.pt(left + 0.2, front, z + 1.65);
      const b = iso.pt(right - 0.2, front, z + 1.65);
      pxLine(ctx, a.x, a.y, b.x, b.y, '#eee2ce');
    }
  }

  pxIsoPrism(ctx, iso, c, r, 11, w, d, 2.2, ['#f0e1c9', '#cebd9f', '#9b8d79']);
  const a = iso.pt(c + 0.14, r + d - 0.08, 13.2);
  const b = iso.pt(c + w - 0.14, r + d - 0.08, 13.2);
  pxLine(ctx, a.x, a.y, b.x, b.y, '#fff1d9');
}
