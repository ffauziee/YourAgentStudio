import type { IsoProjection } from '../isometric.ts';
import { INK, blitPixelGrid, pxOval } from '../pixelArt.ts';
import type { AtmosphereTime } from '../renderTypes.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const SCONCE_GRID = [
  '...OOOOO...',
  '..OYYYYYO..',
  '.OYYyyyYYO.',
  '.OYYYYYYYO.',
  '.OAAaaaAAO.',
  '..OOOOOOO..',
  '....OBO....',
  '....OBO....',
  '...OOBOO...',
  '....OOO....',
];
const SCONCE_PAL: Record<string, string> = {
  O: INK,
  Y: '#fef08a',
  y: '#fffbeb',
  A: '#f59e0b',
  a: '#d97706',
  B: '#8c6239',
};

export function drawWallSconce(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  timeMode: AtmosphereTime,
  tick = 0,
): void {
  const p = iso.pt(c, r, 38);
  const flicker =
    tick > 0
      ? Math.sin(tick / 420 + c * 1.7 + r * 2.1) * 0.025 +
        Math.sin(tick / 190 + c * 0.9) * 0.015
      : 0;
  const outerAlpha = Math.max(0.05, (timeMode === 'night' ? 0.16 : 0.1) + flicker);
  const innerAlpha = Math.max(0.08, (timeMode === 'night' ? 0.22 : 0.14) + flicker * 1.3);
  const pulseRadius = tick > 0 && flicker > 0.018 ? 1 : 0;
  const s = RENDER_SCALE;
  pxOval(
    ctx,
    p.x,
    p.y - 3 * s,
    (timeMode === 'night' ? 16 : 11) + pulseRadius,
    (timeMode === 'night' ? 13 : 9) + pulseRadius,
    `rgba(253,224,71,${outerAlpha.toFixed(3)})`,
  );
  pxOval(
    ctx,
    p.x,
    p.y - 3 * s,
    timeMode === 'night' ? 9 : 6,
    timeMode === 'night' ? 8 : 5,
    `rgba(253,224,71,${innerAlpha.toFixed(3)})`,
  );
  blitPixelGrid(ctx, SCONCE_GRID, SCONCE_PAL, p.x, p.y + 4 * s, s);
}
