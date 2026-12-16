import type { IsoProjection } from '../isometric.ts';
import { pxIsoPrism, pxLine, pxPoly } from '../pixelArt.ts';

export type CardboardBoxVariant = 'medium' | 'large';

const BOX_LIGHT: [string, string, string] = ['#d8ae6e', '#b6894d', '#876030'];
const BOX_WARM: [string, string, string] = ['#cca060', '#a97d43', '#7c5629'];

interface BoxSpec {
  dc: number;
  dr: number;
  z: number;
  w: number;
  d: number;
  h: number;
  warm?: boolean;
  label?: boolean;
}

const MEDIUM_STACK: ReadonlyArray<BoxSpec> = [
  { dc: 0.18, dr: 0.04, z: 0, w: 0.72, d: 0.62, h: 7.5, warm: true },
  { dc: 0.28, dr: 0.1, z: 7.5, w: 0.52, d: 0.48, h: 5.5 },
  { dc: 0.0, dr: 0.42, z: 0, w: 0.68, d: 0.58, h: 7.2, label: true },
  { dc: 0.7, dr: 0.48, z: 0, w: 0.62, d: 0.56, h: 6.4, warm: true },
];

const LARGE_STACK: ReadonlyArray<BoxSpec> = [
  { dc: 0.12, dr: 0.02, z: 0, w: 0.78, d: 0.66, h: 8.0, warm: true },
  { dc: 0.92, dr: 0.06, z: 0, w: 0.68, d: 0.6, h: 7.4 },
  { dc: 0.24, dr: 0.08, z: 8.0, w: 0.58, d: 0.52, h: 6.2 },
  { dc: 0.96, dr: 0.12, z: 7.4, w: 0.52, d: 0.46, h: 5.0, warm: true },
  { dc: 0.04, dr: 0.64, z: 0, w: 0.74, d: 0.56, h: 6.6, label: true },
  { dc: 0.82, dr: 0.68, z: 0, w: 0.66, d: 0.54, h: 5.4, warm: true, label: true },
];

function drawSingleCardboardBox(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  spec: BoxSpec,
): void {
  const bx = c + spec.dc;
  const by = r + spec.dr;
  pxIsoPrism(
    ctx,
    iso,
    bx,
    by,
    spec.z,
    spec.w,
    spec.d,
    spec.h,
    spec.warm ? BOX_WARM : BOX_LIGHT,
  );

  // Top center packing tape strip
  const topZ = spec.z + spec.h;
  const tapeA = iso.pt(bx + 0.06, by + spec.d * 0.5, topZ);
  const tapeB = iso.pt(bx + spec.w - 0.06, by + spec.d * 0.5, topZ);
  pxLine(ctx, tapeA.x, tapeA.y, tapeB.x, tapeB.y, '#ebd09d');

  // Front flap seam line
  const flapA = iso.pt(bx + 0.06, by + spec.d, topZ - 1.8);
  const flapB = iso.pt(bx + spec.w - 0.06, by + spec.d, topZ - 1.8);
  pxLine(ctx, flapA.x, flapA.y, flapB.x, flapB.y, '#6d4b22');

  // Optional tiny white shipping label sticker
  if (spec.label) {
    const lp = iso.pt(bx + spec.w * 0.66, by + spec.d, spec.z + 2.4);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(lp.x, lp.y, 3, 2);
  }
}

export function drawCardboardBoxes(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  variant: CardboardBoxVariant = 'medium',
): void {
  const specs = variant === 'large' ? LARGE_STACK : MEDIUM_STACK;
  const shadowW = variant === 'large' ? 1.65 : 1.38;
  const shadowD = variant === 'large' ? 1.28 : 1.08;

  pxPoly(
    ctx,
    [
      iso.pt(c - 0.04, r - 0.02),
      iso.pt(c + shadowW, r - 0.02),
      iso.pt(c + shadowW, r + shadowD),
      iso.pt(c - 0.04, r + shadowD),
    ],
    'rgba(8,8,14,0.40)',
  );

  for (const spec of specs) {
    drawSingleCardboardBox(ctx, iso, c, r, spec);
  }
}
