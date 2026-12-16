import type { QaLedState } from '../../simulation/studioSim.ts';
import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoQaBeacon(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  qaState: QaLedState,
  tick: number,
): void {
  const qaBeat = Math.floor(tick / 240) % 2;
  const bp = iso.pt(c + 0.45, r + 0.45, 0);
  pxOval(ctx, bp.x, bp.y + 1, 6, 3, 'rgba(8,8,14,0.42)');
  pxIsoPrism(ctx, iso, c + 0.1, r + 0.1, 0, 0.7, 0.7, 12, [
    '#64748b',
    '#475569',
    '#2b3445',
  ]);
  const orb = iso.pt(c + 0.45, r + 0.45, 15);
  const col =
    qaState === 'pass'
      ? '#4ade80'
      : qaState === 'fail'
        ? qaBeat
          ? '#f87171'
          : '#dc2626'
        : qaState === 'running'
          ? qaBeat
            ? '#fde047'
            : '#f59e0b'
          : '#94a3b8';
  const glowR =
    qaState === 'running'
      ? qaBeat
        ? 10
        : 6
      : qaState === 'fail'
        ? qaBeat
          ? 10
          : 5
        : qaState === 'pass'
          ? 7
          : 5;
  const glowCol =
    qaState === 'pass'
      ? 'rgba(74,222,128,0.22)'
      : qaState === 'fail'
        ? 'rgba(248,113,113,0.28)'
        : qaState === 'running'
          ? 'rgba(250,204,21,0.28)'
          : 'rgba(148,163,184,0.14)';
  const s = RENDER_SCALE;
  pxOval(ctx, orb.x, orb.y, glowR, Math.max(2, glowR - 1), glowCol);
  pxOval(ctx, orb.x, orb.y, 4, 4, col, INK);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(orb.x - s, orb.y - 2 * s, 2 * s, s);
}
