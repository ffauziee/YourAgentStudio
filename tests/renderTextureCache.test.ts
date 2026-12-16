import type { Texture } from 'pixi.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import type { FurnitureRect } from '../shared/layoutSchema.ts';
import { EntitySpriteSheet } from '../client/renderer/entitySpriteSheet.ts';
import { drawFurniture } from '../client/renderer/furnitureRenderer.ts';
import { FurnitureTextures, type SpriteEmitter } from '../client/renderer/furnitureTextures.ts';
import { createRoomIso, type IsoPoint } from '../client/renderer/isometric.ts';
import { generateCharacterAppearance, generateProjectTheme } from '../client/simulation/seed.ts';

function recordingCanvas() {
  const context = {
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), save: vi.fn(), restore: vi.fn(),
    translate: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(),
    drawImage: vi.fn<(...args: unknown[]) => void>(),
    canvas: { width: 0, height: 0, getContext: () => context },
  };
  return context;
}

const textures: ReturnType<typeof recordingCanvas>[] = [];

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const recording = recordingCanvas();
      textures.push(recording);
      return recording.canvas;
    },
  });
});

afterEach(() => {
  textures.length = 0;
  vi.unstubAllGlobals();
});

it('shares character frames by appearance and keeps separate walking directions and steps', () => {
  const sheet = new EntitySpriteSheet();
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const appearance = generateCharacterAppearance('a', 'codex');
  sheet.drawCharacter(ctx, 100, 100, appearance, 'se', 'walk', 0);
  const originalPaints = textures[0].fillRect.mock.calls.length;
  sheet.drawCharacter(ctx, 110, 100, { ...appearance }, 'se', 'walk', 40);
  expect(textures[0].fillRect).toHaveBeenCalledTimes(originalPaints);
  expect(target.drawImage.mock.calls[0].slice(0, 5)).toEqual(target.drawImage.mock.calls[1].slice(0, 5));
  expect(target.drawImage.mock.calls[1][5]).toBe((target.drawImage.mock.calls[0][5] as number) + 10);

  sheet.drawCharacter(ctx, 110, 100, appearance, 'sw', 'walk', 40);
  sheet.drawCharacter(ctx, 110, 100, appearance, 'se', 'walk', 155);
  expect(new Set(target.drawImage.mock.calls.map(call => call[1])).size).toBe(3);
  expect(textures).toHaveLength(1);
});

it('bakes separate pet frames for a hop and sleeping, then reuses them', () => {
  const sheet = new EntitySpriteSheet();
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  sheet.drawPet(ctx, 100, 100, 'cat', 'left', 'play', 0);
  sheet.drawPet(ctx, 100, 100, 'cat', 'left', 'play', 220);
  sheet.drawPet(ctx, 100, 100, 'cat', 'left', 'bed_nap', 220);
  sheet.drawPet(ctx, 100, 100, 'cat', 'left', 'bed_nap', 239);
  expect(new Set(target.drawImage.mock.calls.map(call => call[1])).size).toBe(3);
  expect(target.drawImage.mock.calls[2]).toEqual(target.drawImage.mock.calls[3]);
});

it('draws a seated character between two shared chair textures', () => {
  const cache = new FurnitureTextures(createRoomIso());
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const tile = { col: 12, row: 8 };
  const drawSitter = vi.fn(() => expect(target.drawImage).toHaveBeenCalledTimes(1));
  cache.drawChair(ctx, tile, 0xa8a8a8, drawSitter);
  cache.drawChair(ctx, { ...tile, col: 14 }, 0xa8a8a8, vi.fn());
  expect(drawSitter).toHaveBeenCalledOnce();
  expect(textures).toHaveLength(2);
  expect(target.drawImage.mock.calls.map(call => call[0])).toEqual([
    textures[0].canvas, textures[1].canvas, textures[0].canvas, textures[1].canvas,
  ]);
});

it('caches QA beacon states as shared discrete stamps with zero repaints after warmup', () => {
  const cache = new FurnitureTextures(createRoomIso());
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const beacon = createFloorplan().furniture.find(item => item.kind === 'qa_led_pillar')!;
  const theme = generateProjectTheme('sprite-test');

  // neutral and pass are static regardless of tick
  cache.drawItem(ctx, beacon, { theme, tick: 0, qa: 'neutral' });
  cache.drawItem(ctx, beacon, { theme, tick: 480, qa: 'neutral' });
  expect(textures).toHaveLength(1);
  expect(target.drawImage.mock.calls[0][0]).toBe(target.drawImage.mock.calls[1][0]);

  cache.drawItem(ctx, beacon, { theme, tick: 0, qa: 'pass' });
  cache.drawItem(ctx, beacon, { theme, tick: 720, qa: 'pass' });
  expect(textures).toHaveLength(2);
  expect(target.drawImage.mock.calls[2][0]).toBe(target.drawImage.mock.calls[3][0]);

  // running and fail alternate between 2 beat stamps on a 240ms cadence
  cache.drawItem(ctx, beacon, { theme, tick: 0, qa: 'running' });
  cache.drawItem(ctx, beacon, { theme, tick: 239, qa: 'running' });
  cache.drawItem(ctx, beacon, { theme, tick: 240, qa: 'running' });
  cache.drawItem(ctx, beacon, { theme, tick: 480, qa: 'running' });
  expect(textures).toHaveLength(4);
  expect(target.drawImage.mock.calls[4][0]).toBe(target.drawImage.mock.calls[5][0]);
  expect(target.drawImage.mock.calls[4][0]).toBe(target.drawImage.mock.calls[7][0]);
  expect(target.drawImage.mock.calls[4][0]).not.toBe(target.drawImage.mock.calls[6][0]);
  expect(textures.every(t => t.clearRect.mock.calls.length === 0)).toBe(true);

  cache.clear();
  cache.drawItem(ctx, beacon, { theme, tick: 54, qa: 'pass' });
  expect(textures).toHaveLength(5);
});

it('caches planning table, server rack, and QA benches as finite discrete stamps', () => {
  const cache = new FurnitureTextures(createRoomIso());
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('discrete-test');

  const table = floorplan.furniture.find(item => item.kind === 'planning_table')!;
  for (let tick = 0; tick < 1800; tick += 150) {
    cache.drawItem(ctx, table, { theme, tick });
  }
  expect(textures).toHaveLength(2);

  const rack = floorplan.furniture.find(item => item.kind === 'server_rack')!;
  const beforeRack = textures.length;
  for (let i = 0; i < 10; i += 1) {
    cache.drawItem(ctx, rack, { theme, tick: i * 160, qa: 'running' });
  }
  expect(textures.length - beforeRack).toBe(5);
  const beforeRackFail = textures.length;
  for (let i = 0; i < 6; i += 1) {
    cache.drawItem(ctx, rack, { theme, tick: i * 240, qa: 'fail' });
  }
  expect(textures.length - beforeRackFail).toBe(2);

  const benches = floorplan.furniture.filter(item => item.kind === 'qa_bench');
  expect(benches.length).toBeGreaterThanOrEqual(2);
  const beforeBench = textures.length;
  for (const bench of benches) {
    cache.drawItem(ctx, bench, { theme, tick: 0, qa: 'neutral' });
    cache.drawItem(ctx, bench, { theme, tick: 420, qa: 'neutral' });
    cache.drawItem(ctx, bench, { theme, tick: 840, qa: 'neutral' });
  }
  expect(textures.length - beforeBench).toBe(2);

  // Running QA bench caches discrete progress/cursor frames shared across both benches
  const beforeRunning = textures.length;
  cache.drawItem(ctx, benches[0]!, { theme, tick: 0, qa: 'running' });
  cache.drawItem(ctx, benches[1]!, { theme, tick: 0, qa: 'running' });
  cache.drawItem(ctx, benches[0]!, { theme, tick: 180, qa: 'running' });
  expect(textures.length - beforeRunning).toBe(2);
  expect(textures.every(t => t.clearRect.mock.calls.length === 0)).toBe(true);
});

it('shares 6 canonical phase stamps across all plants of the same species and blits to each tile', () => {
  const iso = createRoomIso();
  const cache = new FurnitureTextures(iso);
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('plant-test');

  const trees = floorplan.furniture.filter(item => item.kind === 'potted_tree');
  expect(trees.length).toBeGreaterThanOrEqual(4);

  for (let step = 0; step < 12; step += 1) {
    const tick = step * 220;
    for (const tree of trees) {
      cache.drawItem(ctx, tree, { theme, tick });
    }
  }
  expect(textures).toHaveLength(6);
  expect(textures.every(t => t.clearRect.mock.calls.length === 0)).toBe(true);

  // Different tree tiles blit to distinct screen coordinates while reusing the same phase stamp.
  const firstCall = target.drawImage.mock.calls[0]!;
  const secondCall = target.drawImage.mock.calls[1]!;
  expect([firstCall[1], firstCall[2]]).not.toEqual([secondCall[1], secondCall[2]]);

  // Other plant kinds also stay within 6 shared stamps each.
  for (const kind of ['bonsai', 'cactus', 'plant'] as const) {
    const before = textures.length;
    const pots = floorplan.furniture.filter(item => item.kind === kind);
    expect(pots.length).toBeGreaterThanOrEqual(2);
    for (let step = 0; step < 12; step += 1) {
      for (const pot of pots) {
        cache.drawItem(ctx, pot, { theme, tick: step * 220 });
      }
    }
    expect(textures.length - before).toBe(6);
  }
});

it('throttles ambient prop repaints to 180ms and invalidates immediately on state changes', () => {
  const cache = new FurnitureTextures(createRoomIso());
  const target = recordingCanvas();
  const ctx = target as unknown as CanvasRenderingContext2D;
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('ambient-test');

  // Whiteboard is rendered in the wall layer and allocates no prop texture.
  const whiteboard = floorplan.furniture.find(item => item.kind === 'whiteboard')!;
  cache.drawItem(ctx, whiteboard, { theme, tick: 0 });
  expect(textures).toHaveLength(0);

  const lavaLamp = floorplan.furniture.find(item => item.kind === 'lava_lamp')!;
  cache.drawItem(ctx, lavaLamp, { theme, tick: 0, qa: 'neutral' });
  cache.drawItem(ctx, lavaLamp, { theme, tick: 179, qa: 'neutral' });
  expect(textures[0].clearRect).toHaveBeenCalledTimes(1);

  cache.drawItem(ctx, lavaLamp, { theme, tick: 180, qa: 'neutral' });
  expect(textures[0].clearRect).toHaveBeenCalledTimes(2);

  // Immediate repaint when QA state changes within the same 180ms bucket
  cache.drawItem(ctx, lavaLamp, { theme, tick: 190, qa: 'pass' });
  expect(textures[0].clearRect).toHaveBeenCalledTimes(3);
  expect(textures).toHaveLength(1);

  // Pet bowls use an idle stamp when not eating and a 180ms animated buffer while eating
  const bowls = floorplan.furniture.find(item => item.kind === 'pet_bowls')!;
  cache.drawItem(ctx, bowls, { theme, tick: 0, eating: false });
  cache.drawItem(ctx, bowls, { theme, tick: 500, eating: false });
  expect(textures).toHaveLength(2);
  expect(textures[1].clearRect).toHaveBeenCalledTimes(0);

  cache.drawItem(ctx, bowls, { theme, tick: 10, eating: true });
  cache.drawItem(ctx, bowls, { theme, tick: 170, eating: true });
  expect(textures).toHaveLength(3);
  expect(textures[2].clearRect).toHaveBeenCalledTimes(1);
  cache.drawItem(ctx, bowls, { theme, tick: 180, eating: true });
  expect(textures[2].clearRect).toHaveBeenCalledTimes(2);

  cache.clear();
  cache.drawItem(ctx, lavaLamp, { theme, tick: 180, qa: 'pass' });
  expect(textures).toHaveLength(4);
});

it('changes animationKey only on prop frame boundaries or state transitions', () => {
  const cache = new FurnitureTextures(createRoomIso());

  // Unchanged within the first 180ms when neutral
  expect(cache.animationKey(0, 'neutral', false, false))
    .toBe(cache.animationKey(179, 'neutral', false, false));

  // Changes on 180ms ambient prop boundary
  expect(cache.animationKey(179, 'neutral', false, false))
    .not.toBe(cache.animationKey(180, 'neutral', false, false));

  // 160ms QA sweep boundary only triggers when qa === 'running'
  expect(cache.animationKey(159, 'neutral', false, false))
    .toBe(cache.animationKey(160, 'neutral', false, false));
  expect(cache.animationKey(159, 'running', false, false))
    .not.toBe(cache.animationKey(160, 'running', false, false));

  // 210ms shifted QA bench right-monitor cursor triggers only when qa !== 'neutral'
  expect(cache.animationKey(209, 'neutral', false, false))
    .toBe(cache.animationKey(210, 'neutral', false, false));
  expect(cache.animationKey(209, 'pass', false, false))
    .not.toBe(cache.animationKey(210, 'pass', false, false));

  // 220ms plants, 240ms QA beat, 420ms cursor, and 450ms laptop boundaries
  expect(cache.animationKey(219, 'neutral', false, false))
    .not.toBe(cache.animationKey(220, 'neutral', false, false));
  expect(cache.animationKey(239, 'neutral', false, false))
    .not.toBe(cache.animationKey(240, 'neutral', false, false));
  expect(cache.animationKey(419, 'neutral', false, false))
    .not.toBe(cache.animationKey(420, 'neutral', false, false));
  expect(cache.animationKey(449, 'neutral', false, false))
    .not.toBe(cache.animationKey(450, 'neutral', false, false));

  // Immediate transitions on qa, eating, and playing
  expect(cache.animationKey(10, 'neutral', false, false))
    .not.toBe(cache.animationKey(10, 'pass', false, false));
  expect(cache.animationKey(10, 'neutral', false, false))
    .not.toBe(cache.animationKey(10, 'neutral', true, false));
  expect(cache.animationKey(10, 'neutral', false, false))
    .not.toBe(cache.animationKey(10, 'neutral', false, true));
});

it('packs static furniture, plants, and dividers onto GPU atlas pages and flushes once when dirty', () => {
  const iso = createRoomIso();
  const cache = new FurnitureTextures(iso);
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('gpu-static-test');

  const emitted: Array<{ texture: Texture; x: number; y: number }> = [];
  const emit: SpriteEmitter = (texture, x, y) => {
    emitted.push({ texture, x, y });
  };

  // Whiteboard emits nothing and allocates no atlas page
  const whiteboard = floorplan.furniture.find(item => item.kind === 'whiteboard')!;
  cache.emitItem(emit, whiteboard, { theme, tick: 0 });
  expect(emitted).toHaveLength(0);
  expect(textures).toHaveLength(0);

  // Static item packs onto a single 2048x2048 atlas page and reuses its Texture
  const bookshelf = floorplan.furniture.find(item => item.kind === 'bookshelf')!;
  cache.emitItem(emit, bookshelf, { theme, tick: 0 });
  cache.emitItem(emit, bookshelf, { theme, tick: 500 });
  expect(emitted).toHaveLength(2);
  expect(emitted[0]!.texture).toBe(emitted[1]!.texture);
  expect(textures).toHaveLength(1);

  const staticSource = emitted[0]!.texture.source;
  const staticUpdate = vi.spyOn(staticSource, 'update');

  // First flush uploads the dirty static atlas page once; second flush uploads nothing
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);

  // Plants pack at most 6 shared phase stamps onto the same static atlas page
  const trees = floorplan.furniture.filter(item => item.kind === 'potted_tree');
  const treeTexes = new Set<Texture>();
  const beforeTrees = emitted.length;
  for (let step = 0; step < 12; step += 1) {
    for (const tree of trees) {
      cache.emitItem(emit, tree, { theme, tick: step * 220 });
    }
  }
  for (const call of emitted.slice(beforeTrees)) {
    treeTexes.add(call.texture);
    expect(call.texture.source).toBe(staticSource);
  }
  expect(treeTexes.size).toBe(6);

  // Partition divider shares the same static atlas page and reuses its Texture
  const partition = floorplan.partitions[0]!;
  const beforeDivider = emitted.length;
  cache.emitDivider(emit, partition, theme);
  cache.emitDivider(emit, partition, theme);
  expect(emitted[beforeDivider]!.texture).toBe(emitted[beforeDivider + 1]!.texture);
  expect(emitted[beforeDivider]!.texture.source).toBe(staticSource);

  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(2);
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(2);

  // clear() destroys static textures and atlas source cleanly
  const bookTex = emitted[0]!.texture;
  const dividerTex = emitted[beforeDivider]!.texture;
  cache.clear();
  expect(bookTex.destroyed).toBe(true);
  expect(dividerTex.destroyed).toBe(true);
  expect(staticSource.destroyed).toBe(true);
});

it('shares the café stool across facings and draws each sitter above it at the Canvas anchor', () => {
  const iso = createRoomIso();
  const cache = new FurnitureTextures(iso);
  const theme = generateProjectTheme('cafe');
  const { furniture } = createFloorplan();
  const table = furniture.find(item => item.kind === 'cafe_table')!;
  const stools = furniture.filter(item => item.kind === 'cafe_chair');
  const ctx = recordingCanvas() as unknown as CanvasRenderingContext2D;
  const emitted: Texture[] = [];
  const emit: SpriteEmitter = texture => emitted.push(texture);
  const anchors: IsoPoint[] = [];
  cache.emitItem(emit, table, { theme });
  cache.emitItem(emit, table, { theme, tick: 2000 });
  expect(emitted[1]).toBe(emitted[0]);
  const tableTexture = emitted[0];
  emitted.length = 0;
  for (const stool of stools) {
    const sitter = vi.fn();
    drawFurniture(ctx, iso, stool, { theme, drawSitter: sitter });
    cache.emitItem(emit, stool, {
      theme,
      drawSitter(point) {
        expect(emitted).toHaveLength(anchors.length + 1);
        expect(sitter).toHaveBeenCalledWith(point);
        anchors.push(point);
      },
    });
  }
  expect(anchors).toHaveLength(2);
  expect(anchors[0]).not.toEqual(anchors[1]);
  expect(emitted[0]).toBe(emitted[1]);
  expect(emitted[0]).not.toBe(tableTexture);
  cache.clear();
});

it('interleaves split-layer chair sitters and pet props in exact facing and depth order', () => {
  const iso = createRoomIso();
  const cache = new FurnitureTextures(iso);
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('gpu-split-test');

  const log: string[] = [];
  const emitted: Array<{ texture: Texture; x: number; y: number }> = [];
  const emit: SpriteEmitter = (texture, x, y) => {
    emitted.push({ texture, x, y });
    log.push(`sprite:${emitted.length - 1}`);
  };

  // 1. Coral chair: south draws back -> seat -> sitter; north draws seat -> sitter -> back
  const coralBase: FurnitureRect = {
    id: 'coral-1',
    kind: 'coral_chair',
    col: 12,
    row: 8,
    width: 1,
    height: 1,
    facing: 'south',
  };
  const sitterPts: IsoPoint[] = [];
  cache.emitItem(emit, coralBase, {
    theme,
    drawSitter: (pt) => {
      sitterPts.push(pt);
      log.push('sitter');
    },
  });
  expect(log).toEqual(['sprite:0', 'sprite:1', 'sitter']);
  expect(emitted[0]!.texture).not.toBe(emitted[1]!.texture);

  log.length = 0;
  cache.emitItem(emit, { ...coralBase, id: 'coral-2', facing: 'north' }, {
    theme,
    drawSitter: (pt) => {
      sitterPts.push(pt);
      log.push('sitter');
    },
  });
  expect(log).toEqual(['sprite:2', 'sitter', 'sprite:3']);
  expect(sitterPts[0]).toEqual(sitterPts[1]);

  // 2. Blue swivel chair: south (frontFaceHidden=false) draws seat -> sitter -> back; north draws back -> seat -> sitter
  const blueChair: FurnitureRect = {
    id: 'blue-1',
    kind: 'blue_swivel_chair',
    col: 14,
    row: 8,
    width: 1,
    height: 1,
    facing: 'south',
  };
  log.length = 0;
  cache.emitItem(emit, blueChair, {
    theme,
    drawSitter: () => { log.push('sitter'); },
  });
  expect(log).toEqual(['sprite:4', 'sitter', 'sprite:5']);

  log.length = 0;
  cache.emitItem(emit, { ...blueChair, id: 'blue-2', facing: 'north' }, {
    theme,
    drawSitter: () => { log.push('sitter'); },
  });
  expect(log).toEqual(['sprite:6', 'sprite:7', 'sitter']);

  // 3. Workstation emitChair: south draws seat -> sitter -> back; north draws back -> seat -> sitter
  log.length = 0;
  cache.emitChair(emit, { col: 10, row: 7 }, 0xa8a8a8, () => { log.push('sitter'); }, 'south');
  expect(log).toEqual(['sprite:8', 'sitter', 'sprite:9']);
  log.length = 0;
  cache.emitChair(emit, { col: 10, row: 7 }, 0xa8a8a8, () => { log.push('sitter'); }, 'north');
  expect(log).toEqual(['sprite:10', 'sprite:11', 'sitter']);

  // 4. Cat tree with perching pet emits tree then calls drawPet and animates pom-pom swing
  const catTree = floorplan.furniture.find(item => item.kind === 'cat_tree')!;
  log.length = 0;
  const catTreeIdx0 = emitted.length;
  cache.emitItem(emit, catTree, { theme, tick: 0, drawPet: () => { log.push('pet'); } });
  expect(log).toEqual([`sprite:${catTreeIdx0}`, 'pet']);

  const catTreeIdx1 = emitted.length;
  cache.emitItem(emit, catTree, { theme, tick: 345, drawPet: () => { log.push('pet'); } });
  expect(emitted[catTreeIdx1]!.texture).not.toBe(emitted[catTreeIdx0]!.texture);

  // 5. Pet bed with napping pet emits base -> drawPet -> floating Zzz front rim (when tick > 0)
  const petBed = floorplan.furniture.find(item => item.kind === 'pet_bed')!;
  log.length = 0;
  const bedIdx0 = emitted.length;
  cache.emitItem(emit, petBed, { theme, tick: 0, drawPet: () => { log.push('pet'); } });
  expect(log).toEqual([`sprite:${bedIdx0}`, 'pet']);

  log.length = 0;
  const bedIdx1 = emitted.length;
  cache.emitItem(emit, petBed, { theme, tick: 200, drawPet: () => { log.push('pet'); } });
  expect(log).toEqual([`sprite:${bedIdx1}`, 'pet', `sprite:${bedIdx1 + 1}`]);
  // Rim uses a dedicated dynamic slot, separate from the static atlas source
  expect(emitted[bedIdx1 + 1]!.texture.source).not.toBe(emitted[bedIdx1]!.texture.source);

  cache.clear();
});

it('shares appliances across rooms and frees private animation slots when a project closes', () => {
  const cache = new FurnitureTextures(createRoomIso());
  const plan = createFloorplan();
  const first = generateProjectTheme('first');
  const second = generateProjectTheme('second');
  const emitted: Texture[] = [];
  const emit: SpriteEmitter = texture => { emitted.push(texture); };
  const coffee = plan.furniture.find(item => item.kind === 'coffee_bar')!;
  const lamp = plan.furniture.find(item => item.kind === 'lava_lamp')!;
  for (const theme of [first, second]) {
    cache.emitItem(emit, coffee, { theme, tick: 200 });
    cache.emitItem(emit, lamp, { theme, tick: 200 });
  }
  expect(emitted[0]).toBe(emitted[2]);
  expect(emitted[1]).not.toBe(emitted[3]);
  cache.releaseTheme(first);
  expect(emitted[1].destroyed).toBe(true);
  expect(emitted[0].destroyed).toBe(false);
  expect(emitted[3].destroyed).toBe(false);
  cache.clear();
  expect(emitted.every(texture => texture.destroyed)).toBe(true);
});

it('isolates dynamic animated prop slots from static atlas pages and flushes only dirty slots', () => {
  const iso = createRoomIso();
  const cache = new FurnitureTextures(iso);
  const floorplan = createFloorplan();
  const theme = generateProjectTheme('gpu-dynamic-test');

  const emitted: Array<{ texture: Texture; x: number; y: number }> = [];
  const emit: SpriteEmitter = (texture, x, y) => {
    emitted.push({ texture, x, y });
  };

  const bookshelf = floorplan.furniture.find(item => item.kind === 'bookshelf')!;
  const lavaLamp = floorplan.furniture.find(item => item.kind === 'lava_lamp')!;

  cache.emitItem(emit, bookshelf, { theme, tick: 0 });
  cache.emitItem(emit, lavaLamp, { theme, tick: 0, qa: 'neutral' });
  const staticTex = emitted[0]!.texture;
  const dynamicTex = emitted[1]!.texture;
  expect(dynamicTex.source).not.toBe(staticTex.source);

  const staticUpdate = vi.spyOn(staticTex.source, 'update');
  const dynamicUpdate = vi.spyOn(dynamicTex.source, 'update');

  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);
  expect(dynamicUpdate).toHaveBeenCalledTimes(1);

  // Within same 180ms frame bucket: neither static nor dynamic updates
  cache.emitItem(emit, lavaLamp, { theme, tick: 179, qa: 'neutral' });
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);
  expect(dynamicUpdate).toHaveBeenCalledTimes(1);

  // Crossing 180ms bucket: ONLY dynamic slot updates; static atlas page is untouched
  cache.emitItem(emit, lavaLamp, { theme, tick: 180, qa: 'neutral' });
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);
  expect(dynamicUpdate).toHaveBeenCalledTimes(2);

  // Immediate invalidation on QA state change inside same bucket
  cache.emitItem(emit, lavaLamp, { theme, tick: 190, qa: 'pass' });
  cache.flush();
  expect(staticUpdate).toHaveBeenCalledTimes(1);
  expect(dynamicUpdate).toHaveBeenCalledTimes(3);

  // clear() destroys both static and dynamic GPU textures/sources
  cache.clear();
  expect(staticTex.destroyed).toBe(true);
  expect(dynamicTex.destroyed).toBe(true);
});
