import { LAYOUT_VERSION, type StudioLayout } from './layoutSchema.ts';

// Each editor draft owns its placements, independent of the live room.
export function createDefaultLayout(): StudioLayout {
  return {
    version: LAYOUT_VERSION,
    furniture: [
      // Planning by the windows. The two end chairs leave both long sides accessible.
      { id: 'wb-1', kind: 'whiteboard', col: 2, row: 4 },
      { id: 'wb-2', kind: 'whiteboard', col: 6, row: 4 },
      { id: 'tree-nw', kind: 'potted_tree', col: 1, row: 5 },
      { id: 'files', kind: 'binder_cabinet', col: 8, row: 5 },
      { id: 'plan-table', kind: 'planning_table', col: 4, row: 8 },
      { id: 'plan-left', kind: 'coral_chair', col: 3, row: 9, facing: 'east' },
      { id: 'plan-right', kind: 'coral_chair', col: 8, row: 9, facing: 'west' },
      { id: 'plan-plant', kind: 'bonsai', col: 1, row: 11 },
      { id: 'entry', kind: 'extinguisher', col: 10, row: 10 },

      // The door opens onto columns 11–12. Reserve three tiles for each 2.25-tile desk.
      { id: 'desk-0', kind: 'desk', col: 13, row: 6, deskIndex: 0 },
      { id: 'desk-1', kind: 'desk', col: 18, row: 6, deskIndex: 1 },
      { id: 'desk-2', kind: 'desk', col: 23, row: 6, deskIndex: 2 },
      { id: 'desk-3', kind: 'desk', col: 13, row: 10, deskIndex: 3 },
      { id: 'desk-4', kind: 'desk', col: 18, row: 10, deskIndex: 4 },
      { id: 'desk-5', kind: 'desk', col: 23, row: 10, deskIndex: 5 },
      { id: 'tree-dev', kind: 'potted_tree', col: 28, row: 10 },
      { id: 'dev-green', kind: 'cactus', col: 27, row: 5 },

      // QA lab, with a short glass divider and a service aisle in front of the rack.
      { id: 'qa-bench-1', kind: 'qa_bench', col: 30, row: 6 },
      { id: 'server-rack', kind: 'server_rack', col: 35, row: 5 },
      { id: 'qa-led', kind: 'qa_led_pillar', col: 28, row: 9 },
      { id: 'qa-bench-2', kind: 'qa_bench', col: 30, row: 9 },
      { id: 'qa-plant', kind: 'plant', col: 36, row: 11 },

      // Rows 13–14 form the cross-aisle. The breakfast table sits by the second window.
      { id: 'fridge', kind: 'beverage_fridge', col: 1, row: 16 },
      { id: 'coffee-bar', kind: 'coffee_bar', col: 3, row: 16 },
      { id: 'water', kind: 'water_cooler', col: 8, row: 16 },
      { id: 'coffee-tree', kind: 'potted_tree', col: 1, row: 23 },
      { id: 'breakfast', kind: 'cafe_table', col: 5, row: 21 },
      { id: 'stool-a', kind: 'cafe_chair', col: 5, row: 20, facing: 'south' },
      { id: 'stool-b', kind: 'cafe_chair', col: 5, row: 22, facing: 'north' },
      { id: 'coffee-plant', kind: 'plant', col: 9, row: 23 },

      // Print station and a guest workstation off the entrance aisle.
      { id: 'copy', kind: 'photocopier', col: 12, row: 16 },
      { id: 'stock', kind: 'boxes', col: 14, row: 16 },
      { id: 'guest-cabinet', kind: 'display_cabinet', col: 16, row: 16 },
      { id: 'guest-desk', kind: 'drawer_desk', col: 13, row: 20 },
      { id: 'guest-chair', kind: 'blue_swivel_chair', col: 15, row: 22 },
      { id: 'guest-bonsai', kind: 'bonsai', col: 12, row: 21 },

      // Facing sofas flank the low table, with paths around both ends.
      { id: 'tree-lounge', kind: 'potted_tree', col: 20, row: 16 },
      { id: 'guest-sofa', kind: 'blue_sofa', col: 21, row: 16 },
      { id: 'bookshelf', kind: 'bookshelf', col: 25, row: 16 },
      { id: 'coffee-table', kind: 'coffee_table', col: 22, row: 19 },
      { id: 'couch', kind: 'couch', col: 21, row: 21 },
      { id: 'lava-lamp', kind: 'lava_lamp', col: 26, row: 22 },
      { id: 'plant-mid', kind: 'plant', col: 20, row: 22 },

      // Pet garden. Keep the middle free for play and approach each prop from the floor.
      { id: 'pet-bed', kind: 'pet_bed', col: 30, row: 19, facing: 'west' },
      { id: 'cat-tree', kind: 'cat_tree', col: 32, row: 17 },
      { id: 'pet-bowls', kind: 'pet_bowls', col: 35, row: 19, facing: 'west' },
      { id: 'pet-toys', kind: 'pet_toys', col: 33, row: 22, facing: 'east' },
      { id: 'tree-pet', kind: 'potted_tree', col: 36, row: 16 },
      { id: 'pet-plant', kind: 'cactus', col: 30, row: 23 },
      { id: 'plant-se', kind: 'plant', col: 36, row: 23 },
    ],
    partitions: [
      { id: 'planning-divider', kind: 'glass_long', col: 10, row: 5 },
      { id: 'qa-divider', kind: 'glass_short', col: 28, row: 5 },
      { id: 'print-divider', kind: 'low_long', col: 12, row: 15 },
      { id: 'pet-back', kind: 'low_short', col: 31, row: 15 },
      { id: 'pet-side', kind: 'low_side', col: 29, row: 21 },
    ],
  };
}
