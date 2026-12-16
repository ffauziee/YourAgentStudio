import { FURNITURE_CATALOG, type FurnitureFacing } from '../../shared/furnitureCatalog.ts';
import type { FurnitureRect, RoomPartition, TileCoord } from '../../shared/layoutSchema.ts';
import type { ProjectTheme } from '../simulation/seed.ts';
import type { QaLedState } from '../simulation/studioSim.ts';
import { createRotatedIso, drawIsoLayers, simTileToLocal, type IsoPoint, type IsoProjection } from './isometric.ts';
import {
  ISO_PALETTES,
  cafeSitterPoint,
  drawBeverageFridge,
  drawBinderCabinet,
  drawBlueSofa,
  drawBlueSwivelChair,
  drawBlueSwivelChairBack,
  drawBlueSwivelChairSeat,
  drawBonsaiPlant,
  drawCafeChair,
  drawCafeTable,
  drawCardboardBoxes,
  drawCoralSwivelChair,
  drawCoralSwivelChairBack,
  drawCoralSwivelChairSeat,
  drawDesktopPc,
  drawDesktopPrinter,
  drawDisplayCabinet,
  drawDrawerDesk,
  drawFireExtinguisher,
  drawFolderMarker,
  drawHalfWall,
  drawIsoBookshelf,
  drawIsoCatTree,
  drawIsoChairBack,
  drawIsoChairSeat,
  drawIsoCoffeeBar,
  drawIsoCoffeeTable,
  drawIsoCouch,
  drawIsoDesk,
  drawIsoLavaLamp,
  drawIsoPetBedBase,
  drawIsoPetBedFrontRim,
  drawIsoPetBowls,
  drawIsoPlanningTable,
  drawIsoPlant,
  drawIsoQaBeacon,
  drawIsoQaBench,
  drawIsoServerRack,
  drawIsoToyBasket,
  drawLaptop,
  drawPhotocopier,
  drawPottedCactus,
  drawPottedTree,
  drawWaterCooler,
  drawWoodCabinet,
} from './spriteAtlas.ts';

export interface FurnitureStyle {
  theme: ProjectTheme;
  tick?: number;
  qa?: QaLedState;
  deskActive?: boolean;
  eating?: boolean;
  playing?: boolean;
  drawPet?: (point: IsoPoint) => void;
  drawSitter?: (point: IsoPoint) => void;
}

// A catalog preview needs only an item, a projection and a theme. Live entities
// are inserted between the same sprite layers through optional callbacks.
export function drawFurniture(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  item: FurnitureRect,
  { theme, tick = 0, qa = 'neutral', deskActive = false, eating, playing, drawPet, drawSitter }: FurnitureStyle,
): void {
  const { dc: c, dr: r } = simTileToLocal(item.col, item.row);
  if (item.kind === 'whiteboard') {
    return; // Fixed wall art is rendered in the cached architecture layer.
  }
  if (item.kind === 'coral_chair') {
    const facing = item.facing ?? 'south';
    if (!drawSitter) {
      return drawCoralSwivelChair(ctx, iso, c + 0.05, r + 0.05, facing);
    }
    const seatPt = iso.pt(c + 0.5, r + 0.5, 4);
    if (facing === 'south' || facing === 'east') {
      drawCoralSwivelChairBack(ctx, iso, c + 0.05, r + 0.05, facing);
      drawCoralSwivelChairSeat(ctx, iso, c + 0.05, r + 0.05, facing);
      drawSitter(seatPt);
    } else {
      drawCoralSwivelChairSeat(ctx, iso, c + 0.05, r + 0.05, facing);
      drawSitter(seatPt);
      drawCoralSwivelChairBack(ctx, iso, c + 0.05, r + 0.05, facing);
    }
    return;
  }

  // Rotate local coordinates around (c, r) using unrotated base catalog dimensions.
  const base = FURNITURE_CATALOG[item.kind];
  const rIso = createRotatedIso(iso, c, r, base.width, base.height, item.facing);
  const bw = base.width;
  const bh = base.height;

  switch (item.kind) {
    case 'desk': {
      const decor = theme.desks[item.deskIndex ?? 0] ?? theme.desks[0]!;
      return drawIsoDesk(ctx, rIso, c + (bw - 2.25) / 2, r - 0.025, decor.monitorStyle, deskActive, tick);
    }
    case 'planning_table':
      drawIsoPlanningTable(ctx, rIso, c, r, bw, bh);
      return drawIsoLayers(rIso, 'col',
        () => drawLaptop(ctx, rIso, c + 0.3, r + 0.22, 10.5, true, tick),
        () => drawFolderMarker(ctx, rIso, c + 3, r + 0.2, 10.5, tick, false),
      );
    case 'qa_bench':
      return drawIsoQaBench(ctx, rIso, c, r, bw, tick, qa);
    case 'server_rack':
      return drawIsoServerRack(ctx, rIso, c, r, bw, bh, tick, qa);
    case 'qa_led_pillar':
      return drawIsoQaBeacon(ctx, rIso, c, r, qa, tick);
    case 'coffee_bar':
      return drawIsoCoffeeBar(ctx, rIso, c, r, bw, bh, tick);
    case 'couch':
      return drawIsoCouch(ctx, rIso, c, r, bw, bh, ISO_PALETTES[theme.palette.name].couch);
    case 'blue_sofa':
      return drawBlueSofa(ctx, rIso, c, r, bw, bh);
    case 'drawer_desk':
      drawDrawerDesk(ctx, rIso, c, r, bw, bh);
      return drawIsoLayers(rIso, 'col',
        () => drawDesktopPrinter(ctx, rIso, c + 0.24, r + 0.5, 13.2, tick),
        () => drawDesktopPc(ctx, rIso, c + 1.25, r + 0.4, 13.2, true, tick),
      );
    case 'cafe_table':
      return drawCafeTable(ctx, rIso, c, r);
    case 'cafe_chair':
      drawCafeChair(ctx, rIso, c, r);
      drawSitter?.(cafeSitterPoint(rIso, c, r));
      return;
    case 'binder_cabinet':
      return drawBinderCabinet(ctx, rIso, c + 0.1, r + 0.1, 1.8);
    case 'wood_cabinet':
      return drawWoodCabinet(ctx, rIso, c + 0.1, r + 0.1, 1.8);
    case 'beverage_fridge':
      return drawBeverageFridge(ctx, rIso, c + 0.2, r + 0.08, 1.48, 0.84, tick);
    case 'water_cooler':
      return drawWaterCooler(ctx, rIso, c + 0.1, r + 0.1, tick);
    case 'photocopier':
      return drawPhotocopier(ctx, rIso, c + 0.25, r, tick);
    case 'boxes':
      return drawCardboardBoxes(ctx, rIso, c + 0.12, r + 0.2, 'large');
    case 'extinguisher':
      return drawFireExtinguisher(ctx, rIso, c, r);
    case 'potted_tree':
      return drawPottedTree(ctx, rIso, c, r, tick);
    case 'bonsai':
      return drawBonsaiPlant(ctx, rIso, c, r, tick);
    case 'cactus':
      return drawPottedCactus(ctx, rIso, c, r, tick);
    case 'blue_swivel_chair': {
      if (!drawSitter) {
        return drawBlueSwivelChair(ctx, rIso, c, r);
      }
      const seatPt = iso.pt(c + 0.5, r + 0.5, 5);
      if (rIso.frontFaceHidden) {
        drawBlueSwivelChairBack(ctx, rIso, c, r);
        drawBlueSwivelChairSeat(ctx, rIso, c, r);
        drawSitter(seatPt);
      } else {
        drawBlueSwivelChairSeat(ctx, rIso, c, r);
        drawSitter(seatPt);
        drawBlueSwivelChairBack(ctx, rIso, c, r);
      }
      return;
    }
    case 'display_cabinet':
      return drawDisplayCabinet(ctx, rIso, c, r);
    case 'coffee_table':
      return drawIsoCoffeeTable(ctx, rIso, c, r, bw, bh);
    case 'bookshelf':
      return drawIsoBookshelf(ctx, rIso, c, r, bw, bh);
    case 'plant':
      return drawIsoPlant(ctx, rIso, c, r, tick);
    case 'lava_lamp':
      return drawIsoLavaLamp(ctx, rIso, c, r, theme.lavaLamp.liquidHex, tick);
    case 'cat_tree':
      drawIsoCatTree(ctx, rIso, c, r, tick, Boolean(drawPet));
      drawPet?.(rIso.pt(c + 0.85, r + 0.55, 19));
      return;
    case 'pet_bed': {
      const napping = Boolean(drawPet);
      drawIsoPetBedBase(ctx, rIso, c, r, tick, napping);
      drawPet?.(rIso.pt(c + 0.85, r + 0.5, 2.5));
      return drawIsoPetBedFrontRim(ctx, rIso, c, r, tick, napping);
    }
    case 'pet_bowls':
      return drawIsoPetBowls(ctx, rIso, c, r, tick, Boolean(eating));
    case 'pet_toys':
      return drawIsoToyBasket(ctx, rIso, c, r, tick, Boolean(playing));
  }
}

export function drawWorkstationChair(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  seat: TileCoord,
  color: number,
  drawSitter?: (point: IsoPoint) => void,
  facing?: FurnitureFacing,
): void {
  const { dc, dr } = simTileToLocal(seat.col, seat.row);
  const rIso = createRotatedIso(iso, dc, dr, 1, 1, facing);
  if (rIso.frontFaceHidden) {
    drawIsoChairBack(ctx, rIso, dc + 0.05, dr + 0.05, color);
    drawIsoChairSeat(ctx, rIso, dc + 0.05, dr + 0.05, color);
    drawSitter?.(iso.pt(dc + 0.5, dr + 0.5, 4));
  } else {
    drawIsoChairSeat(ctx, rIso, dc + 0.05, dr + 0.05, color);
    drawSitter?.(iso.pt(dc + 0.5, dr + 0.5, 4));
    drawIsoChairBack(ctx, rIso, dc + 0.05, dr + 0.05, color);
  }
}

export function drawPartition(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  item: RoomPartition,
  theme: ProjectTheme,
): void {
  const { dc, dr } = simTileToLocal(item.col, item.row);
  drawHalfWall(ctx, iso, ISO_PALETTES[theme.palette.name], dc, dr,
    item.width, item.length, item.height, item.glass);
}
