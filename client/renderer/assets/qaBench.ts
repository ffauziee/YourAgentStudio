import type { QaLedState } from '../../simulation/studioSim.ts';
import { drawPixelComputerIso } from './computer.ts';
import { WHITE_TABLE_SUPPORT, WHITE_TABLE_SURFACE } from './palette.ts';
import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoQaBench(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  tick: number,
  qaState: QaLedState = 'neutral',
): void {
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + w, r), iso.pt(c + w, r + 1.05), iso.pt(c, r + 1.05)],
    'rgba(8,8,14,0.42)',
  );
  pxIsoPrism(ctx, iso, c + 0.08, r + 0.08, 0, 0.56, 0.88, 8.5, WHITE_TABLE_SUPPORT);
  pxIsoPrism(ctx, iso, c + w - 0.64, r + 0.08, 0, 0.56, 0.88, 8.5, WHITE_TABLE_SUPPORT);
  pxIsoPrism(ctx, iso, c, r, 8.5, w, 1.05, 2.2, WHITE_TABLE_SURFACE);
  drawIsoLayers(iso, 'col',
    () => drawPixelComputerIso(ctx, iso, c + 0.45, r + 0.1, 10.7, true, tick),
    () => {
      if (w >= 3.2) {
        drawPixelComputerIso(ctx, iso, c + 2.1, r + 0.1, 10.7, qaState !== 'neutral', tick + 210);
      }
    },
  );
  // Animated pixel test progress bar above QA bench when running!
  if (qaState === 'running') {
    const s = RENDER_SCALE;
    const tp = iso.pt(c + w * 0.5, r + 0.3, 27);
    const prog = (Math.floor(tick / 180) % 9) + 1;
    ctx.fillStyle = INK;
    ctx.fillRect(tp.x - 10 * s, tp.y - 3 * s, 21 * s, 5 * s);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tp.x - 9 * s, tp.y - 2 * s, 19 * s, 3 * s);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tp.x - 9 * s, tp.y - 2 * s, prog * 2 * s, 3 * s);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(tp.x - 9 * s, tp.y - 2 * s, prog * 2 * s, s);
  }
}
