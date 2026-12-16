import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { CharacterAppearance } from '../simulation/seed.ts';
import type { Facing, PetMode, PetSpecies } from '../simulation/studioSim.ts';
import {
  characterFrame, characterVariant, drawCharacterFrame, type CharacterPose, type IsoDir,
} from './assets/character.ts';
import { drawPetFrame, petFrame } from './assets/pet.ts';
import { RENDER_SCALE } from './roomLayout.ts';

const FRAME_WIDTH = 40;
const FRAME_HEIGHT = 32;
const ANCHOR_X = 20;
const ANCHOR_Y = 26;
const COLUMNS = 16;
const ROWS = 8;
const FRAMES_PER_PAGE = COLUMNS * ROWS;

export interface EntitySpriteDraw {
  texture: Texture;
  dx: number;
  dy: number;
  scale: number;
}

interface AtlasPage {
  ctx: CanvasRenderingContext2D;
  source: CanvasSource | null;
  dirty: boolean;
}

interface FrameRect {
  page: AtlasPage;
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  draw: EntitySpriteDraw | null;
}

/** Build frames on demand from the original art. Identical appearances share frames. */
export class EntitySpriteSheet {
  private readonly pages: AtlasPage[] = [];
  private readonly frames = new Map<string, FrameRect>();
  private readonly variants = new WeakMap<CharacterAppearance, number>();

  drawCharacter(ctx: CanvasRenderingContext2D, x: number, y: number, appearance: CharacterAppearance,
    dir: IsoDir, pose: CharacterPose, tick: number): void {
    const sprite = this.resolveCharacterFrame(appearance, dir, pose, tick);
    this.blit(ctx, sprite, x, y);
  }

  drawPet(ctx: CanvasRenderingContext2D, x: number, y: number, species: PetSpecies,
    facing: Facing, mode: PetMode, tick: number): void {
    const sprite = this.resolvePetFrame(species, facing, mode, tick);
    this.blit(ctx, sprite, x, y);
  }

  getCharacterSprite(appearance: CharacterAppearance, dir: IsoDir, pose: CharacterPose,
    tick: number): EntitySpriteDraw {
    return this.getSpriteDraw(this.resolveCharacterFrame(appearance, dir, pose, tick));
  }

  getPetSprite(species: PetSpecies, facing: Facing, mode: PetMode, tick: number): EntitySpriteDraw {
    return this.getSpriteDraw(this.resolvePetFrame(species, facing, mode, tick));
  }

  flush(): void {
    for (const page of this.pages) {
      if (page.dirty && page.source) {
        page.source.update();
        page.dirty = false;
      }
    }
  }

  private resolveCharacterFrame(appearance: CharacterAppearance, dir: IsoDir,
    pose: CharacterPose, tick: number): FrameRect {
    let variant = this.variants.get(appearance);
    if (variant === undefined) {
      variant = characterVariant(appearance);
      this.variants.set(appearance, variant);
    }
    const frame = characterFrame(dir, pose, tick);
    const key = `character:${variant}:${dir}:${pose}:${frame.step}:${frame.beat}:${+frame.blink}:${frame.sipLift}:${frame.effect}`;
    return this.frames.get(key) ?? this.addFrame(key, (page, x, y) =>
      drawCharacterFrame(page, x, y, variant, dir, pose, frame));
  }

  private resolvePetFrame(species: PetSpecies, facing: Facing, mode: PetMode,
    tick: number): FrameRect {
    const frame = petFrame(facing, mode, tick);
    const key = `pet:${species}:${frame.mode}:${+frame.flipX}:${+frame.blink}:${+frame.earTwitch}:${frame.step}:${frame.tailWag}:${frame.hop}:${frame.beat}:${frame.effect}:${frame.zBob}`;
    return this.frames.get(key) ?? this.addFrame(key, (page, x, y) =>
      drawPetFrame(page, x, y, species, frame));
  }

  private addFrame(key: string, paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void): FrameRect {
    const index = this.frames.size % FRAMES_PER_PAGE;
    if (index === 0) {
      const canvas = document.createElement('canvas');
      canvas.width = COLUMNS * FRAME_WIDTH;
      canvas.height = ROWS * FRAME_HEIGHT;
      this.pages.push({ ctx: canvas.getContext('2d')!, source: null, dirty: false });
    }
    const page = this.pages[this.pages.length - 1]!;
    const x = (index % COLUMNS) * FRAME_WIDTH;
    const y = Math.floor(index / COLUMNS) * FRAME_HEIGHT;
    page.ctx.save();
    page.ctx.beginPath();
    page.ctx.rect(x, y, FRAME_WIDTH, FRAME_HEIGHT);
    page.ctx.clip();
    paint(page.ctx, x + ANCHOR_X, y + ANCHOR_Y);
    page.ctx.restore();
    page.dirty = true;
    const sprite: FrameRect = { page, canvas: page.ctx.canvas, x, y, draw: null };
    this.frames.set(key, sprite);
    return sprite;
  }

  private getSpriteDraw(sprite: FrameRect): EntitySpriteDraw {
    if (sprite.draw) {
      return sprite.draw;
    }
    let source = sprite.page.source;
    if (!source) {
      source = new CanvasSource({
        resource: sprite.canvas,
        scaleMode: 'nearest',
        resolution: 1,
        autoGenerateMipmaps: false,
      });
      sprite.page.source = source;
    }
    const texture = new Texture({
      source,
      frame: new Rectangle(sprite.x, sprite.y, FRAME_WIDTH, FRAME_HEIGHT),
    });
    sprite.draw = {
      texture,
      dx: -ANCHOR_X * RENDER_SCALE,
      dy: -ANCHOR_Y * RENDER_SCALE,
      scale: RENDER_SCALE,
    };
    return sprite.draw;
  }

  private blit(ctx: CanvasRenderingContext2D, sprite: FrameRect, x: number, y: number) {
    ctx.drawImage(
      sprite.canvas,
      sprite.x,
      sprite.y,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      Math.round(x) - ANCHOR_X * RENDER_SCALE,
      Math.round(y) - ANCHOR_Y * RENDER_SCALE,
      FRAME_WIDTH * RENDER_SCALE,
      FRAME_HEIGHT * RENDER_SCALE,
    );
  }

  clear(): void {
    for (const frame of this.frames.values()) {
      frame.draw?.texture.destroy(false);
    }
    for (const page of this.pages) {
      page.source?.destroy();
    }
    this.frames.clear();
    this.pages.length = 0;
  }
}
