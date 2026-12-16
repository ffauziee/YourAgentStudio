import { Texture, TextureStyle } from 'pixi.js';

TextureStyle.defaultOptions.scaleMode = 'nearest';

// Soft radial glow texture cache for WebGL lamp/beacon bloom
const glowCache = new Map<string, Texture>();

export function getGlowTexture(hex = 'rgba(255,255,255,0.85)'): Texture {
  const existing = glowCache.get(hex);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
  grad.addColorStop(0, hex);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  const tex = Texture.from(c);
  glowCache.set(hex, tex);
  return tex;
}
