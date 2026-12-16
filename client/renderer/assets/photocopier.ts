import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const COPIER_LIGHT: [string, string, string] = ['#e2e8f0', '#cbd5e1', '#94a3b8'];
const COPIER_MID: [string, string, string] = ['#cbd5e1', '#94a3b8', '#64748b'];

export function drawPhotocopier(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  tick = 0,
): void {
  const dc = 1.32;
  const dr = 0.92;
  const front = r + dr;
  // Periodic scan cycle: active 2.4s every 6s
  const cycle = (tick / 1000 + c * 0.5) % 6.0;
  const scanning = tick > 0 && cycle < 2.4;
  const scanT = scanning ? (cycle < 1.2 ? cycle / 1.2 : (2.4 - cycle) / 1.2) : 0;

  // Ground shadow
  pxPoly(
    ctx,
    [
      iso.pt(c - 0.08, r - 0.04),
      iso.pt(c + dc + 0.24, r - 0.04),
      iso.pt(c + dc + 0.24, front + 0.1),
      iso.pt(c - 0.08, front + 0.1),
    ],
    'rgba(8,8,14,0.44)',
  );

  // Lower paper-drawer pedestal
  pxIsoPrism(ctx, iso, c, r, 0, dc, dr, 11.0, COPIER_MID);
  if (!iso.frontFaceHidden) {
    for (const z of [2.0, 6.2]) {
      pxPoly(
        ctx,
        [
          iso.pt(c + 0.1, front, z),
          iso.pt(c + dc - 0.1, front, z),
          iso.pt(c + dc - 0.1, front, z + 3.4),
          iso.pt(c + 0.1, front, z + 3.4),
        ],
        '#b8c4d0',
        '#475569',
      );
      const hA = iso.pt(c + dc * 0.35, front, z + 2.1);
      const hB = iso.pt(c + dc * 0.65, front, z + 2.1);
      pxLine(ctx, hA.x, hA.y, hB.x, hB.y, '#334155');
    }
  }

  // Side bypass paper tray extending on the right (+c)
  pxIsoPrism(ctx, iso, c + dc, r + 0.18, 7.6, 0.26, 0.52, 1.4, [
    '#f8fafc',
    '#cbd5e1',
    '#64748b',
  ]);

  // Mid recessed output cavity
  pxIsoPrism(ctx, iso, c + 0.04, r + 0.04, 11.0, dc - 0.08, dr - 0.08, 3.2, [
    '#475569',
    '#334155',
    '#1e293b',
  ]);
  // Fresh printed page gently sliding out during scan cycle
  if (!iso.frontFaceHidden) {
    const paperShift = scanning ? Math.sin(scanT * Math.PI) * 0.16 : 0;
    pxPoly(
      ctx,
      [
        iso.pt(c + 0.2 + paperShift, front - 0.04, 11.4),
        iso.pt(c + 0.78 + paperShift, front - 0.04, 11.4),
        iso.pt(c + 0.78 + paperShift, front - 0.04, 12.8),
        iso.pt(c + 0.2 + paperShift, front - 0.04, 12.8),
      ],
      '#f8fafc',
      '#64748b',
    );
  }

  // Upper scanner unit & lid
  pxIsoPrism(ctx, iso, c - 0.02, r - 0.02, 14.2, dc + 0.04, dr + 0.04, 3.8, COPIER_LIGHT);
  // Glowing green scanner bar travelling across the scanner seam when active
  if (scanning) {
    const beamC = c + 0.14 + scanT * (dc - 0.28);
    const beamA = iso.pt(beamC, r + 0.06, 17.9);
    const beamB = iso.pt(beamC, front - 0.04, 17.9);
    pxLine(ctx, beamA.x, beamA.y, beamB.x, beamB.y, '#86efac');
    const edgeGlow = iso.pt(beamC, front + 0.02, 17.7);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(edgeGlow.x, edgeGlow.y, 2, 1);
  }
  // Automatic document feeder (ADF) cover on top
  pxIsoPrism(ctx, iso, c + 0.08, r + 0.06, 18.0, dc - 0.28, dr - 0.24, 1.6, [
    '#f8fafc',
    '#cbd5e1',
    '#94a3b8',
  ]);

  // Front control panel strip with animated status LCD & pulsing start button
  if (!iso.frontFaceHidden) {
    pxPoly(
      ctx,
      [
        iso.pt(c + 0.14, front + 0.02, 15.0),
        iso.pt(c + dc - 0.14, front + 0.02, 15.0),
        iso.pt(c + dc - 0.14, front + 0.02, 17.2),
        iso.pt(c + 0.14, front + 0.02, 17.2),
      ],
      '#475569',
      INK,
    );
    const s = RENDER_SCALE;
    const lcd = iso.pt(c + 0.34, front + 0.02, 16.2);
    ctx.fillStyle = scanning ? '#7dd3fc' : '#38bdf8';
    ctx.fillRect(lcd.x, lcd.y, 4 * s, 2 * s);
    if (scanning) {
      const barW = (1 + Math.floor(scanT * 3)) * s;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(lcd.x, lcd.y, barW, s);
    }
    const btn = iso.pt(c + dc - 0.32, front + 0.02, 16.2);
    const ledOn = scanning ? Math.floor(tick / 220) % 2 === 0 : Math.floor(tick / 900) % 2 === 0;
    ctx.fillStyle = ledOn ? '#4ade80' : '#16a34a';
    ctx.fillRect(btn.x, btn.y, 2 * s, 2 * s);
  }
}
