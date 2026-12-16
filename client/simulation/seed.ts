import type { Provider } from '../../shared/protocol.ts';

export type ProjectPaletteName =
  | 'sunset'
  | 'forest'
  | 'ocean'
  | 'slate'
  | 'amber';

export interface ProjectPalette {
  name: ProjectPaletteName;
  wallColor: number;
  wallTrim: number;
  floorLight: number;
  floorDark: number;
  rugPlanning: number;
  rugDev: number;
  rugQa: number;
  rugLounge: number;
  couchColor: number;
  accentColor: number;
}

export type MonitorStyle = 'dual' | 'ultrawide' | 'crt';
export type DeskAccessory = 'mug' | 'succulent' | 'sticky_notes' | 'mini_lamp';
export type ChairColor =
  | 'teal'
  | 'coral'
  | 'mustard'
  | 'indigo'
  | 'sage'
  | 'charcoal';
export type WallArtStyle =
  | 'landscape'
  | 'retro_game'
  | 'circuit'
  | 'coffee_chart';
export type TrashCanColor = 'slate' | 'mint' | 'amber';
export type CouchStyle = 'plush' | 'tufted' | 'loveseat';

export interface LavaLampConfig {
  name: 'cyan' | 'magenta' | 'amber' | 'emerald' | 'violet';
  liquidHex: number;
  glowHex: number;
}

export interface DeskDecorConfig {
  monitorStyle: MonitorStyle;
  chairColor: ChairColor;
  chairHex: number;
  accessory: DeskAccessory;
  trashColor: TrashCanColor;
  trashHex: number;
}

export interface ProjectTheme {
  projectId: string;
  seed: number;
  palette: ProjectPalette;
  desks: DeskDecorConfig[];
  wallArt: [WallArtStyle, WallArtStyle];
  couchStyle: CouchStyle;
  lavaLamp: LavaLampConfig;
  catStartIndex: number;
  dogStartIndex: number;
}

export interface CharacterAppearance {
  seed: number;
  displayName: string;
  hairStyle: 0 | 1 | 2 | 3 | 4;
  hairColor: number;
  skinTone: number;
  glasses: boolean;
  headphones: boolean;
  hoodieColor: number;
  hoodieAccent: number;
  pantsColor: number;
  badgeLabel: 'CX' | 'AG' | 'DM';
  nameplateGlow: number;
}

const PALETTES: readonly ProjectPalette[] = [
  {
    name: 'sunset',
    wallColor: 0x3b2d3d,
    wallTrim: 0x5c3f52,
    floorLight: 0x6b5344,
    floorDark: 0x5d473a,
    rugPlanning: 0x8f4f63,
    rugDev: 0x5a465c,
    rugQa: 0x4c586b,
    rugLounge: 0xa65d4f,
    couchColor: 0xc26d53,
    accentColor: 0xf59e6c,
  },
  {
    name: 'forest',
    wallColor: 0x28362e,
    wallTrim: 0x3d5446,
    floorLight: 0x6a5742,
    floorDark: 0x5c4b39,
    rugPlanning: 0x476b59,
    rugDev: 0x3f5448,
    rugQa: 0x465c61,
    rugLounge: 0x736344,
    couchColor: 0x588157,
    accentColor: 0x84cc8a,
  },
  {
    name: 'ocean',
    wallColor: 0x243447,
    wallTrim: 0x364f6b,
    floorLight: 0x695a4c,
    floorDark: 0x5b4e42,
    rugPlanning: 0x3c6980,
    rugDev: 0x385069,
    rugQa: 0x4b5c78,
    rugLounge: 0x527d87,
    couchColor: 0x457b9d,
    accentColor: 0x67d5f0,
  },
  {
    name: 'slate',
    wallColor: 0x2c303a,
    wallTrim: 0x434957,
    floorLight: 0x5f554c,
    floorDark: 0x524941,
    rugPlanning: 0x5c5470,
    rugDev: 0x474e5e,
    rugQa: 0x4a5968,
    rugLounge: 0x6c5b53,
    couchColor: 0x6c757d,
    accentColor: 0x94a3b8,
  },
  {
    name: 'amber',
    wallColor: 0x3a2e25,
    wallTrim: 0x594433,
    floorLight: 0x755c42,
    floorDark: 0x664f38,
    rugPlanning: 0x8c6239,
    rugDev: 0x634f3d,
    rugQa: 0x545d5e,
    rugLounge: 0x9e6f3d,
    couchColor: 0xb5693d,
    accentColor: 0xfbbf24,
  },
];

const MONITOR_STYLES: readonly MonitorStyle[] = ['dual', 'ultrawide', 'crt'];
const DESK_ACCESSORIES: readonly DeskAccessory[] = [
  'mug',
  'succulent',
  'sticky_notes',
  'mini_lamp',
];
const CHAIR_VARIANTS: readonly { name: ChairColor; hex: number }[] = [
  { name: 'teal', hex: 0x2a9d8f },
  { name: 'coral', hex: 0xe76f51 },
  { name: 'mustard', hex: 0xe9c46a },
  { name: 'indigo', hex: 0x6366f1 },
  { name: 'sage', hex: 0x6b9080 },
  { name: 'charcoal', hex: 0x4a5568 },
];
const WALL_ART_STYLES: readonly WallArtStyle[] = [
  'landscape',
  'retro_game',
  'circuit',
  'coffee_chart',
];
const TRASH_VARIANTS: readonly { name: TrashCanColor; hex: number }[] = [
  { name: 'slate', hex: 0x64748b },
  { name: 'mint', hex: 0x52b788 },
  { name: 'amber', hex: 0xd97706 },
];
const COUCH_STYLES: readonly CouchStyle[] = ['plush', 'tufted', 'loveseat'];
const LAVA_LAMPS: readonly LavaLampConfig[] = [
  { name: 'cyan', liquidHex: 0x22d3ee, glowHex: 0x38bdf8 },
  { name: 'magenta', liquidHex: 0xe879f9, glowHex: 0xf472b6 },
  { name: 'amber', liquidHex: 0xfbbf24, glowHex: 0xf59e0b },
  { name: 'emerald', liquidHex: 0x34d399, glowHex: 0x10b981 },
  { name: 'violet', liquidHex: 0xa78bfa, glowHex: 0x8b5cf6 },
];

const HAIR_COLORS = [
  0x2b1d14, // dark espresso
  0x593a24, // chestnut
  0xb57c3a, // warm blonde
  0x1e222b, // jet black
  0x8c3b2b, // auburn
  0x6b7280, // silver
] as const;

const SKIN_TONES = [
  0xf7d7c4,
  0xe8bc9e,
  0xd49b76,
  0xb67b56,
  0x8c593c,
] as const;

const PANTS_COLORS = [0x2d3748, 0x334155, 0x3f3f46, 0x1e293b] as const;

const DEV_NAMES = [
  'Alex',
  'Nadia',
  'Kai',
  'Sora',
  'Raka',
  'Bima',
  'Tara',
  'Mina',
  'Dani',
  'Maya',
  'Leo',
  'Hana',
] as const;

/**
 * 32-bit FNV-1a deterministic string hash.
 */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic 32-bit Mulberry32 PRNG returning numbers in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const index = Math.floor(rng() * items.length);
  return items[Math.min(index, items.length - 1)]!;
}

/**
 * Deterministically generates a full studio decor theme from a projectId.
 */
export function generateProjectTheme(
  projectId: string,
  petSpotCount = 6,
): ProjectTheme {
  const seed = fnv1a(projectId.toLowerCase());
  const rng = mulberry32(seed);

  const palette = pick(rng, PALETTES);
  const desks: DeskDecorConfig[] = [];
  for (let i = 0; i < 6; i += 1) {
    const chair = pick(rng, CHAIR_VARIANTS);
    const trash = pick(rng, TRASH_VARIANTS);
    desks.push({
      monitorStyle: pick(rng, MONITOR_STYLES),
      chairColor: chair.name,
      chairHex: chair.hex,
      accessory: pick(rng, DESK_ACCESSORIES),
      trashColor: trash.name,
      trashHex: trash.hex,
    });
  }

  const art1 = pick(rng, WALL_ART_STYLES);
  let art2 = pick(rng, WALL_ART_STYLES);
  if (art2 === art1) {
    const idx = WALL_ART_STYLES.indexOf(art1);
    art2 = WALL_ART_STYLES[(idx + 1) % WALL_ART_STYLES.length]!;
  }

  const couchStyle = pick(rng, COUCH_STYLES);
  const lavaLamp = pick(rng, LAVA_LAMPS);

  const safeSpotCount = Math.max(2, petSpotCount);
  const catStartIndex = Math.floor(rng() * safeSpotCount);
  let dogStartIndex = Math.floor(rng() * safeSpotCount);
  if (dogStartIndex === catStartIndex) {
    dogStartIndex = (catStartIndex + 1) % safeSpotCount;
  }

  return {
    projectId,
    seed,
    palette,
    desks,
    wallArt: [art1, art2],
    couchStyle,
    lavaLamp,
    catStartIndex,
    dogStartIndex,
  };
}

/**
 * Deterministically generates a character's visual appearance from sessionId and provider.
 */
export function generateCharacterAppearance(
  sessionId: string,
  provider: Provider,
): CharacterAppearance {
  const seed = fnv1a(`${provider}:${sessionId}`);
  const rng = mulberry32(seed);

  const displayName = pick(rng, DEV_NAMES);
  const hairStyle = Math.floor(rng() * 5) as 0 | 1 | 2 | 3 | 4;
  const hairColor = pick(rng, HAIR_COLORS);
  const skinTone = pick(rng, SKIN_TONES);
  const glasses = rng() < 0.4;
  const headphones = rng() < 0.55;
  const pantsColor = pick(rng, PANTS_COLORS);

  if (provider === 'codex') {
    const codexHoodies = [
      { base: 0x0f766e, accent: 0x2dd4bf },
      { base: 0x047857, accent: 0x34d399 },
      { base: 0x0d9488, accent: 0x5eead4 },
    ] as const;
    const hoodie = pick(rng, codexHoodies);
    return {
      seed,
      displayName,
      hairStyle,
      hairColor,
      skinTone,
      glasses,
      headphones,
      hoodieColor: hoodie.base,
      hoodieAccent: hoodie.accent,
      pantsColor,
      badgeLabel: 'CX',
      nameplateGlow: 0x2dd4bf,
    };
  }

  if (provider === 'antigravity') {
    const agyHoodies = [
      { base: 0x4f46e5, accent: 0xa78bfa },
      { base: 0x6d28d9, accent: 0xc4b5fd },
      { base: 0x4338ca, accent: 0x818cf8 },
    ] as const;
    const hoodie = pick(rng, agyHoodies);
    return {
      seed,
      displayName,
      hairStyle,
      hairColor,
      skinTone,
      glasses,
      headphones,
      hoodieColor: hoodie.base,
      hoodieAccent: hoodie.accent,
      pantsColor,
      badgeLabel: 'AG',
      nameplateGlow: 0xa78bfa,
    };
  }

  return {
    seed,
    displayName,
    hairStyle,
    hairColor,
    skinTone,
    glasses,
    headphones,
    hoodieColor: 0xb45309,
    hoodieAccent: 0xfbbf24,
    pantsColor,
    badgeLabel: 'DM',
    nameplateGlow: 0xfbbf24,
  };
}
