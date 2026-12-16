import { describe, expect, it } from 'vitest';
import { drawFurniture } from '../client/renderer/furnitureRenderer.ts';
import { createRoomIso, createRotatedIso, drawIsoLayers } from '../client/renderer/isometric.ts';
import { generateProjectTheme } from '../client/simulation/seed.ts';
import { furnitureDimensions, type FurnitureFacing } from '../shared/furnitureCatalog.ts';
import type { FurnitureKind } from '../shared/layoutSchema.ts';

const iso = createRoomIso();
const theme = generateProjectTheme('rotation');

// Keep the final color at each pixel so a correctly occluded detail does not count as visible.
function renderPixels(kind: FurnitureKind, facing: FurnitureFacing) {
  const pixels = new Map<string, string>();
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (let i = x; i < x + w; i++) {
        for (let j = y; j < y + h; j++) pixels.set(i + ',' + j, this.fillStyle);
      }
    },
  };
  drawFurniture(ctx as CanvasRenderingContext2D, iso, {
    id: kind, kind, facing, col: 1, row: 5, ...furnitureDimensions(kind, facing),
  }, { theme, deskActive: true, tick: 360, qa: 'pass' });
  return pixels;
}

function visibleColors(kind: FurnitureKind, facing: FurnitureFacing) {
  return new Set(renderPixels(kind, facing).values());
}

describe.each(['south', 'west', 'north', 'east'] as const)('%s-facing furniture', facing => {
  const frontVisible = facing === 'south' || facing === 'east';

  it('paints parts from far to near on both local axes', () => {
    const rotated = createRotatedIso(iso, 0, 0, 3, 2, facing);
    for (const axis of ['col', 'row'] as const) {
      const depths: number[] = [];
      drawIsoLayers(rotated, axis,
        () => depths.push(rotated.pt(0, 0).y),
        () => depths.push(axis === 'col' ? rotated.pt(1, 0).y : rotated.pt(0, 1).y),
      );
      expect(depths[0]).toBeLessThan(depths[1]!);
    }
  });

  it('keeps code on the front of the developer and QA monitors', () => {
    for (const kind of ['desk', 'qa_bench'] as const) {
      expect(visibleColors(kind, facing).has('#2dd4bf')).toBe(frontVisible);
    }
  });

  it('shows only the facing side of the planning laptop and folder', () => {
    const pixels = renderPixels('planning_table', facing);
    const colors = new Set(pixels.values());
    expect(colors.has('#38bdf8')).toBe(frontVisible);
    expect(colors.has('#bae6fd')).toBe(frontVisible);

    // Sample the middle of the near cover, where the farther cover must not show through.
    const rotated = createRotatedIso(iso, 0, 0, 4, 2, facing);
    const cover = rotated.pt(3.44, frontVisible ? 0.78 : 0.42, 12);
    const expected = { south: '#facc15', west: '#92400e', north: '#d97706', east: '#d97706' };
    expect(pixels.get(cover.x + ',' + cover.y)).toBe(expected[facing]);
  });

  it('hides the guest screen, tower light and printer light from behind', () => {
    const colors = visibleColors('drawer_desk', facing);
    for (const detail of ['#28a9e0', '#4ade80', '#ef4444']) {
      expect(colors.has(detail)).toBe(frontVisible);
    }
  });

  it('occludes the brew lights and the coffee inside the machine without hiding loose mugs', () => {
    const colors = visibleColors('coffee_bar', facing);
    expect(colors.has('#38bdf8')).toBe(frontVisible);
    expect(colors.has('#78350f')).toBe(frontVisible);
    expect(colors.has('#92400e')).toBe(true);
  });
});
