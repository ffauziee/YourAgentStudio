import { drawIsoLayers, type IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export const computerCursorVisible = (tick: number) => Math.floor(tick / 420) % 2 === 0;

export function drawPixelComputerIso(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active: boolean,
  tick: number,
): void {
  drawIsoLayers(iso, 'row',
    () => drawMonitor(ctx, iso, c, r, zTop, active, tick),
    () => drawInputs(ctx, iso, c, r, zTop),
  );
}

function drawMonitor(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  zTop: number,
  active: boolean,
  tick: number,
): void {
  // Metal stand & neck
  pxIsoPrism(ctx, iso, c + 0.34, r + 0.08, zTop, 0.44, 0.24, 1.0, [
    '#94a3b8',
    '#64748b',
    '#475569',
  ]);
  pxIsoPrism(ctx, iso, c + 0.5, r + 0.14, zTop + 1.0, 0.12, 0.12, 2.5, [
    '#cbd5e1',
    '#94a3b8',
    '#475569',
  ]);

  // 2.5D Widescreen Monitor Housing
  const mZ = zTop + 2.8;
  const mH = 9.0;
  pxIsoPrism(ctx, iso, c + 0.04, r + 0.1, mZ, 1.04, 0.14, mH, [
    '#475569',
    '#2b3445',
    '#1b2230',
  ]);

  if (iso.frontFaceHidden) return;

  // Angled 2:1 Illuminated Display Screen
  const s0 = iso.pt(c + 0.1, r + 0.24, mZ + 1.0);
  const s1 = iso.pt(c + 1.02, r + 0.24, mZ + 1.0);
  const s2 = iso.pt(c + 1.02, r + 0.24, mZ + mH - 1.0);
  const s3 = iso.pt(c + 0.1, r + 0.24, mZ + mH - 1.0);
  pxPoly(ctx, [s0, s1, s2, s3], active ? '#0f172a' : '#1e2430', INK);

  if (active) {
    const codeRows = [
      { f: 0.78, a: 0.16, b: 0.56, col: '#2dd4bf' },
      { f: 0.78, a: 0.62, b: 0.84, col: '#38bdf8' },
      { f: 0.58, a: 0.22, b: 0.74, col: '#a78bfa' },
      { f: 0.38, a: 0.16, b: 0.48, col: '#fbbf24' },
      { f: 0.38, a: 0.54, b: 0.9, col: '#2dd4bf' },
      { f: 0.18, a: 0.22, b: 0.64, col: '#38bdf8' },
    ];
    for (const cr of codeRows) {
      const yz = mZ + 1.2 + cr.f * (mH - 2.4);
      const pA = iso.pt(c + cr.a, r + 0.24, yz);
      const pB = iso.pt(c + cr.b, r + 0.24, yz);
      pxLine(ctx, pA.x, pA.y, pB.x, pB.y, cr.col);
    }
    if (computerCursorVisible(tick)) {
      const cur = iso.pt(c + 0.7, r + 0.24, mZ + 1.2 + 0.18 * (mH - 2.4));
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
  // 2.5D Mechanical Keyboard + Mousepad + Mouse
  pxIsoPrism(ctx, iso, c + 0.12, r + 0.42, zTop, 0.84, 0.28, 1.0, [
    '#64748b',
    '#334155',
    '#1e293b',
  ]);
  for (const kr of [0.49, 0.61]) {
    const kA = iso.pt(c + 0.18, r + kr, zTop + 1.0);
    const kB = iso.pt(c + 0.88, r + kr, zTop + 1.0);
    pxLine(ctx, kA.x, kA.y, kB.x, kB.y, '#cbd5e1');
  }
  pxPoly(
    ctx,
    [
      iso.pt(c + 1.04, r + 0.42, zTop),
      iso.pt(c + 1.32, r + 0.42, zTop),
      iso.pt(c + 1.32, r + 0.72, zTop),
      iso.pt(c + 1.04, r + 0.72, zTop),
    ],
    '#1e293b',
    '#0f172a',
  );
  pxIsoPrism(ctx, iso, c + 1.11, r + 0.48, zTop, 0.15, 0.18, 1.0, [
    '#cbd5e1',
    '#94a3b8',
    '#475569',
  ]);
}
