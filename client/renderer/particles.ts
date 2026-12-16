import { Graphics } from 'pixi.js';
import { RENDER_SCALE } from './roomLayout.ts';

export type ParticleKind = 'confetti' | 'heart' | 'steam' | 'puff';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  color: number;
  size: number;
}

const CONFETTI_COLORS = [
  0x4ade80,
  0x22d3ee,
  0xfbbf24,
  0xf472b6,
  0xa78bfa,
  0xfef08a,
] as const;

export class ParticleSystem {
  private readonly particles: Particle[] = [];
  public readonly graphics = new Graphics();

  public spawnConfetti(worldX: number, worldY: number): void {
    const s = RENDER_SCALE;
    for (let i = 0; i < 20; i += 1) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = (35 + Math.random() * 65) * s;
      this.particles.push({
        kind: 'confetti',
        x: worldX + (Math.random() - 0.5) * 10 * s,
        y: worldY - 22 * s,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 15 * s,
        lifeMs: 0,
        maxLifeMs: 950 + Math.random() * 650,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
        size: 3 * s,
      });
    }
  }

  public spawnHearts(worldX: number, worldY: number): void {
    const s = RENDER_SCALE;
    for (let i = 0; i < 5; i += 1) {
      this.particles.push({
        kind: 'heart',
        x: worldX + (Math.random() - 0.5) * 18 * s,
        y: worldY - (18 + i * 3) * s,
        vx: (Math.random() - 0.5) * 14 * s,
        vy: (-24 - Math.random() * 14) * s,
        lifeMs: 0,
        maxLifeMs: 900 + Math.random() * 450,
        color: 0xfb7185,
        size: 2 * s,
      });
    }
  }

  public spawnPuff(worldX: number, worldY: number, color = 0xc4b5fd): void {
    const s = RENDER_SCALE;
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI * 2 * i) / 10;
      const speed = (16 + Math.random() * 20) * s;
      this.particles.push({
        kind: 'puff',
        x: worldX,
        y: worldY - 14 * s,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.6 - 8 * s,
        lifeMs: 0,
        maxLifeMs: 450 + Math.random() * 250,
        color,
        size: 3 * s,
      });
    }
  }

  public spawnCoffeeSteam(worldX: number, worldY: number): void {
    if (this.particles.length > 260) {
      return;
    }
    const s = RENDER_SCALE;
    this.particles.push({
      kind: 'steam',
      x: worldX + (Math.random() - 0.5) * 6 * s,
      y: worldY,
      vx: (Math.random() - 0.5) * 5 * s,
      vy: (-12 - Math.random() * 6) * s,
      lifeMs: 0,
      maxLifeMs: 1100 + Math.random() * 500,
      color: 0xfff8eb,
      size: 2.5 * s,
    });
  }

  public update(dtMs: number): boolean {
    if (!this.particles.length) return false;
    const dtSec = Math.min(dtMs, 100) / 1000;
    const g = this.graphics;
    g.clear();

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.lifeMs += dtMs;
      if (p.lifeMs >= p.maxLifeMs) {
        this.particles.splice(i, 1);
        continue;
      }

      if (p.kind === 'confetti') {
        p.vy += 120 * RENDER_SCALE * dtSec;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;

      const alpha = Math.max(0, 1 - p.lifeMs / p.maxLifeMs);
      const rx = Math.round(p.x);
      const ry = Math.round(p.y);

      if (p.kind === 'heart') {
        const s = p.size;
        g.rect(rx - s * 2, ry - s, s * 2, s * 2).fill({ color: p.color, alpha });
        g.rect(rx + s * 0.5, ry - s, s * 2, s * 2).fill({ color: p.color, alpha });
        g.rect(rx - s * 2, ry, s * 4.5, s * 1.5).fill({ color: p.color, alpha });
        g.rect(rx - s, ry + s * 1.5, s * 2.5, s).fill({ color: p.color, alpha });
      } else if (p.kind === 'steam') {
        g.rect(rx, ry, p.size, p.size).fill({ color: p.color, alpha: alpha * 0.45 });
      } else {
        g.rect(rx, ry, p.size, p.size).fill({ color: p.color, alpha });
      }
    }
    // Also redraw the frame that removes the final particle.
    return true;
  }

  public clear(): void {
    this.particles.length = 0;
    this.graphics.clear();
  }

  public destroy(): void {
    this.clear();
    this.graphics.destroy();
  }
}
