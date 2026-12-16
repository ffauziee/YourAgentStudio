import type { MonitorStyle } from '../../simulation/seed.ts';
import { drawPixelComputerIso } from './computer.ts';
import { WHITE_TABLE_SUPPORT, WHITE_TABLE_SURFACE } from './palette.ts';
import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawIsoDesk(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  _monitorStyle: MonitorStyle,
  active: boolean,
  tick: number,
): void {
  const dc = 2.25;
  const dr = 1.05;
  const p00 = iso.pt(c, r, 0);
  const p10 = iso.pt(c + dc, r, 0);
  const p11 = iso.pt(c + dc, r + dr, 0);
  const p01 = iso.pt(c, r + dr, 0);
  pxPoly(
    ctx,
    [
      { x: p00.x, y: p00.y + 1 },
      { x: p10.x + 1, y: p10.y + 1 },
      { x: p11.x, y: p11.y + 2 },
      { x: p01.x - 1, y: p01.y + 1 },
    ],
    'rgba(8,8,14,0.44)',
  );

  // Left and right three-drawer pedestals in a satin white finish.
  const drawPed = (pc: number, pr: number, pdc: number, pdr: number, h: number) => {
    pxIsoPrism(ctx, iso, pc, pr, 0, pdc, pdr, h, WHITE_TABLE_SUPPORT);
    if (!iso.frontFaceHidden) {
      for (const frac of [0.33, 0.66]) {
        const a = iso.pt(pc + 0.08, pr + pdr, h * frac);
        const b = iso.pt(pc + pdc - 0.08, pr + pdr, h * frac);
        pxLine(ctx, a.x, a.y, b.x, b.y, '#788594');
      }
      const s = RENDER_SCALE;
      for (const frac of [0.18, 0.5, 0.82]) {
        const hp = iso.pt(pc + pdc * 0.5, pr + pdr, h * frac);
        ctx.fillStyle = '#526074';
        ctx.fillRect(hp.x - s, hp.y, 3 * s, s);
      }
    }
  };
  drawPed(c + 0.06, r + 0.06, 0.56, 0.9, 8.5);
  drawPed(c + 1.62, r + 0.06, 0.56, 0.9, 8.5);

  // Beveled white worktop.
  pxIsoPrism(ctx, iso, c, r, 8.5, dc, dr, 2.2, WHITE_TABLE_SURFACE);
  const t00 = iso.pt(c, r, 10.7);
  const t10 = iso.pt(c + dc, r, 10.7);
  const t01 = iso.pt(c, r + dr, 10.7);
  pxLine(ctx, t00.x + 1, t00.y + 1, t10.x - 1, t10.y + 1, '#ffffff');
  pxLine(ctx, t00.x + 1, t00.y + 1, t01.x + 1, t01.y, '#edf2f6');

  drawIsoLayers(iso, 'col',
    () => pxIsoPrism(ctx, iso, c + 0.18, r + 0.58, 10.7, 0.18, 0.18, 2.5,
      ['#92400e', '#f8fafc', '#cbd5e1']),
    () => drawPixelComputerIso(ctx, iso, c + 0.52, r + 0.12, 10.7, active, tick),
    () => pxIsoPrism(ctx, iso, c + 1.9, r + 0.56, 10.7, 0.24, 0.24, 2.2,
      ['#fef08a', '#eab308', '#ca8a04']),
  );
}
