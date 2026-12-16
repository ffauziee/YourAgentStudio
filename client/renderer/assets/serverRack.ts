import type { QaLedState } from '../../simulation/studioSim.ts';
import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxPoly } from '../pixelArt.ts';

export function drawIsoServerRack(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  w: number,
  h: number,
  tick: number,
  qaState: QaLedState = 'neutral',
): void {
  const qaBeat = Math.floor(tick / 240) % 2;
  const qaSweep = Math.floor(tick / 160) % 5;
  const racks = Math.max(1, Math.min(2, Math.round(w)));
  for (let rackIdx = 0; rackIdx < racks; rackIdx += 1) {
    const rc = c + rackIdx * 1.05;
    pxPoly(
      ctx,
      [iso.pt(rc, r), iso.pt(rc + 0.95, r), iso.pt(rc + 0.95, r + Math.min(1.1, h)), iso.pt(rc, r + Math.min(1.1, h))],
      'rgba(8,8,14,0.44)',
    );
    pxIsoPrism(ctx, iso, rc, r, 0, 0.92, Math.min(1.1, h), 27, [
      '#475569',
      '#334155',
      '#1e2533',
    ]);
    if (!iso.frontFaceHidden) {
      for (let rowIdx = 0; rowIdx < 5; rowIdx += 1) {
        const lv = 5 + rowIdx * 4;
        const lp = iso.pt(rc + 0.24, r + Math.min(1.1, h), lv);
        let ledCol = '#4ade80';
        if (qaState === 'running') {
          const activeRow = (qaSweep + rackIdx * 2) % 5;
          ledCol =
            rowIdx === activeRow
              ? '#fde047'
              : rowIdx === (activeRow + 4) % 5
                ? '#38bdf8'
                : '#334155';
        } else if (qaState === 'fail') {
          ledCol = (rowIdx + rackIdx + qaBeat) % 2 === 0 ? '#f87171' : '#7f1d1d';
        } else {
          ledCol = rowIdx === 3 && (qaBeat + rackIdx) % 2 === 0 ? '#38bdf8' : '#4ade80';
        }
        ctx.fillStyle = ledCol;
        ctx.fillRect(lp.x, lp.y, 2, 1);
      }
    }
  }
}
