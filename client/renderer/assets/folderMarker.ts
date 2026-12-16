import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxIsoPrism, pxLine, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const ARROW_SPRITE = [
  '..OOO..',
  '..OCc..',
  '..OCc..',
  'OOOCcOO',
  'OCcCCcO',
  '.OCcCO.',
  '..OCO..',
  '...O...',
];

const ARROW_PAL: Record<string, string> = {
  O: INK,
  C: '#22d3ee',
  c: '#a5f3fc',
};

export function drawFolderMarker(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zBase = 0,
  tick = 0,
  showArrow = true,
): void {
  const cx = c + 0.44;
  const cy = r + 0.42;

  if (zBase <= 0.1) {
    const p0 = iso.pt(cx, cy, 0);
    pxOval(ctx, p0.x, p0.y + 1, 6, 3, 'rgba(8,8,14,0.38)');
  }

  const drawBack = () => {
    pxIsoPrism(ctx, iso, c + 0.1, r + 0.22, zBase, 0.68, 0.12, 3.6,
      ['#fbbf24', '#d97706', '#92400e']);
    pxIsoPrism(ctx, iso, c + 0.1, r + 0.22, zBase + 3.6, 0.34, 0.12, 1.1,
      ['#fde047', '#f59e0b', '#b45309']);
  };
  const drawSheets = () => pxIsoPrism(ctx, iso, c + 0.14, r + 0.34, zBase + 0.5, 0.6, 0.08, 3.1,
    ['#ffffff', '#e2e8f0', '#cbd5e1'], '#94a3b8');
  const drawFlap = () => {
    pxIsoPrism(ctx, iso, c + 0.1, r + 0.42, zBase, 0.68, 0.16, 3.2,
      ['#fde047', '#facc15', '#d97706']);
    const hlA = iso.pt(c + 0.16, r + 0.48, zBase + 3.2);
    const hlB = iso.pt(c + 0.72, r + 0.48, zBase + 3.2);
    pxLine(ctx, hlA.x, hlA.y, hlB.x, hlB.y, '#fef08a');
  };
  drawIsoLayers(iso, 'row', drawBack, drawSheets, drawFlap);

  if (showArrow) {
    // 4-step bouncing cyan indicator arrow matching the reference sequence
    const bobFrames = [0, 1, 2, 1] as const;
    const bob = bobFrames[Math.floor(tick / 220) % 4]!;
    const anchor = iso.pt(cx, cy, zBase + 8 + bob);
    blitPixelGrid(ctx, ARROW_SPRITE, ARROW_PAL, anchor.x, anchor.y, RENDER_SCALE);
  }
}
