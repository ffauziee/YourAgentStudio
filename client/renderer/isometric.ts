import { rotateLocalPoint, type FurnitureFacing } from '../../shared/furnitureCatalog.ts';
import { FLOOR_LEFT, FLOOR_TOP } from '../simulation/floorplan.ts';
import { ISO_ORIGIN_X, ISO_ORIGIN_Y, ISO_TILE_H, ISO_TILE_W, RENDER_SCALE } from './roomLayout.ts';

export interface IsoPoint {
  x: number;
  y: number;
}

export interface Camera extends IsoPoint {
  zoom: number;
}

/** Keep fractions until drop so grabbing the top of a tall sprite never shifts its base. */
export function screenToTile(
  point: IsoPoint, camera: Camera, iso: IsoProjection, offset: IsoPoint = { x: 0, y: 0 },
) {
  const x = ((point.x - camera.x) / camera.zoom - offset.x - iso.originX) / iso.tw;
  const y = ((point.y - camera.y) / camera.zoom - offset.y - iso.originY) / iso.th;
  return { col: FLOOR_LEFT + y + x, row: FLOOR_TOP + y - x };
}

export interface IsoProjection {
  readonly originX: number;
  readonly originY: number;
  readonly tw: number;
  readonly th: number;
  /** True when the item's local +r front face is rotated away from the camera (north/west). */
  readonly frontFaceHidden?: boolean;
  /** True when the item's local +c side is rotated away from the camera (north/east). */
  readonly rightFaceHidden?: boolean;
  pt(c: number, r: number, z?: number): IsoPoint;
}

export function createRoomIso(): IsoProjection {
  return {
    originX: ISO_ORIGIN_X,
    originY: ISO_ORIGIN_Y,
    tw: ISO_TILE_W,
    th: ISO_TILE_H,
    pt(c: number, r: number, z = 0): IsoPoint {
      return {
        x: Math.round(ISO_ORIGIN_X + (c - r) * (ISO_TILE_W / 2)),
        y: Math.round(ISO_ORIGIN_Y + (c + r) * (ISO_TILE_H / 2) - z * RENDER_SCALE),
      };
    },
  };
}

/** Rotate an asset's local coordinate space around its footprint origin (c0, r0). */
export function createRotatedIso(
  iso: IsoProjection,
  c0: number,
  r0: number,
  baseW: number,
  baseH: number,
  facing?: FurnitureFacing,
): IsoProjection {
  if (!facing || facing === 'south') {
    return iso;
  }
  const frontFaceHidden = facing === 'north' || facing === 'west';
  return {
    originX: iso.originX,
    originY: iso.originY,
    tw: iso.tw,
    th: iso.th,
    frontFaceHidden,
    rightFaceHidden: facing === 'north' || facing === 'east',
    pt(c: number, r: number, z = 0): IsoPoint {
      const { u, v } = rotateLocalPoint(baseW, baseH, c - c0, r - r0, facing);
      return iso.pt(c0 + u, r0 + v, z);
    },
  };
}

/** Parts are listed in increasing local column or row order. Paint the far end first. */
export function drawIsoLayers(iso: IsoProjection, axis: 'col' | 'row', ...parts: Array<() => void>): void {
  if (axis === 'col' ? iso.rightFaceHidden : iso.frontFaceHidden) parts.reverse();
  for (const draw of parts) draw();
}

/** Convert simulation tiles to local floor coordinates. */
export function simTileToLocal(col: number, row: number): { dc: number; dr: number } {
  return {
    dc: col - FLOOR_LEFT,
    dr: row - FLOOR_TOP,
  };
}
