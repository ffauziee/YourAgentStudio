import type { IsoPoint, IsoProjection } from './isometric.ts';
import { RENDER_SCALE } from './roomLayout.ts';

export const INK = '#151120';

export function pxLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: string,
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  ctx.fillStyle = col;
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 2000; guard += 1) {
    ctx.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ix0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

export function pxPoly(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<IsoPoint>,
  fill: string | null,
  outline: string | null = null,
  dither = false,
): void {
  if (fill && pts.length >= 3) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const yStart = Math.floor(minY);
    const yEnd = Math.ceil(maxY);
    ctx.fillStyle = fill;
    const n = pts.length;
    for (let y = yStart; y <= yEnd; y += 1) {
      const xs: number[] = [];
      for (let i = 0; i < n; i += 1) {
        const a = pts[i]!;
        const b = pts[(i + 1) % n]!;
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
          xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
        }
      }
      xs.sort((u, v) => u - v);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.round(xs[i]!);
        const x1 = Math.round(xs[i + 1]!);
        if (x1 >= x0) {
          if (!dither) {
            ctx.fillRect(x0, y, x1 - x0 + 1, 1);
          } else {
            for (let x = x0; x <= x1; x += 1) {
              if (((x + y) & 1) === 0) ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }
    }
  }
  if (outline && pts.length >= 2) {
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      pxLine(ctx, a.x, a.y, b.x, b.y, outline);
    }
  }
}

export function pxOval(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string | null,
  stroke: string | null = null,
  scale = RENDER_SCALE,
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(1, Math.round(rx * scale));
  const iry = Math.max(1, Math.round(ry * scale));
  for (let dy = -iry; dy <= iry; dy += 1) {
    const span = Math.round(
      irx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (iry * iry + 0.01))),
    );
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
    }
    if (stroke) {
      ctx.fillStyle = stroke;
      ctx.fillRect(icx - span, icy + dy, 1, 1);
      ctx.fillRect(icx + span, icy + dy, 1, 1);
      if (Math.abs(dy) >= iry - 1) {
        ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
      }
    }
  }
}

export function pxIsoPrism(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  z: number,
  dc: number,
  dr: number,
  dz: number,
  cols: [string, string, string],
  outline: string | null = INK,
): void {
  const [topC, leftC, rightC] = cols;
  const b = [
    iso.pt(c, r, z),
    iso.pt(c + dc, r, z),
    iso.pt(c + dc, r + dr, z),
    iso.pt(c, r + dr, z),
  ] as const;
  const t = [
    iso.pt(c, r, z + dz),
    iso.pt(c + dc, r, z + dz),
    iso.pt(c + dc, r + dr, z + dz),
    iso.pt(c, r + dr, z + dz),
  ] as const;

  // Pick the frontmost bottom corner (largest screen y) so any 90/180/270° rotated
  // projection always renders its two camera-facing vertical walls cleanly.
  let frontIdx = 2;
  for (let i = 0; i < 4; i += 1) {
    if (b[i]!.y > b[frontIdx]!.y) frontIdx = i;
  }
  const prevIdx = (frontIdx + 3) % 4;
  const nextIdx = (frontIdx + 1) % 4;
  const leftIdx = b[prevIdx]!.x < b[nextIdx]!.x ? prevIdx : nextIdx;
  const rightIdx = leftIdx === prevIdx ? nextIdx : prevIdx;

  pxPoly(ctx, [b[leftIdx]!, b[frontIdx]!, t[frontIdx]!, t[leftIdx]!], leftC, outline);
  pxPoly(ctx, [b[rightIdx]!, b[frontIdx]!, t[frontIdx]!, t[rightIdx]!], rightC, outline);
  pxPoly(ctx, [t[0], t[1], t[2], t[3]], topC, outline);
}

export function blitPixelGrid(
  ctx: CanvasRenderingContext2D,
  rows: ReadonlyArray<string>,
  pal: Record<string, string>,
  x: number,
  y: number,
  px = 1,
  flipX = false,
  swayTopPx = 0,
): void {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const ox = Math.round(x - (w * px) / 2);
  const oy = Math.round(y - h * px);
  const denom = Math.max(1, h - 1);
  for (let r = 0; r < h; r += 1) {
    const line = rows[r]!;
    const rowShift =
      swayTopPx === 0 ? 0 : Math.round(swayTopPx * ((h - 1 - r) / denom));
    for (let c = 0; c < line.length; c += 1) {
      const ch = line[c]!;
      if (ch === '.' || ch === ' ') continue;
      const col = pal[ch];
      if (!col) continue;
      const dc = flipX ? w - 1 - c : c;
      ctx.fillStyle = col;
      ctx.fillRect(ox + dc * px + rowShift, oy + r * px, px, px);
    }
  }
}
