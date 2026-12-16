import type { IsoProjection } from './isometric.ts';
import type { AtmosphereTime } from './renderTypes.ts';
import { RENDER_SCALE } from './roomLayout.ts';

const views = {
  morning: ['#94d5f2', '#c2e7f6', '#eaf7ff', '#a8c5d9', '#82a6bf', '#eaf7ff'],
  sunset: ['#b887bc', '#fba481', '#ffe7ac', '#b37787', '#795e80', '#ffe7ac'],
  night: ['#162344', '#283860', '#485982', '#253558', '#14213d', '#ffd88a'],
} as const;

/** Paint inside the panes, leaving the window asset and its mullions intact. */
export function drawWindowView(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  row: number,
  width: number,
  time: AtmosphereTime,
  seed: number,
): void {
  const s = RENDER_SCALE;
  const [sky, haze, horizon, far, near, light] = views[time];
  const right = iso.pt(0, row + 0.25, 17);
  const left = iso.pt(0, row + width - 0.25, 17);
  const frames = [1, 2, 3].map(i => iso.pt(0, row + 0.25 + (width - 0.5) * i / 4).x);
  const zMax = 30 * s - 1;
  const mullionStep = 10 * s;
  for (let x = left.x + 1; x < right.x; x++) {
    if (frames.includes(x)) continue;
    const base = right.y + Math.round((right.x - x) * (left.y - right.y) / (right.x - left.x));
    const u = Math.floor(x / s) + seed % 91;
    const skyline = (9 + (Math.floor(u / 8) * 7) % 10) * s;
    const roof = (4 + (Math.floor(u / 11) * 5) % 9) * s;
    for (let z = 1; z < zMax; z++) {
      if (z % mullionStep === 0) continue;
      let color: string = z > 24 * s ? sky : z > 18 * s ? haze : horizon;
      if (z <= skyline) color = far;
      if (z <= roof) {
        const uz = Math.floor(z / s);
        const lit = u % 11 % 3 === 1 && uz % 3 === 0 && (u + uz) % 5 < 3;
        color = lit ? light : near;
      } else if (z > skyline && time === 'night' && (x * 13 + z * 7) % (113 * s) === 0) {
        color = '#e0f2fe';
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, base - z, 1, 1);
    }
  }
}
