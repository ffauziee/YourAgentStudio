import { FURNITURE_CATALOG, rotateLocalPoint } from '../../shared/furnitureCatalog.ts';
import type { Floorplan } from '../../shared/layoutSchema.ts';
import { simTileToLocal, type IsoProjection } from './isometric.ts';
import { COFFEE_STEAM, GUEST_LAMP, LAVA_GLOW, NIGHT_LAMPS, QA_GLOW } from './roomLayout.ts';

interface EffectAnchor {
  id: string;
  col: number;
  row: number;
  height: number;
}

export function resolveLayoutEffects(floorplan: Floorplan, iso: IsoProjection) {
  const byId = new Map(floorplan.furniture.map(item => [item.id, item]));
  function project({ id, col, row, height }: EffectAnchor) {
    const item = byId.get(id);
    if (!item) return null;
    const base = FURNITURE_CATALOG[item.kind];
    const { u, v } = rotateLocalPoint(base.width, base.height, col, row, item.facing);
    const { dc, dr } = simTileToLocal(item.col + u, item.row + v);
    return iso.pt(dc, dr, height);
  }

  // Optional props may be removed and re-added with new IDs, or have several copies.
  const guestLamps = floorplan.furniture.filter(i => i.kind === 'drawer_desk')
    .map(({ id }) => ({ id, ...GUEST_LAMP }));
  return {
    steam: project(COFFEE_STEAM),
    lavaGlows: floorplan.furniture.filter(i => i.kind === 'lava_lamp')
      .map(({ id }) => project({ id, ...LAVA_GLOW })!),
    qa: project(QA_GLOW),
    lamps: [...NIGHT_LAMPS, ...guestLamps].flatMap(lamp => {
      const point = project(lamp);
      return point ? [{ ...point, id: lamp.id, tint: lamp.tint, scale: lamp.scale }] : [];
    }),
  };
}
