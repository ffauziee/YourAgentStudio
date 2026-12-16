import { INK } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

export function drawBubbleIso(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: string,
  tick: number,
): void {
  const s = RENDER_SCALE;
  const beat = Math.floor(tick / 260) % 2;
  const bx = Math.round(x);
  const by = Math.round(y - (25 + (beat ? 1 : 0)) * s);
  const rect = (dx: number, dy: number, w: number, h: number) =>
    ctx.fillRect(bx + dx * s, by + dy * s, w * s, h * s);

  if (kind === 'wait') {
    ctx.fillStyle = INK;
    rect(-4, -5, 9, 8);
    ctx.fillStyle = beat ? '#fbbf24' : '#f59e0b';
    rect(-3, -4, 7, 6);
    ctx.fillStyle = INK;
    rect(0, -3, 1, 3);
    rect(0, 1, 1, 1);
    return;
  }

  if (kind === 'failure') {
    ctx.fillStyle = INK;
    rect(-4, -4, 9, 7);
    ctx.fillStyle = beat ? '#ef4444' : '#b91c1c';
    rect(-3, -3, 7, 5);
    ctx.fillStyle = '#ffffff';
    rect(-1, -2, 1, 1);
    rect(1, -2, 1, 1);
    rect(0, -1, 1, 1);
    rect(-1, 0, 1, 1);
    rect(1, 0, 1, 1);
    return;
  }

  if (kind === 'success') {
    ctx.fillStyle = INK;
    rect(-4, -4, 9, 7);
    ctx.fillStyle = '#22c55e';
    rect(-3, -3, 7, 5);
    ctx.fillStyle = '#ffffff';
    rect(-2, -1, 1, 1);
    rect(-1, 0, 1, 1);
    rect(0, -1, 1, 1);
    rect(1, -2, 1, 1);
    return;
  }

  if (kind === 'pet') {
    ctx.fillStyle = '#fb7185';
    rect(-1, -2, 1, 1);
    rect(1, -2, 1, 1);
    rect(-1, -1, 3, 1);
    rect(0, 0, 1, 1);
    return;
  }

  // Classic white pixel speech bubble for chat / think / plan / coffee / qa
  ctx.fillStyle = INK;
  rect(-5, -4, 11, 7);
  ctx.fillStyle = '#f8fafc';
  rect(-4, -3, 9, 5);
  ctx.fillStyle = INK;
  rect(-1, 3, 2, 1);

  if (kind === 'coffee') {
    ctx.fillStyle = '#92400e';
    rect(-2, -2, 4, 3);
  } else if (kind === 'water') {
    ctx.fillStyle = '#0ea5e9';
    rect(0, -2, 1, 1);
    rect(-1, -1, 3, 2);
    ctx.fillStyle = '#bae6fd';
    rect(0, -1, 1, 1);
  } else if (kind === 'eat') {
    // Pixel onigiri / snack icon
    ctx.fillStyle = '#f59e0b';
    rect(-2, 0, 5, 1);
    ctx.fillStyle = '#1e293b';
    rect(-1, -2, 3, 3);
    ctx.fillStyle = '#f8fafc';
    rect(-1, -2, 3, 2);
  } else if (kind === 'sleep') {
    // Crisp blue Zzz icon
    ctx.fillStyle = '#3b82f6';
    rect(-3, -2, 3, 1);
    rect(-2, -1, 1, 1);
    rect(-3, 0, 3, 1);
    ctx.fillStyle = '#60a5fa';
    rect(1, -2, 2, 1);
    rect(1, -1, 2, 1);
  } else if (kind === 'jump') {
    // Golden energetic star icon
    ctx.fillStyle = '#f59e0b';
    rect(0, -2, 1, 3);
    rect(-2, -1, 5, 1);
    ctx.fillStyle = '#fef08a';
    rect(0, -1, 1, 1);
  } else if (kind === 'print') {
    ctx.fillStyle = '#94a3b8';
    rect(-2, -2, 5, 3);
    ctx.fillStyle = '#0f172a';
    rect(-1, -2, 3, 1);
    rect(-1, 0, 2, 1);
  } else if (kind === 'book') {
    ctx.fillStyle = '#d97706';
    rect(-3, -2, 3, 3);
    ctx.fillStyle = '#6366f1';
    rect(0, -2, 3, 3);
    ctx.fillStyle = '#fef3c7';
    rect(-2, -1, 1, 1);
    rect(1, -1, 1, 1);
  } else if (kind === 'box') {
    ctx.fillStyle = '#b6894d';
    rect(-2, -2, 5, 3);
    ctx.fillStyle = '#ebd09d';
    rect(-2, -2, 5, 1);
    ctx.fillStyle = '#7c5629';
    rect(0, -1, 1, 2);
  } else if (kind === 'lava') {
    ctx.fillStyle = '#ec4899';
    rect(-1, -2, 2, 3);
    ctx.fillStyle = '#fbbf24';
    rect(0, -1, 2, 2);
    ctx.fillStyle = '#fde68a';
    rect(-2, -2, 1, 1);
  } else if (kind === 'qa') {
    ctx.fillStyle = '#0284c7';
    rect(-3, -2, 6, 2);
  } else {
    const dotN = (Math.floor(tick / 300) % 3) + 1;
    ctx.fillStyle = '#475569';
    for (let d = 0; d < dotN; d += 1) {
      rect(-3 + d * 3, -1, 1, 1);
    }
  }
}
