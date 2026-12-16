import type { CharacterAppearance } from '../../simulation/seed.ts';
import type { DeveloperEntity, Facing } from '../../simulation/studioSim.ts';
import { INK, blitPixelGrid, pxLine, pxOval } from '../pixelArt.ts';

export type IsoDir = 'se' | 'sw' | 'ne' | 'nw';
export type CharacterPose =
  | 'sit_coding'
  | 'sit_thinking'
  | 'sit_reading'
  | 'sit_idle'
  | 'sit_lounge'
  | 'sit_eat'
  | 'sit_coffee'
  | 'sleep'
  | 'eat'
  | 'drink_coffee'
  | 'drink_water'
  | 'use_printer'
  | 'read_book'
  | 'check_boxes'
  | 'chill_lava'
  | 'chatting'
  | 'play_pet'
  | 'walk'
  | 'jump'
  | 'idle'
  | 'planning'
  | 'waiting'
  | 'success'
  | 'failure';

interface ChibiPreset {
  hair: string;
  hairHi: string;
  hairShade: string;
  skin: string;
  skinShade: string;
  blush: string;
  top: string;
  topShade: string;
  accent: string;
  pants: string;
  pantsShade: string;
  shoe: string;
  style: 'curly_phones' | 'long_hair' | 'short_swept' | 'glasses_suit' | 'top_bun';
  headphones?: string;
}

const CHIBI_ARCHETYPES: ReadonlyArray<ChibiPreset> = [
  {
    hair: '#2b222e',
    hairHi: '#4f4054',
    hairShade: '#1a131f',
    skin: '#c4815c',
    skinShade: '#9e6243',
    blush: '#de7171',
    top: '#14b8a6',
    topShade: '#0d7a72',
    accent: '#f8fafc',
    pants: '#3b6cb7',
    pantsShade: '#26487d',
    shoe: '#f1f5f9',
    style: 'curly_phones',
    headphones: '#e11d48',
  },
  {
    hair: '#7a442a',
    hairHi: '#a86440',
    hairShade: '#522b18',
    skin: '#fbd5bd',
    skinShade: '#dfa98c',
    blush: '#f09494',
    top: '#818cf8',
    topShade: '#4f46e5',
    accent: '#e0e7ff',
    pants: '#31374d',
    pantsShade: '#1d2133',
    shoe: '#8c3442',
    style: 'long_hair',
  },
  {
    hair: '#6b472d',
    hairHi: '#946542',
    hairShade: '#472d1b',
    skin: '#fad4bc',
    skinShade: '#d9a78b',
    blush: '#ef9393',
    top: '#e2e8f0',
    topShade: '#94a3b8',
    accent: '#14b8a6',
    pants: '#3d4559',
    pantsShade: '#262c3b',
    shoe: '#2a2433',
    style: 'short_swept',
  },
  {
    hair: '#cbd5e1',
    hairHi: '#f8fafc',
    hairShade: '#8896ab',
    skin: '#e2a988',
    skinShade: '#bd8364',
    blush: '#dc8585',
    top: '#3730a3',
    topShade: '#1e1b4b',
    accent: '#c084fc',
    pants: '#282661',
    pantsShade: '#18163d',
    shoe: '#241f2e',
    style: 'glasses_suit',
  },
  {
    hair: '#2e2226',
    hairHi: '#4d3a41',
    hairShade: '#1b1316',
    skin: '#945b40',
    skinShade: '#70412c',
    blush: '#c96565',
    top: '#2dd4bf',
    topShade: '#0f766e',
    accent: '#f8fafc',
    pants: '#4d413b',
    pantsShade: '#332924',
    shoe: '#292229',
    style: 'top_bun',
  },
];

export function characterVariant(app: CharacterAppearance): number {
  const hash =
    app.displayName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
    app.hairStyle * 3;
  return (hash % CHIBI_ARCHETYPES.length) * 2 + Number(app.badgeLabel === 'CX');
}

function presetForVariant(variant: number): ChibiPreset {
  const base = CHIBI_ARCHETYPES[Math.floor(variant / 2)]!;
  const isCodex = variant % 2 === 1;
  return {
    ...base,
    top: isCodex
      ? base.style === 'short_swept'
        ? '#e2e8f0'
        : '#14b8a6'
      : base.style === 'glasses_suit'
        ? '#3730a3'
        : '#818cf8',
    topShade: isCodex
      ? base.style === 'short_swept'
        ? '#94a3b8'
        : '#0d7a72'
      : base.style === 'glasses_suit'
        ? '#1e1b4b'
        : '#4f46e5',
    accent: isCodex ? '#2dd4bf' : '#c084fc',
  };
}

function build25DChibiGrid(
  dir: IsoDir,
  pose: CharacterPose,
  p: ChibiPreset,
  { step: walkStep, beat, blink, sipLift }: CharacterFrame,
): { rows: string[]; pal: Record<string, string>; flipX: boolean } {
  const seated = pose.startsWith('sit_') || pose === 'sleep';
  const airborne = (pose === 'jump' || pose === 'success') && (walkStep === 1 || walkStep === 2);
  const E = blink || pose === 'sleep' ? 'S' : 'E';

  const isBack = dir === 'ne' || dir === 'nw';
  const flipX = dir === 'sw' || dir === 'nw';
  let rows: string[];

  const l1 = airborne
    ? '..OOpPPO.OPPPO..'
    : walkStep === 1
      ? '...OpPPO.OPPPO..'
      : walkStep === 3
        ? '....OpP.OPPP....'
        : '...OpPPPOPPPO...';
  const l2 = airborne
    ? '..OOFFO...OFFO..'
    : walkStep === 1
      ? '...OFFO..OFFFO..'
      : walkStep === 3
        ? '....OFFO.OFFO...'
        : '...OFFFO.OFFO...';
  const l3 = airborne
    ? '...OOO.....OO...'
    : walkStep === 1
      ? '....OO....OOO...'
      : walkStep === 3
        ? '.....OO...OO....'
        : '....OOO...OO....';

  const armsUp = pose === 'success' || pose === 'jump';
  const armWave =
    (pose === 'chatting' || pose === 'planning' || pose === 'check_boxes') && beat === 1;
  const armLift =
    (pose === 'drink_coffee' ||
      pose === 'sit_coffee' ||
      pose === 'drink_water' ||
      pose === 'eat' ||
      pose === 'sit_eat') &&
    sipLift > 0;
  const armSwing =
    pose === 'walk' && walkStep === 1
      ? '..SOtTTTTTTtSO..'
      : pose === 'walk' && walkStep === 3
        ? '..OSttTTTTTTOOS.'
        : null;

  const armR = armsUp
    ? '..SOtTTTTTTTOOS.'
    : armWave || armLift
      ? '..OStOTTTTTTOOS.'
      : armSwing
        ? armSwing
        : seated && beat === 1 && pose !== 'sleep'
          ? '..OSttTTTTTTtSO.'
          : '..OStOTTTTTTOSO.';

  if (!isBack) {
    rows = [
      p.style === 'top_bun' ? '....OOOOOO......' : '................',
      p.style === 'top_bun' ? '...OHhHHhHO.....' : '....OOOOOOOO....',
      p.style === 'top_bun' ? '..OHhHHHHHHHO...' : '...OHhHHHHHHO...',
      '..OHhHHHHHHHHHO.',
      '..OHdHHHHHHHHHO.',
      '..OHddHdHdHHHHO.',
      '..OHddHSSSSSSHO.',
      `..OHdHsS${E}SSS${E}SO.`,
      `..OHdHsS${E}SSS${E}SO.`,
      '..OHdHsBSSSSBSO.',
      '...OHdsSSSSSSOO.',
      '....OOOOOOOOO...',
      '...OOttTTTTTOO..',
      p.style === 'short_swept' || p.style === 'glasses_suit'
        ? '..OttTTTATTTTTO.'
        : '..OttTTATTATTTO.',
      '..OttTTTTTTTTtO.',
      armR,
      '...OOppPPPPPO...',
      '...OppPPPPPPPO..',
      seated ? '....OpPPPPPPO...' : l1,
      seated ? '....OFFFFFFO....' : l2,
      seated ? '.....OOOOOO.....' : l3,
    ];
    if (p.style === 'long_hair') {
      rows[9] = '..OHddHBSSSSBHO.';
      rows[10] = '..OHddHSSSSSSHO.';
      rows[11] = '..OHddHOOOOOOHO.';
      rows[12] = '..OHdOOTTTTTOHO.';
      rows[13] = '..OHdOTTTTTTOHO.';
    }
    if (p.style === 'curly_phones') {
      rows[2] = '...OHhOHhOHHO...';
      rows[7] = `..OGGHsS${E}SSS${E}GO.`;
      rows[8] = `..OGGHsS${E}SSS${E}GO.`;
    }
    if (p.style === 'glasses_suit') {
      rows[7] = '..OHdHGGGGGGGGO.';
    }
  } else {
    rows = [
      p.style === 'top_bun' ? '....OOOOOO......' : '................',
      p.style === 'top_bun' ? '...OHhHHhHO.....' : '....OOOOOOOO....',
      p.style === 'top_bun' ? '..OHhHHHHHHHO...' : '...OHhHHHHHHO...',
      '..OHhHHHHHHHHHO.',
      '..OHHHHHHHHHHHO.',
      '..OHHHHHHHHHddO.',
      '..OHHHHHHHHHddO.',
      p.style === 'curly_phones' ? '..OGHHHHHHHHGGO.' : '..OHHHHHHHHHdSO.',
      p.style === 'curly_phones' ? '..OGddddddddGGO.' : '..OHddddddddSSO.',
      '..OHddddddddHSO.',
      p.style === 'long_hair' ? '..OHddddddddHHO.' : '...OHdddddddHO..',
      p.style === 'long_hair' ? '..OHddddddddHHO.' : '....OOOOOOOOO...',
      p.style === 'long_hair' ? '..OHOOttTTTOHHO.' : '...OOttTTTTTOO..',
      '..OttTTTTTTTTTO.',
      '..OttTTTTTTTTtO.',
      armR,
      '...OOppPPPPPO...',
      '...OppPPPPPPPO..',
      seated ? '....OpPPPPPPO...' : l1,
      seated ? '....OFFFFFFO....' : l2,
      seated ? '.....OOOOOO.....' : l3,
    ];
  }

  const pal: Record<string, string> = {
    O: '#21182b',
    H: p.hair,
    h: p.hairHi,
    d: p.hairShade,
    S: p.skin,
    s: p.skinShade,
    E: '#191224',
    B: p.blush,
    T: p.top,
    t: p.topShade,
    A: p.accent,
    P: p.pants,
    p: p.pantsShade,
    F: p.shoe,
    G: p.headphones ?? '#64748b',
  };
  return { rows, pal, flipX };
}

export function facingToIsoDir(facing: Facing): IsoDir {
  switch (facing) {
    case 'up':
      return 'ne';
    case 'left':
      return 'sw';
    case 'right':
      return 'se';
    default:
      return 'se';
  }
}

export function resolveDeveloperPose(
  dev: DeveloperEntity,
  seatedAtDesk: boolean,
): { pose: CharacterPose; dir: IsoDir } {
  if (dev.path.length > 0) {
    return {
      pose: 'walk',
      dir: facingToIsoDir(dev.facing),
    };
  }
  if (dev.mode === 'waiting' || dev.displayState === 'waiting') {
    return { pose: 'waiting', dir: 'se' };
  }
  if (dev.mode === 'celebrating' || dev.displayState === 'success') {
    return { pose: 'success', dir: 'sw' };
  }
  if (dev.mode === 'despairing' || dev.displayState === 'failure') {
    return { pose: 'failure', dir: 'sw' };
  }
  if (dev.mode === 'patrol_coffee') {
    return { pose: 'drink_coffee', dir: 'se' };
  }
  if (dev.mode === 'patrol_hydrate') {
    return { pose: 'drink_water', dir: 'se' };
  }
  if (dev.mode === 'patrol_eat') {
    return { pose: 'eat', dir: 'se' };
  }
  if (dev.mode === 'patrol_sleep') {
    return { pose: 'sleep', dir: 'se' };
  }
  if (dev.mode === 'patrol_jump') {
    return { pose: 'jump', dir: 'se' };
  }
  if (dev.mode === 'patrol_print') {
    return { pose: 'use_printer', dir: facingToIsoDir(dev.facing) };
  }
  if (dev.mode === 'patrol_read') {
    return { pose: 'read_book', dir: 'se' };
  }
  if (dev.mode === 'patrol_supply') {
    return { pose: 'check_boxes', dir: facingToIsoDir(dev.facing) };
  }
  if (dev.mode === 'patrol_chill') {
    return { pose: 'chill_lava', dir: facingToIsoDir(dev.facing) };
  }
  if (dev.mode === 'patrol_qa') {
    return { pose: 'planning', dir: facingToIsoDir(dev.facing) };
  }
  if (dev.mode === 'patrol_sit') {
    return { pose: 'sit_lounge', dir: 'se' };
  }
  if (dev.mode === 'patrol_chat' || (dev.displayState === 'idle' && dev.bubble?.kind === 'chat')) {
    return { pose: 'chatting', dir: facingToIsoDir(dev.facing) };
  }
  if (dev.mode === 'patrol_pet') {
    return { pose: 'play_pet', dir: 'se' };
  }
  if (dev.mode === 'patrol_browse' || dev.displayState === 'planning') {
    return { pose: 'planning', dir: 'se' };
  }
  if (seatedAtDesk) {
    if (dev.displayState === 'coding' || dev.displayState === 'running') {
      return { pose: 'sit_coding', dir: 'ne' };
    }
    if (dev.displayState === 'thinking') {
      return { pose: 'sit_thinking', dir: 'ne' };
    }
    if (dev.displayState === 'researching') {
      return { pose: 'sit_reading', dir: 'ne' };
    }
    return { pose: 'sit_idle', dir: 'ne' };
  }
  return { pose: 'idle', dir: facingToIsoDir(dev.facing) };
}

interface CharacterFrame {
  step: number;
  beat: number;
  blink: boolean;
  sipLift: number;
  effect: number;
}

export function characterFrame(dir: IsoDir, pose: CharacterPose, tick: number): CharacterFrame {
  const usesBeat =
    pose.startsWith('sit_') ||
    pose === 'success' ||
    pose === 'failure' ||
    pose === 'chatting' ||
    pose === 'play_pet' ||
    pose === 'use_printer' ||
    pose === 'check_boxes' ||
    pose === 'chill_lava' ||
    pose === 'planning' ||
    pose === 'sleep';
  let step = 0;
  if (pose === 'walk') step = Math.floor(tick / 155) % 4;
  else if (pose === 'jump' || pose === 'success') step = Math.floor(tick / 135) % 4;

  let effect = 0;
  if (
    pose === 'drink_coffee' ||
    pose === 'sit_coffee' ||
    pose === 'drink_water' ||
    pose === 'eat' ||
    pose === 'sit_eat' ||
    pose === 'read_book' ||
    pose === 'check_boxes' ||
    pose === 'chill_lava' ||
    pose === 'planning'
  ) {
    effect = Math.floor(tick / 260) % 3;
  }
  if (pose === 'play_pet' || pose === 'sleep') effect = Math.floor(tick / 320) % 4;
  if (pose === 'success' || pose === 'jump') effect = Math.floor(tick / 180) % 3;

  const beatMs = pose === 'sleep' ? 680 : 180;
  return {
    step,
    beat: usesBeat ? Math.floor(tick / beatMs) % 2 : 0,
    blink: pose === 'sleep' || ((dir === 'se' || dir === 'sw') && tick % 3800 > 3660),
    sipLift:
      pose === 'drink_coffee' ||
      pose === 'sit_coffee' ||
      pose === 'drink_water' ||
      pose === 'eat' ||
      pose === 'sit_eat'
        ? (Math.floor(tick / 620) % 2) * 2
        : 0,
    effect,
  };
}

export function drawCharacterFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variant: number,
  dir: IsoDir,
  pose: CharacterPose,
  frame: CharacterFrame,
): void {
  const preset = presetForVariant(variant);
  const { step, beat, sipLift, effect } = frame;
  const jumpArc = [0, 3, 5, 2][step] ?? 0;
  const hop =
    pose === 'jump' || pose === 'success'
      ? jumpArc
      : pose === 'walk'
        ? (step % 2 === 1 ? 1 : 0)
        : pose === 'chatting' && beat
          ? 1
          : pose === 'sleep' && beat
            ? -1
            : 0;
  const shiver = pose === 'failure' ? (beat ? -1 : 1) : 0;

  if (!pose.startsWith('sit_') && pose !== 'sleep') {
    const shadowRx = hop >= 3 ? 3 : 5;
    const shadowRy = hop >= 3 ? 1 : 2;
    pxOval(ctx, x, y - 1, shadowRx, shadowRy, 'rgba(9, 8, 16, 0.45)', null, 1);
  }

  const basePose: CharacterPose =
    pose === 'sit_lounge'
      ? 'sit_idle'
      : pose === 'failure' || pose === 'waiting'
        ? 'idle'
        : pose;
  const { rows, pal, flipX } = build25DChibiGrid(dir, basePose, preset, frame);
  const dirSign = flipX ? -1 : 1;
  blitPixelGrid(ctx, rows, pal, x + shiver, y + 1 - hop, 1, flipX);

  if (pose === 'sleep') {
    // Floating Z pixels drifting softly above napping chibi
    const zx = Math.round(x + dirSign * 5 + (effect % 2));
    const zy = Math.round(y - 20 - effect);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(zx, zy, 3, 1);
    ctx.fillRect(zx + 1, zy + 1, 1, 1);
    ctx.fillRect(zx, zy + 2, 3, 1);
  } else if (pose === 'eat' || pose === 'sit_eat') {
    // Holding a snack/onigiri plate and raising bites to eat
    const ex = Math.round(x + dirSign * 6);
    const ey = Math.round(y - 7 - sipLift);
    // Plate
    ctx.fillStyle = INK;
    ctx.fillRect(ex - 2, ey + 1, 6, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ex - 1, ey + 2, 4, 1);
    // Onigiri / sandwich triangle on plate
    ctx.fillStyle = INK;
    ctx.fillRect(ex - 1, ey - 2, 4, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ex, ey - 1, 2, 2);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ex, ey + 1, 2, 1);
    // Cute happy crumb/sparkle when taking a bite
    if (sipLift > 0) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ex + dirSign * 2, ey - 2 - (effect % 2), 1, 1);
    }
  } else if (pose === 'planning') {
    // Holding a whiteboard/blueprint marker sketching active lines
    const mx = Math.round(x + dirSign * 7);
    const my = Math.round(y - 9 - beat);
    pxLine(ctx, mx - dirSign, my + 2, mx + dirSign * 2, my - 1, '#38bdf8');
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(mx + dirSign * 2, my - 2 + (effect % 2), 1, 1);
  } else if (pose === 'drink_coffee' || pose === 'sit_coffee') {
    const mx = Math.round(x + dirSign * 6);
    const my = Math.round(y - 7 - sipLift);
    ctx.fillStyle = INK;
    ctx.fillRect(mx - 1, my - 1, 4, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mx, my, 2, 2);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(mx, my, 2, 1);
    ctx.fillStyle = 'rgba(241,245,249,0.75)';
    ctx.fillRect(mx + (effect % 2), my - (2 + effect), 1, 1);
  } else if (pose === 'drink_water') {
    // Chilled blue cup/bottle lifted for a refreshing sip
    const cx = Math.round(x + dirSign * 6);
    const cy = Math.round(y - 8 - sipLift);
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 1, cy - 1, 4, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx, cy, 2, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx, cy + 1, 2, 2);
    // Cool refresh sparkle rising from the chilled drink
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(cx + (effect % 2), cy - (2 + effect), 1, 1);
  } else if (pose === 'use_printer') {
    // Holding freshly printed white paper sheets checking output
    const px = Math.round(x + dirSign * 6);
    const py = Math.round(y - 8 - beat);
    ctx.fillStyle = INK;
    ctx.fillRect(px - 2, py - 1, 6, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px - 1, py, 4, 4);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(px, py + 1, 2, 1);
    ctx.fillRect(px, py + 3, 2, 1);
  } else if (pose === 'read_book') {
    // Holding an open hardcover book / binder with gently flipping page
    const bx = Math.round(x + dirSign * 5);
    const by = Math.round(y - 7);
    ctx.fillStyle = INK;
    ctx.fillRect(bx - 3, by - 1, 7, 5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx - 2, by, 5, 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(bx - 2, by, 2, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx + 1, by, 2, 2);
    if (effect === 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by - 1, 1, 2);
    }
  } else if (pose === 'check_boxes') {
    // Holding/sorting a compact kraft cardboard box with tape highlight
    const bx = Math.round(x + dirSign * 6);
    const by = Math.round(y - 7 - beat);
    ctx.fillStyle = INK;
    ctx.fillRect(bx - 2, by - 1, 6, 5);
    ctx.fillStyle = '#c89b5c';
    ctx.fillRect(bx - 1, by, 4, 3);
    ctx.fillStyle = '#ebd09d';
    ctx.fillRect(bx - 1, by, 4, 1);
    ctx.fillStyle = '#876030';
    ctx.fillRect(bx + 1, by + 1, 2, 2);
  } else if (pose === 'chill_lava') {
    // Relaxed ambient sparkles drifting near the lava lamp
    const sx = Math.round(x + dirSign * 6);
    const sy = Math.round(y - 11 - effect * 2);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(sx, sy, 2, 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sx + dirSign * 3, sy + 3 - (effect % 2), 1, 1);
  } else if (pose === 'sit_lounge') {
    const bx = Math.round(x + dirSign * 3);
    const by = Math.round(y - 5);
    ctx.fillStyle = INK;
    ctx.fillRect(bx - 2, by - 1, 6, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx - 1, by, 2, 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx + 1, by, 2, 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bx - 1, by, 1, 1);
  } else if (pose === 'play_pet') {
    const wx0 = Math.round(x + dirSign * 5);
    const wy0 = Math.round(y - 8);
    const wx1 = Math.round(x + dirSign * 14);
    const wy1 = Math.round(y - 12 + (beat ? 2 : 0));
    pxLine(ctx, wx0, wy0, wx1, wy1, '#d6b482');
    pxLine(ctx, wx1, wy1, wx1, wy1 + 5, '#e2e8f0');
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(wx1 - 1, wy1 + 5, 3, 2);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(wx1, wy1 + 7, 2, 1);
    const hx = Math.round(x + dirSign * 11);
    const hy = Math.round(y - (17 + effect * 2));
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(hx - 1, hy, 1, 1);
    ctx.fillRect(hx + 1, hy, 1, 1);
    ctx.fillRect(hx - 1, hy + 1, 3, 1);
    ctx.fillRect(hx, hy + 2, 1, 1);
  } else if (pose === 'success' || pose === 'jump') {
    ctx.fillStyle = pose === 'jump' ? '#38bdf8' : '#4ade80';
    ctx.fillRect(Math.round(x - 7), Math.round(y - (18 + effect * 2)), 1, 1);
    ctx.fillRect(Math.round(x + 7), Math.round(y - (20 + ((effect + 1) % 3) * 2)), 1, 1);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(Math.round(x + 5), Math.round(y - (16 + ((effect + 2) % 3) * 2)), 1, 1);
  }
}
