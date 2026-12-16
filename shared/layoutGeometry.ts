import { FURNITURE_CATALOG, furnitureDimensions, PARTITION_CATALOG } from './furnitureCatalog.ts';
import { deskSlot } from './interactionAnchors.ts';
import { coveredTiles } from './layoutGrid.ts';
import type { FurniturePlacement, PartitionPlacement } from './layoutSchema.ts';

export type Placement = FurniturePlacement | PartitionPlacement;

export function isPartition(item: Placement): item is PartitionPlacement {
  return Object.hasOwn(PARTITION_CATALOG, item.kind);
}

export function nameOf(item: Placement) {
  if (isPartition(item)) return PARTITION_CATALOG[item.kind].glass ? 'Glass partition' : 'Low partition';
  const name = FURNITURE_CATALOG[item.kind].name;
  return item.deskIndex === undefined ? name : name + ' ' + (item.deskIndex + 1);
}

export function footprints(item: Placement) {
  const { col, row } = item;
  if (isPartition(item)) {
    const { width, length } = PARTITION_CATALOG[item.kind];
    return [{ col, row, width, height: length }];
  }
  const { width, height } = furnitureDimensions(item.kind, item.facing);
  const parts = [{ col, row, width, height }];
  if (item.kind === 'desk') {
    const { seat } = deskSlot({ ...item, width, height });
    parts.push({ ...seat, width: 1, height: 1 });
  }
  return parts;
}

export function occupiedTiles(item: Placement) {
  return footprints(item).flatMap(coveredTiles);
}
