import type { IsoProjection } from '../isometric.ts';
import { INK, pxPoly } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

// Crisp 3x5 Pixel Bitmap Font projected onto 2:1 isometric carpets
const PX_FONT: Record<string, ReadonlyArray<string>> = {
  A: ['010', '101', '111', '101', '101'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  G: ['011', '100', '101', '101', '011'],
  I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'],
  N: ['101', '111', '111', '111', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['010', '101', '101', '011', '001'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
};

function drawIsoPixelWord(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  word: string,
  cCenter: number,
  rCenter: number,
  col: string,
): void {
  const s = RENDER_SCALE;
  ctx.fillStyle = col;
  const step = 4;
  const totalPx = word.length * step;
  const center = iso.pt(cCenter, rCenter);
  for (let idx = 0; idx < word.length; idx += 1) {
    const glyph = PX_FONT[word[idx]!];
    if (!glyph) continue;
    for (let gy = 0; gy < 5; gy += 1) {
      const rowStr = glyph[gy]!;
      for (let gx = 0; gx < 3; gx += 1) {
        if (rowStr[gx] !== '1') continue;
        const lx = idx * step + gx - totalPx / 2;
        const ly = gy - 2.5;
        const px = Math.round(center.x + (lx - ly) * s);
        const py = Math.round(center.y + ((lx + ly) * s) / 2);
        ctx.fillRect(px, py, s, s);
      }
    }
  }
}

export function drawZoneRug(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  dc: number,
  dr: number,
  bg: string,
  bd: string,
): void {
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + dc, r), iso.pt(c + dc, r + dr), iso.pt(c, r + dr)],
    bg,
    bd,
  );
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.25, r + 0.25),
      iso.pt(c + dc - 0.25, r + 0.25),
      iso.pt(c + dc - 0.25, r + dr - 0.25),
      iso.pt(c + 0.25, r + dr - 0.25),
    ],
    null,
    'rgba(255,255,255,0.08)',
  );
}

export function drawNamedCarpet(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  c: number,
  r: number,
  dc: number,
  dr: number,
  bg: string,
  bd: string,
  label: string,
): void {
  pxPoly(
    ctx,
    [iso.pt(c, r), iso.pt(c + dc, r), iso.pt(c + dc, r + dr), iso.pt(c, r + dr)],
    bd,
    INK,
  );
  pxPoly(
    ctx,
    [
      iso.pt(c + 0.16, r + 0.16),
      iso.pt(c + dc - 0.16, r + 0.16),
      iso.pt(c + dc - 0.16, r + dr - 0.16),
      iso.pt(c + 0.16, r + dr - 0.16),
    ],
    bg,
  );
  drawIsoPixelWord(ctx, iso, label, c + dc * 0.5, r + dr * 0.5, '#f1f5f9');
}
