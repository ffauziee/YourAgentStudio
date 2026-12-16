import type { ProjectPaletteName } from '../../simulation/seed.ts';

export const WHITE_TABLE_SURFACE: [string, string, string] = ['#f5f5f0', '#dce1e6', '#b6c0cc'];
export const WHITE_TABLE_SUPPORT: [string, string, string] = ['#eef1f4', '#cbd3dd', '#a2afbf'];

export interface IsoPaletteStyle {
  wallTop: string;
  wallL: string;
  wallR: string;
  wallBaseL: string;
  wallBaseR: string;
  floorA: string;
  floorB: string;
  floorGrain: string;
  floorLine: string;
  slabL: string;
  slabR: string;
  rugPlan: string;
  rugPlanBorder: string;
  rugDev: string;
  rugDevBorder: string;
  rugQa: string;
  rugQaBorder: string;
  rugLounge: string;
  rugLoungeBorder: string;
  rugPantry: string;
  rugPet: string;
  couch: [string, string, string];
}

// Locked Neutral Slate-Blue & Charcoal Parquet Studio Palettes (subtle accent per project room, zero muddy brown)
const SLATE_BASE: IsoPaletteStyle = {
  wallTop: '#6b8da3',
  wallL: '#4f6e82',
  wallR: '#3c5769',
  wallBaseL: '#2f4554',
  wallBaseR: '#233440',
  floorA: '#31353e',
  floorB: '#2a2d36',
  floorGrain: '#24272f',
  floorLine: '#1d1f26',
  slabL: '#22242c',
  slabR: '#17191f',
  rugPlan: '#3a4b5c',
  rugPlanBorder: '#273442',
  rugDev: '#597351',
  rugDevBorder: '#3c5036',
  rugQa: '#364954',
  rugQaBorder: '#24323b',
  rugLounge: '#3a404f',
  rugLoungeBorder: '#262b36',
  rugPantry: '#333b48',
  rugPet: '#434b44',
  couch: ['#516078', '#3d495c', '#2a3342'],
};

export const ISO_PALETTES: Record<ProjectPaletteName, IsoPaletteStyle> = {
  amber: { ...SLATE_BASE },
  slate: { ...SLATE_BASE },
  sunset: {
    ...SLATE_BASE,
    wallTop: '#738fa6',
    wallL: '#526b84',
    wallR: '#3e546b',
    rugDev: '#546b5c',
  },
  forest: {
    ...SLATE_BASE,
    wallTop: '#658a99',
    wallL: '#48697a',
    wallR: '#365261',
    rugDev: '#557350',
  },
  ocean: {
    ...SLATE_BASE,
    wallTop: '#6d94ab',
    wallL: '#4c728a',
    wallR: '#395a6e',
    rugPlan: '#364e63',
  },
};
