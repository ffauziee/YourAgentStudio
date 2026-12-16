import type { IsoProjection } from '../isometric.ts';
import { INK, pxIsoPrism, pxLine, pxOval } from '../pixelArt.ts';

export type ChairFacing = 'south' | 'north' | 'west' | 'east';

const CORAL_SEAT: [string, string, string] = ['#ffb085', '#ef6e57', '#c2463d'];
const CORAL_BACK: [string, string, string] = ['#ffc891', '#f37a5e', '#c94c41'];
const CORAL_ARM: [string, string, string] = ['#ffd494', '#e86852', '#b94139'];
const BASE_METAL: [string, string, string] = ['#9fb0c2', '#6e7e91', '#485566'];

function drawCasterBase(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  cx: number,
  cy: number,
): void {
  const center = iso.pt(cx, cy, 0);
  pxOval(ctx, center.x, center.y + 1, 7, 3, 'rgba(8,8,14,0.42)');

  const legs: ReadonlyArray<readonly [number, number]> = [
    [cx - 0.34, cy - 0.12],
    [cx + 0.34, cy - 0.12],
    [cx - 0.28, cy + 0.3],
    [cx + 0.3, cy + 0.28],
    [cx, cy - 0.34],
  ];
  for (const [lx, ly] of legs) {
    const tip = iso.pt(lx, ly, 0);
    pxLine(ctx, center.x, center.y - 1, tip.x, tip.y, '#5b6b7d');
    ctx.fillStyle = INK;
    ctx.fillRect(tip.x - 1, tip.y - 1, 2, 2);
  }
  pxIsoPrism(ctx, iso, cx - 0.08, cy - 0.08, 0, 0.16, 0.16, 4.6, BASE_METAL);
}

export function drawCoralSwivelChairSeat(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  facing: ChairFacing = 'south',
): void {
  const cx = c + 0.45;
  const cy = r + 0.45;
  drawCasterBase(ctx, iso, cx, cy);

  // Rounded cushioned coral seat
  pxIsoPrism(ctx, iso, c + 0.08, r + 0.1, 4.6, 0.74, 0.7, 2.5, CORAL_SEAT);
  const hlA = iso.pt(c + 0.16, r + 0.18, 7.1);
  const hlB = iso.pt(c + 0.72, r + 0.18, 7.1);
  pxLine(ctx, hlA.x, hlA.y, hlB.x, hlB.y, '#ffe0a8');

  // Armrests oriented along the facing axis
  if (facing === 'south' || facing === 'north') {
    pxIsoPrism(ctx, iso, c + 0.04, r + 0.22, 6.8, 0.13, 0.46, 2.8, CORAL_ARM);
    pxIsoPrism(ctx, iso, c + 0.73, r + 0.22, 6.8, 0.13, 0.46, 2.8, CORAL_ARM);
  } else {
    pxIsoPrism(ctx, iso, c + 0.22, r + 0.06, 6.8, 0.46, 0.13, 2.8, CORAL_ARM);
    pxIsoPrism(ctx, iso, c + 0.22, r + 0.71, 6.8, 0.46, 0.13, 2.8, CORAL_ARM);
  }
}

export function drawCoralSwivelChairBack(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  facing: ChairFacing = 'south',
): void {
  if (facing === 'north') {
    // Backrest at front (+r), chair faces into the desk (-r)
    pxIsoPrism(ctx, iso, c + 0.1, r + 0.64, 6.8, 0.7, 0.17, 8.6, CORAL_BACK);
    const tA = iso.pt(c + 0.16, r + 0.68, 15.4);
    const tB = iso.pt(c + 0.74, r + 0.68, 15.4);
    pxLine(ctx, tA.x, tA.y, tB.x, tB.y, '#ffe2a8');
  } else if (facing === 'south') {
    // Backrest at back (-r), chair faces viewer (+r)
    pxIsoPrism(ctx, iso, c + 0.1, r + 0.08, 6.8, 0.7, 0.17, 8.6, CORAL_BACK);
    const tA = iso.pt(c + 0.16, r + 0.14, 15.4);
    const tB = iso.pt(c + 0.74, r + 0.14, 15.4);
    pxLine(ctx, tA.x, tA.y, tB.x, tB.y, '#ffe2a8');
  } else if (facing === 'east') {
    // Backrest on left (-c), chair faces right (+c)
    pxIsoPrism(ctx, iso, c + 0.08, r + 0.12, 6.8, 0.17, 0.66, 8.6, CORAL_BACK);
    const tA = iso.pt(c + 0.14, r + 0.18, 15.4);
    const tB = iso.pt(c + 0.14, r + 0.72, 15.4);
    pxLine(ctx, tA.x, tA.y, tB.x, tB.y, '#ffe2a8');
  } else {
    // 'west': Backrest on right (+c), chair faces left (-c)
    pxIsoPrism(ctx, iso, c + 0.65, r + 0.12, 6.8, 0.17, 0.66, 8.6, CORAL_BACK);
    const tA = iso.pt(c + 0.7, r + 0.18, 15.4);
    const tB = iso.pt(c + 0.7, r + 0.72, 15.4);
    pxLine(ctx, tA.x, tA.y, tB.x, tB.y, '#ffe2a8');
  }
}

export function drawCoralSwivelChair(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  facing: ChairFacing = 'south',
): void {
  // Draw back before seat when backrest is behind the seat in isometric depth
  if (facing === 'south' || facing === 'east') {
    drawCoralSwivelChairBack(ctx, iso, c, r, facing);
    drawCoralSwivelChairSeat(ctx, iso, c, r, facing);
  } else {
    drawCoralSwivelChairSeat(ctx, iso, c, r, facing);
    drawCoralSwivelChairBack(ctx, iso, c, r, facing);
  }
}
