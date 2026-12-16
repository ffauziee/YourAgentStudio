import type { IsoPoint, IsoProjection } from '../isometric.ts';
import { blitPixelGrid, INK, pxOval } from '../pixelArt.ts';
import { RENDER_SCALE } from '../roomLayout.ts';

const PALETTE = {
  O: INK,
  // Oiled wood, from the underside to the bevel.
  b: '#583432', B: '#945238', w: '#b86b41', W: '#ce8956', g: '#e9a65b', G: '#ffd786',
  // Powder-coated steel and charcoal upholstery.
  d: '#272430', m: '#45434f', M: '#696876', s: '#a5a5af', S: '#e0dfe1',
  c: '#383640', C: '#56535e', h: '#777580', H: '#99979e',
};

// One grid pixel is half a logical pixel, matching the fine outlines on the other furniture.
const PX = RENDER_SCALE / 2;
const TABLE = [
  '............OOOOOOOOOOOOOOOOOO............',
  '........OOOOggggggggggggggggggOOOO........',
  '.....OOOgggWWWWWWWWWWWWWWWWWWWWgggOOO.....',
  '...OOggWWWWWWWWWWWWWWWWWWWWWWWWWWWWggOO...',
  '..OgWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWgGO..',
  '.OgWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWgGO.',
  'OgWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwgO',
  'OwWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWgGO',
  'ObgWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWgGBO',
  '.ObggWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWggGBBO.',
  '.ObbBGggWWWWWWWWWWWWWWWWWWWWWWWWgggGGBBwO.',
  '..ObbBBBGggggWWWWWWWWWWWWWWWggggGGBBBwwO..',
  '...OObbbbbBBBGGGggggggggggGGGBBBBwwwwOO...',
  '.....OOObbbbbBBBBBBBBBBBBBBBBwwwwwOOO.....',
  '........OOOObbbbbbbBBBBBBBBBBBOOOO........',
  '............OOOOOOOOOOOOOOOOOO............',
  '...............ObbbbbBBwwBO...............',
  '................OOOddddOOO................',
  '..................OdddmO..................',
  '..................OddmMO..................',
  ...Array<string>(18).fill('..................OddmsO..................'),
  '..........OOO.....OddmsO.....OOO..........',
  '..........OmmOOO..OddmsO..OOOMMO..........',
  '..........OOdmMmOOOddmsOOOMssmdO..........',
  '............OOdmmMmmmMsMssmdOO............',
  '..............OOdmmmmmMMmdOO..............',
  '..............OOmMmdOOmssMOO..............',
  '............OOmMmdOO..OOmssMOO............',
  '..........OOmMmdOO......OOmMssOO..........',
  '.........OmMmdOO..........OOmMssO.........',
  '.........OddOO..............OOdmO.........',
  '.........OOO..................OOO.........',
];

const CHAIR = [
  '.......OOOOOOOOOOOO.......',
  '.....OOCCCCCCChhhhHOO.....',
  '....OCCCCCCCCCCChhhHHO....',
  '...OcCCCCCCCCCChhhhHHhO...',
  '..OdcCCCCCCCChhhhhhhhcdO..',
  '..OddccCChhhhhhhhCCCcddO..',
  '..OddddcccccccccccddmdmO..',
  '...ObbddddddddmdmdmMBwO...',
  '...OdmbbBBBwwwwgggwmMsO...',
  '...OdMOdOOOOOOOOOOdOmsO...',
  '...OdMO.OdmO..OdMO.OmsO...',
  '...OmMO.OdmO..OdMO.OmsO...',
  '..OdmO..OmMO..OdMO..OmSO..',
  '..OdMO..OmMO..OdMO..OmSO..',
  '..OdMO..OmMO..OdMO..OMSO..',
  '..OdMO.OdmMO..OdMO..OMSO..',
  '..OdMO.OdmMO..OdMO..OMSO..',
  '.OdmOOOdmMOdOOOdmOOOOOmSO.',
  '.OdMmdOdmMOdmmmMmsMmdOmSO.',
  '.OdMOOOdmMOOOOOdmOOOOOMSO.',
  '.OdMO.OdmsO...OdmO...OMSO.',
  '.OdMO.OdmsO...OddO.OOMMsO.',
  'OdmMO.OdmsO...OOOOOMssMsSO',
  'OdmMOOOdmsOOOOOMsssMMOOmSO',
  'OdmMOdOdmsMssMMmmOOOO.OmSO',
  'OddOOOdmMsOOOOOOO.....OmSO',
  'OOO..OdmMO............OddO',
  '.....OdmMO............OOOO',
  '.....OdmsO................',
  '.....OdddO................',
  '.....OOOOO................',
];

export function drawCafeTable(ctx: CanvasRenderingContext2D, iso: IsoProjection, c: number, r: number): void {
  const { x, y } = iso.pt(c + 0.5, r + 0.5);
  pxOval(ctx, x, y + PX, 8, 3.5, 'rgba(8,8,14,0.36)');
  blitPixelGrid(ctx, TABLE, PALETTE, x, y + 6 * PX, PX);
}

export function drawCafeChair(ctx: CanvasRenderingContext2D, iso: IsoProjection, c: number, r: number): void {
  const { x, y } = iso.pt(c + 0.5, r + 0.5);
  pxOval(ctx, x, y + PX, 7, 3, 'rgba(8,8,14,0.36)');
  blitPixelGrid(ctx, CHAIR, PALETTE, x, y + 5 * PX, PX);
}

export function cafeSitterPoint(iso: IsoProjection, c: number, r: number): IsoPoint {
  // Character sprites are anchored at their feet, four pixels below the cushion.
  return iso.pt(c + 0.5, r + 0.5, 7);
}
