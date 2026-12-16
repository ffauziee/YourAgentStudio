import { expect, it } from 'vitest';
import { drawInDepthOrder, feet, type Footprint } from '../client/renderer/depthOrder.ts';

it('draws walkers on the correct side of either end of a long counter or divider', () => {
  for (const vertical of [false, true]) {
    const result: string[] = [];
    const item = (name: string, bounds: Footprint) => ({
      bounds: vertical ? {
        col: bounds.row, row: bounds.col, width: bounds.height, height: bounds.width,
      } : bounds,
      draw: () => result.push(name),
    });
    drawInDepthOrder([
      item('front', feet(12, 16)),
      item('divider', { col: 12, row: 15, width: 6, height: 1 }),
      item('back', feet(17, 14)),
    ]);
    expect(result).toEqual(['back', 'divider', 'front']);
  }
});
