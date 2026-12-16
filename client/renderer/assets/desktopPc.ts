import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawDesktopPc(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active = true,
  tick = 0,
): void {
  const blink = Math.floor(tick / 420) % 2 === 0;
  drawIsoLayers(iso, 'row',
    () => drawIsoLayers(iso, 'col',
      () => drawTower(ctx, iso, c, r, zTop, active, blink),
      () => drawMonitor(ctx, iso, c, r, zTop, active, blink),
    ),
    () => drawInputs(ctx, iso, c, r, zTop),
  );
}

function drawTower(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active: boolean,
  blink: boolean,
): void {
  // Compact vertical PC tower on the left
  pxIsoPrism(ctx, iso, c + 0.02, r + 0.06, zTop, 0.34, 0.42, 7.6, [
    '#94a3b8',
    '#64748b',
    '#475569',
  ]);
  if (iso.frontFaceHidden) return;
  const driveA = iso.pt(c + 0.08, r + 0.48, zTop + 5.8);
  const driveB = iso.pt(c + 0.3, r + 0.48, zTop + 5.8);
  pxLine(ctx, driveA.x, driveA.y, driveB.x, driveB.y, '#1e293b');
  const bayA = iso.pt(c + 0.08, r + 0.48, zTop + 4.4);
  const bayB = iso.pt(c + 0.3, r + 0.48, zTop + 4.4);
  pxLine(ctx, bayA.x, bayA.y, bayB.x, bayB.y, '#334155');
  const led = iso.pt(c + 0.14, r + 0.48, zTop + 2.8);
  ctx.fillStyle = active ? (blink ? '#4ade80' : '#22c55e') : '#475569';
  ctx.fillRect(led.x, led.y, 2, 1);
}

function drawMonitor(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active: boolean,
  blink: boolean,
): void {
  // Monitor stand & neck
  pxIsoPrism(ctx, iso, c + 0.66, r + 0.12, zTop, 0.42, 0.24, 0.9, [
    '#94a3b8',
    '#64748b',
    '#334155',
  ]);
  pxIsoPrism(ctx, iso, c + 0.81, r + 0.18, zTop + 0.9, 0.12, 0.12, 2.0, [
    '#cbd5e1',
    '#64748b',
    '#334155',
  ]);

  // Monitor housing
  const mZ = zTop + 2.6;
  const mH = 7.4;
  pxIsoPrism(ctx, iso, c + 0.48, r + 0.1, mZ, 0.84, 0.18, mH, [
    '#64748b',
    '#334155',
    '#1e293b',
  ]);

  if (iso.frontFaceHidden) return;

  // Blue illuminated screen
  const s0 = iso.pt(c + 0.54, r + 0.28, mZ + 1.0);
  const s1 = iso.pt(c + 1.26, r + 0.28, mZ + 1.0);
  const s2 = iso.pt(c + 1.26, r + 0.28, mZ + mH - 1.0);
  const s3 = iso.pt(c + 0.54, r + 0.28, mZ + mH - 1.0);
  pxPoly(ctx, [s0, s1, s2, s3], active ? '#28a9e0' : '#1e293b', INK);

  if (active) {
    // Diagonal pixel screen highlight matching the blue CRT/LCD sheen
    const glintA = iso.pt(c + 0.62, r + 0.28, mZ + mH - 2.0);
    const glintB = iso.pt(c + 0.96, r + 0.28, mZ + mH - 2.0);
    pxLine(ctx, glintA.x, glintA.y, glintB.x, glintB.y, '#7dd3fc');
    const codeA = iso.pt(c + 0.62, r + 0.28, mZ + 3.2);
    const codeB = iso.pt(c + 1.14, r + 0.28, mZ + 3.2);
    pxLine(ctx, codeA.x, codeA.y, codeB.x, codeB.y, '#bae6fd');
    if (blink) {
      const cur = iso.pt(c + 0.66, r + 0.28, mZ + 1.9);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cur.x, cur.y, 1, 1);
    }
  }
}

function drawInputs(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
): void {
  // Keyboard in front of monitor
  pxIsoPrism(ctx, iso, c + 0.34, r + 0.54, zTop, 0.78, 0.26, 0.9, [
    '#94a3b8',
    '#64748b',
    '#334155',
  ]);
  for (const kr of [0.6, 0.71]) {
    const kA = iso.pt(c + 0.4, r + kr, zTop + 0.9);
    const kB = iso.pt(c + 1.06, r + kr, zTop + 0.9);
    pxLine(ctx, kA.x, kA.y, kB.x, kB.y, '#e2e8f0');
  }

  // Mouse + subtle cord
  const cordA = iso.pt(c + 1.24, r + 0.56, zTop + 0.4);
  const cordB = iso.pt(c + 1.18, r + 0.36, zTop + 0.4);
  pxLine(ctx, cordA.x, cordA.y, cordB.x, cordB.y, '#334155');
  pxIsoPrism(ctx, iso, c + 1.2, r + 0.56, zTop, 0.16, 0.2, 0.9, [
    '#cbd5e1',
    '#94a3b8',
    '#475569',
  ]);
}
