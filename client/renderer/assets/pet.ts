import type { Facing, PetMode, PetSpecies } from '../../simulation/studioSim.ts';
import { blitPixelGrid, pxOval } from '../pixelArt.ts';

const CAT_COATS: Record<
  string,
  { C: string; S: string; W: string; P: string; E: string; M: string; N?: string }
> = {
  orange_tabby: {
    C: '#f59e56',
    S: '#d97036',
    W: '#fff4e6',
    P: '#f5b0c0',
    E: '#24182b',
    M: '#f48fb1',
  },
  calico: {
    C: '#ffffff',
    S: '#f2994a',
    W: '#ffffff',
    P: '#f5b0c0',
    E: '#24182b',
    M: '#f48fb1',
    N: '#3d4c7a',
  },
  siamese: {
    C: '#f2d3b3',
    S: '#6b443a',
    W: '#fff5e6',
    P: '#54322b',
    E: '#60a5fa',
    M: '#f48fb1',
  },
};

export interface PetFrame {
  mode: PetMode;
  flipX: boolean;
  blink: boolean;
  earTwitch: boolean;
  step: number;
  tailWag: number;
  hop: number;
  beat: number;
  effect: number;
  zBob: number | null;
}

export function petFrame(facing: Facing, mode: PetMode, tick: number): PetFrame {
  const asleep = mode === 'bed_nap' || mode === 'nap';
  const step =
    mode === 'walking'
      ? Math.floor(tick / 140) % 4
      : mode === 'play' || mode === 'happy'
        ? Math.floor(tick / 150) % 4
        : 0;
  const tailSpeed =
    mode === 'happy' || mode === 'play' ? 160 : mode === 'walking' || mode === 'eat' ? 240 : 380;
  const beatSpeed = asleep ? 700 : mode === 'scratch' ? 160 : 240;
  const hop =
    mode === 'play' || mode === 'happy'
      ? ([0, 2, 4, 1][step] ?? 0)
      : mode === 'walking'
        ? (step % 2 === 1 ? 1 : 0)
        : mode === 'scratch'
          ? (Math.floor(tick / 180) % 2)
          : 0;
  return {
    mode,
    flipX: facing === 'left',
    blink: asleep || tick % 3400 > 3260,
    earTwitch: !asleep && (mode === 'idle' || mode === 'perch') && tick % 2900 > 2680,
    step,
    tailWag: Math.floor(tick / tailSpeed) % 2,
    hop,
    beat: Math.floor(tick / beatSpeed) % 2,
    effect: Math.floor(tick / 240) % 4,
    zBob: asleep ? Math.floor(tick / 360) % 4 : null,
  };
}

export function drawPetFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  species: PetSpecies,
  { mode, flipX, blink, earTwitch, step, tailWag, hop, beat, effect, zBob }: PetFrame,
): void {
  const coatKey = species === 'cat' ? 'orange_tabby' : 'calico';
  const coat = CAT_COATS[coatKey]!;
  const asleep = mode === 'bed_nap' || mode === 'nap';
  const E = blink || asleep ? 'C' : 'E';
  const isCalico = coatKey === 'calico';
  const dirSign = flipX ? -1 : 1;

  // Dynamic paw rows for walking, jumping, scratching, grooming, and sleeping
  const pawRow =
    mode === 'walking'
      ? step === 1
        ? '..OCWO..CWOO....'
        : step === 3
          ? '....OOCW..OCWO..'
          : '...OCWOCWOCCO...'
      : mode === 'play' && hop >= 2
        ? '..OCWO...OCCO...'
        : mode === 'scratch' && beat === 1
          ? '...OCWOCWOCSO...'
          : '...OCWOCWOCCO...';
  const footRow =
    mode === 'walking'
      ? step === 1
        ? '...OO....OO.....'
        : step === 3
          ? '.....OO....OO...'
          : '....OO.OO.OO....'
      : mode === 'play' && hop >= 2
        ? '...OO.....OO....'
        : '....OO.OO.OO....';

  const earTop = earTwitch ? '...OO......OO...' : '...OO.....OO....';
  const mouthRow =
    mode === 'eat' && beat === 1
      ? '.OOCCWWOWWCCOO..'
      : mode === 'groom' && beat === 1
        ? '.OOCCWMWWWCCOO..'
        : '.OOCCWWMWWCCOO..';

  const rows = asleep
    ? isCalico
      ? [
          '................',
          '................',
          '................',
          '....OO....OO....',
          '...ONOO..OOSO...',
          '...ONPOOOOSPO...',
          '..OONNSNSSCCOO..',
          '..ONNCCCCCCCOO..',
          '..OOCWWMWWCCNO..',
          '..OSWWWWWWCCsO..',
          '..OCWWWWWWCCNO..',
          '...OOOOOOOOOO...',
        ]
      : [
          '................',
          '................',
          '................',
          '....OO....OO....',
          '...OCOO..OOCO...',
          '...OCPOOOOCPO...',
          '..OOCCSCSCCCOO..',
          '..OCCCCCCCCCCO..',
          '..OOCWWMWWCCSO..',
          '..OCWWWWWWCCsO..',
          '..OCWWWWWWCCCO..',
          '...OOOOOOOOOO...',
        ]
    : isCalico
      ? [
          '................',
          earTop,
          '..ONOO...OOSO...',
          '..ONPOOOOOSPO...',
          '..ONNNSNSSCCO...',
          '..ONNNCCCCCCO...',
          `.OONN${E}CCC${E}CCOO..`,
          '..OCCWWWWCCCO...',
          mouthRow,
          '...OOCWWWCOO....',
          '...OSWWWWCCO....',
          tailWag ? '...OCWWWWCCNO...' : '...OCWWWWCCSO...',
          tailWag ? '...OCWWWWCNsO...' : '...OCWWWWCSnO...',
          '...OCWWWWCCNO...',
          pawRow,
          footRow,
        ]
      : [
          '................',
          earTop,
          '..OCOO...OOCO...',
          '..OCPOOOOOCPO...',
          '..OCCSCSCSCCO...',
          '..OCCCCCCCCCO...',
          `.OOCC${E}CCC${E}CCOO..`,
          '..OCCWWWWCCCO...',
          mouthRow,
          '...OOCWWWCOO....',
          '...OCWWWWCCO....',
          '...OCWWWWCCCO...',
          tailWag ? '...OCWWWWCCsO...' : '...OCWWWWCCCO...',
          tailWag ? '...OCWWWWCCSO...' : '...OCWWWWCSCO...',
          pawRow,
          footRow,
        ];

  const pal: Record<string, string> = {
    O: '#362133',
    C: coat.C,
    S: coat.S,
    s: coat.S,
    W: coat.W,
    P: coat.P,
    E: coat.E,
    M: coat.M,
    N: coat.N ?? coat.S,
    n: coat.N ?? coat.C,
  };

  // Shadow shrinks slightly while jumping/playing
  const shadowRx = hop >= 3 ? 3 : asleep ? 6 : 5;
  pxOval(ctx, x, y - 1, shadowRx, 2, 'rgba(9, 8, 16, 0.36)', null, 1);

  // Gentle vertical motion for breathing while asleep or dipping head to eat
  const bodyYOffset =
    asleep ? (beat ? 1 : 0) : mode === 'eat' && beat === 1 ? 1 : 0;
  blitPixelGrid(ctx, rows, pal, x, y + 1 - hop + bodyYOffset, 1, flipX);

  // Mode-specific cute pixel FX overlays (all inside 40x32 sprite sheet frame)
  if (zBob !== null) {
    const zx = Math.round(x + 4 + (zBob % 2));
    const zy = Math.round(y - 12 - zBob * 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(zx, zy, 3, 1);
    ctx.fillRect(zx + 1, zy + 1, 1, 1);
    ctx.fillRect(zx, zy + 2, 3, 1);
  } else if (mode === 'happy') {
    // Rising pink heart & golden sparkle when petted/happy
    const hx = Math.round(x + dirSign * 3);
    const hy = Math.round(y - 15 - effect * 2);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(hx - 1, hy, 1, 1);
    ctx.fillRect(hx + 1, hy, 1, 1);
    ctx.fillRect(hx - 1, hy + 1, 3, 1);
    ctx.fillRect(hx, hy + 2, 1, 1);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(Math.round(x - dirSign * 6), Math.round(y - 14 - ((effect + 1) % 3)), 1, 1);
  } else if (mode === 'eat') {
    // Tiny munching kibble & water splash specks near the bowl
    const ex = Math.round(x + dirSign * 6);
    const ey = Math.round(y - 3 - (effect % 2) * 2);
    ctx.fillStyle = effect % 2 === 0 ? '#fbbf24' : '#38bdf8';
    ctx.fillRect(ex, ey, 1, 1);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(ex + dirSign * 2, ey - 1, 1, 1);
  } else if (mode === 'play') {
    // Bouncing pink/teal toy ball right in front of the playful pet
    const bx = Math.round(x + dirSign * (8 + (effect % 2)));
    const by = Math.round(y - 2 - ([0, 3, 5, 2][effect] ?? 0));
    ctx.fillStyle = '#362133';
    ctx.fillRect(bx - 1, by - 1, 4, 4);
    ctx.fillStyle = species === 'cat' ? '#f472b6' : '#2dd4bf';
    ctx.fillRect(bx, by, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by, 1, 1);
  } else if (mode === 'scratch') {
    // Energetic claw swipe sparks
    const sx = Math.round(x + dirSign * 7);
    const sy = Math.round(y - 8 - beat * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(sx, sy, 1, 2);
    ctx.fillRect(sx + dirSign * 2, sy + 1, 1, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + dirSign, sy - 1, 1, 1);
  } else if (mode === 'groom') {
    // Raised paw grooming cheek + cozy clean sparkle
    const gx = Math.round(x + dirSign * 4);
    const gy = Math.round(y - 7 - beat);
    ctx.fillStyle = coat.W;
    ctx.fillRect(gx, gy, 2, 2);
    if (effect === 1 || effect === 3) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(x - dirSign * 5), Math.round(y - 12 - (effect % 2)), 1, 1);
    }
  }
}
