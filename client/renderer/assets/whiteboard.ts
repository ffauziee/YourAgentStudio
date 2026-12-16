import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export function drawWallWhiteboard(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  wc: number,
): void {
  const w = 3.1;
  const z0 = 21;
  const z1 = 42;
  const wp = (u: number, z: number) => iso.pt(wc + u, 0, z);
  const fp = (u: number, z: number) => iso.pt(wc + u, 0.14, z);

  // Soft wall drop shadow behind board and deeper shadow beneath marker tray
  pxPoly(
    ctx,
    [wp(0.08, z0 - 1.4), wp(w + 0.14, z0 - 1.4), wp(w + 0.14, z1 - 0.8), wp(0.08, z1 - 0.8)],
    'rgba(8,8,14,0.34)',
  );

  // 2.5D extruded brushed-aluminum whiteboard frame
  pxIsoPrism(ctx, iso, wc, 0, z0, w, 0.14, z1 - z0, ['#cbd5e1', '#94a3b8', '#475569']);
  const rimA = iso.pt(wc + 0.05, 0.12, z1);
  const rimB = iso.pt(wc + w - 0.05, 0.12, z1);
  pxLine(ctx, rimA.x, rimA.y, rimB.x, rimB.y, '#f1f5f9');

  // Bright ceramic dry-erase writing surface
  const bL = 0.14;
  const bR = w - 0.14;
  const bB = z0 + 1.6;
  const bT = z1 - 1.5;
  pxPoly(ctx, [fp(bL, bB), fp(bR, bB), fp(bR, bT), fp(bL, bT)], '#f1f5f9', '#64748b');

  // Subtle recessed shadow along top edge of enamel surface
  const shA = fp(bL + 0.04, bT - 0.4);
  const shB = fp(bR - 0.04, bT - 0.4);
  pxLine(ctx, shA.x, shA.y, shB.x, shB.y, '#cbd5e1');

  // Dark corner mounting caps
  for (const [cu, cz] of [[0.04, z1 - 0.6], [w - 0.1, z1 - 0.6], [0.04, z0 + 0.4], [w - 0.1, z0 + 0.4]] as const) {
    const cp = fp(cu, cz);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cp.x, cp.y, 2, 2);
  }

  if (wc < 3) {
    // Left planning board: 3-column Kanban Sprint Board with realistic sticky notes
    const hdrA = fp(bL + 0.1, bT - 3.2);
    const hdrB = fp(bR - 0.1, bT - 3.2);
    pxLine(ctx, hdrA.x, hdrA.y, hdrB.x, hdrB.y, '#94a3b8');

    // Column dividers (TO DO | IN PROGRESS | DONE)
    for (const divU of [bL + (bR - bL) / 3, bL + ((bR - bL) * 2) / 3]) {
      const top = fp(divU, bT - 1.2);
      const bot = fp(divU, bB + 1.0);
      pxLine(ctx, top.x, top.y, bot.x, bot.y, '#cbd5e1');
    }

    // Colored header marker strokes per column
    const headers: ReadonlyArray<readonly [number, string]> = [
      [0.28, '#ef4444'],
      [1.22, '#0284c7'],
      [2.16, '#16a34a'],
    ];
    for (const [hu, col] of headers) {
      const hA = fp(hu, bT - 2.2);
      const hB = fp(hu + 0.52, bT - 2.2);
      pxLine(ctx, hA.x, hA.y, hB.x, hB.y, col);
    }

    // Sticky notes with cast shadow & micro-text strokes
    const notes: ReadonlyArray<readonly [number, number, string, string]> = [
      [0.24, 32.8, '#fde047', '#a16207'],
      [0.26, 27.2, '#fda4af', '#be123c'],
      [1.18, 33.4, '#7dd3fc', '#0369a1'],
      [1.22, 28.0, '#c4b5fd', '#5b21b6'],
      [2.14, 33.0, '#6ee7b7', '#047857'],
      [2.16, 27.6, '#fde047', '#a16207'],
    ];
    for (const [nu, nz, fill, lineCol] of notes) {
      const nw = 0.64;
      const nh = 3.8;
      // Tiny drop shadow under sticky note
      pxPoly(
        ctx,
        [fp(nu + 0.04, nz - 0.4), fp(nu + nw + 0.04, nz - 0.4), fp(nu + nw + 0.04, nz + nh - 0.4), fp(nu + 0.04, nz + nh - 0.4)],
        'rgba(15,23,42,0.16)',
      );
      pxPoly(
        ctx,
        [fp(nu, nz), fp(nu + nw, nz), fp(nu + nw, nz + nh), fp(nu, nz + nh)],
        fill,
        lineCol,
      );
      const tA = fp(nu + 0.12, nz + 2.2);
      const tB = fp(nu + nw - 0.14, nz + 2.2);
      pxLine(ctx, tA.x, tA.y, tB.x, tB.y, lineCol);
    }
  } else {
    // Right planning board: System Architecture Flowchart & Sprint Checklist
    const drawNode = (u: number, z: number, nw: number, nh: number, fill: string, stroke: string) => {
      pxPoly(
        ctx,
        [fp(u, z), fp(u + nw, z), fp(u + nw, z + nh), fp(u, z + nh)],
        fill,
        stroke,
      );
      const lA = fp(u + 0.12, z + nh * 0.5);
      const lB = fp(u + nw - 0.12, z + nh * 0.5);
      pxLine(ctx, lA.x, lA.y, lB.x, lB.y, stroke);
    };

    // Architecture nodes (Client -> API -> DB)
    drawNode(0.28, 33.4, 0.72, 4.2, '#e0f2fe', '#0284c7');
    drawNode(1.24, 33.4, 0.72, 4.2, '#e0e7ff', '#4f46e5');
    drawNode(1.24, 26.2, 0.72, 4.2, '#dcfce7', '#15803d');
    drawNode(2.16, 29.8, 0.68, 4.0, '#fef3c7', '#d97706');

    // Dry-erase connector arrows between nodes
    const c1A = fp(1.0, 35.5);
    const c1B = fp(1.24, 35.5);
    pxLine(ctx, c1A.x, c1A.y, c1B.x, c1B.y, '#334155');
    const c2A = fp(1.6, 33.4);
    const c2B = fp(1.6, 30.4);
    pxLine(ctx, c2A.x, c2A.y, c2B.x, c2B.y, '#334155');
    const c3A = fp(1.96, 34.4);
    const c3B = fp(2.16, 32.2);
    pxLine(ctx, c3A.x, c3A.y, c3B.x, c3B.y, '#ef4444');
    const c4A = fp(1.96, 28.4);
    const c4B = fp(2.16, 30.8);
    pxLine(ctx, c4A.x, c4A.y, c4B.x, c4B.y, '#15803d');

    // Bottom-left mini dry-erase checklist bullets
    for (const [idx, cz] of [30.2, 28.0, 25.8].entries()) {
      const dot = fp(0.32, cz);
      ctx.fillStyle = idx < 2 ? '#16a34a' : '#ef4444';
      ctx.fillRect(dot.x, dot.y, 1, 1);
      const lnA = fp(0.46, cz);
      const lnB = fp(0.94, cz);
      pxLine(ctx, lnA.x, lnA.y, lnB.x, lnB.y, '#64748b');
    }
  }

  // Subtle diagonal dry-erase glass gloss reflection
  const glA = fp(bL + 0.16, bT - 6.0);
  const glB = fp(bL + 0.72, bT - 0.6);
  pxLine(ctx, glA.x, glA.y, glB.x, glB.y, 'rgba(255,255,255,0.65)');

  // 2.5D extruded aluminum marker tray projecting forward along the bottom
  pxIsoPrism(ctx, iso, wc + 0.28, 0.12, z0 - 0.4, w - 0.56, 0.24, 1.1, [
    '#e2e8f0',
    '#94a3b8',
    '#475569',
  ]);
  // Felt magnetic eraser block on left of tray
  pxIsoPrism(ctx, iso, wc + 0.46, 0.16, z0 + 0.7, 0.36, 0.16, 1.2, [
    '#334155',
    '#1e293b',
    '#0f172a',
  ]);
  // Dry-erase markers resting in tray (black, blue, red caps)
  const markers: ReadonlyArray<readonly [number, string]> = [
    [1.25, '#0f172a'],
    [1.75, '#0284c7'],
    [2.25, '#ef4444'],
  ];
  for (const [mu, capCol] of markers) {
    const mA = iso.pt(wc + mu, 0.25, z0 + 1.0);
    const mB = iso.pt(wc + mu + 0.28, 0.25, z0 + 1.0);
    pxLine(ctx, mA.x, mA.y, mB.x, mB.y, '#f8fafc');
    ctx.fillStyle = capCol;
    ctx.fillRect(mB.x, mB.y, 2, 1);
  }
}
