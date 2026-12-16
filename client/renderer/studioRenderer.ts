import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Provider } from '../../shared/protocol.ts';
import { FURNITURE_CATALOG } from '../../shared/furnitureCatalog.ts';
import type { ChairSitSlot } from '../../shared/layoutSchema.ts';
import type { Floorplan } from '../simulation/floorplan.ts';
import { generateProjectTheme } from '../simulation/seed.ts';
import type {
  DeveloperEntity,
  PetEntity,
  ProjectRoomSim,
  StudioFxEvent,
  StudioSimulation,
  SubAgentEntity,
} from '../simulation/studioSim.ts';
import { characterFrame, type CharacterPose, type IsoDir } from './assets/character.ts';
import { petFrame } from './assets/pet.ts';
import { OverlaySpriteTextures, ringTint } from './bubbleTextures.ts';
import { drawInDepthOrder, feet, type DrawItem, type Footprint } from './depthOrder.ts';
import { EntitySpriteSheet } from './entitySpriteSheet.ts';
import { FrameState, intersectsRoom, roomHasTarget, roomIsBusy } from './frameState.ts';
import { FurnitureTextures } from './furnitureTextures.ts';
import { SpritePool } from './gpuAtlas.ts';
import { createRoomIso, simTileToLocal, type IsoProjection } from './isometric.ts';
import { resolveLayoutEffects } from './layoutEffects.ts';
import { ParticleSystem } from './particles.ts';
import { bindRenderLoop } from './renderLoop.ts';
import type { AtmosphereTime } from './renderTypes.ts';
import {
  clearWallOverlayCaches,
  drawRoomArchitecture,
  emitCachedWallFixtureSprites,
  getFrontCutawayRimTexture,
  getWindowShaftsTexture,
  wallFixturesFrameKey,
} from './roomArchitecture.ts';
import {
  DIORAMA_CANVAS_H,
  DIORAMA_CANVAS_W,
  ISO_ORIGIN_X,
  RENDER_SCALE,
  ROOM_GAP_X,
  ROOM_GAP_Y,
} from './roomLayout.ts';
import {
  ISO_PALETTES,
  facingToIsoDir,
  getGlowTexture,
  resolveDeveloperPose,
} from './spriteAtlas.ts';

export type AtmosphereMode = 'auto' | AtmosphereTime;

function chairSitterDirection(chair: ChairSitSlot): IsoDir {
  const facing = chair.facing ?? 'south';
  // The blue swivel chair's unrotated seat faces the back of the room.
  return chair.kind === 'blue_swivel_chair'
    ? ({ north: 'sw', east: 'nw', south: 'ne', west: 'se' } as const)[facing]
    : ({ north: 'ne', east: 'se', south: 'sw', west: 'nw' } as const)[facing];
}

export interface SelectedEntityInfo {
  id: string;
  entityType: 'developer' | 'subagent' | 'pet';
  provider: Provider | 'pet';
  badge: string;
  name: string;
  harness: string;
  role: string;
  model: string;
  projectId: string;
  projectLabel: string;
  divisionLabel: string;
  stateLabel: string;
  startedAt: number;
  stateChangedAt: number;
  activityText: string;
  petId?: string;
}

export interface SelectedAnchorPayload {
  entity: SelectedEntityInfo;
  screenX: number;
  screenY: number;
}

export interface StudioRendererCallbacks {
  onFrameProfile?: (updateMs: number, renderMs: number, drawn: boolean) => void;
  onSelectEntity?: (entity: SelectedEntityInfo | null) => void;
  onSelectedAnchor?: (payload: SelectedAnchorPayload | null) => void;
  onHoverAnchor?: (payload: SelectedAnchorPayload | null) => void;
  onFxEvent?: (event: StudioFxEvent) => void;
}

interface RoomRenderSlot {
  projectId: string;
  offsetX: number;
  offsetY: number;
  archCanvas: HTMLCanvasElement | null;
  archSprite: Sprite;
  archCacheKey: string;
  worldContainer: Container;
  spritePool: SpritePool;
  worldFrame: FrameState;
  theme: ProjectRoomSim['theme'];
  hitBoxes: HitBox[];
  labelText: Text;
  lavaGlows: Sprite[];
  qaGlow: Sprite;
  lampGlows: Sprite[];
}

interface HitBox {
  entity: SelectedEntityInfo;
  worldX: number;
  worldY: number;
  rx: number;
  top: number;
  bot: number;
}

const MIN_ZOOM = 0.5 / RENDER_SCALE;
const MAX_ZOOM = 2.8 / RENDER_SCALE;

function resolveClockTime(mode: AtmosphereMode): AtmosphereTime {
  if (mode !== 'auto') {
    return mode;
  }
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 16) return 'morning';
  if (hour >= 16 && hour < 19) return 'sunset';
  return 'night';
}

function formatHarnessLabel(provider: Provider): string {
  if (provider === 'codex') return 'Codex Desktop Harness';
  if (provider === 'antigravity') return 'Antigravity Desktop Harness';
  return 'Demo Showcase Harness';
}

function formatDivisionLabel(division: string): string {
  switch (division) {
    case 'planning':
      return 'PLANNING';
    case 'qa':
      return 'QA LAB';
    case 'lounge':
      return 'LOUNGE';
    default:
      return 'DEV DEN';
  }
}

function formatPetActivity(pet: PetEntity): { state: string; detail: string } {
  switch (pet.mode) {
    case 'scratch':
      return { state: 'Scratching', detail: 'Scratching sisal cat tree post' };
    case 'perch':
      return { state: 'Perching', detail: 'Batting pom-pom toy on cat tree perch' };
    case 'bed_nap':
      return { state: 'Sleeping', detail: 'Curled up sleeping in plush pet bed' };
    case 'eat':
      return { state: 'Eating', detail: 'Munching kibble & sipping at oak bowls' };
    case 'play':
      return { state: 'Playing', detail: 'Playing excitedly with squeaky bone & toys' };
    case 'happy':
      return {
        state: 'Happy ♥',
        detail:
          pet.species === 'cat'
            ? 'Purring happily after being petted!'
            : 'Tail wagging at maximum speed!',
      };
    case 'nap':
      return { state: 'Napping', detail: 'Taking a cozy studio nap' };
    case 'groom':
      return { state: 'Grooming', detail: 'Licking paws & tidying up fur' };
    case 'walking':
      return { state: 'Roaming', detail: 'Strolling across the studio floor' };
    default:
      return { state: 'Relaxing', detail: 'Hanging out in the Cozy Lounge' };
  }
}

function createStandbyRoom(floorplan: Floorplan): ProjectRoomSim {
  const projectId = 'standby://agent-studio';
  const theme = generateProjectTheme(projectId, floorplan.petSpots.length);
  const tree = floorplan.petInteractions.find(spot => spot.furnitureKind === 'cat_tree')!;
  const toys = floorplan.petInteractions.find(spot => spot.furnitureKind === 'pet_toys')!;
  const catSpot = tree.standTile;
  const dogSpot = toys.standTile;

  return {
    projectId,
    projectLabel: 'agent-studio (awaiting sessions)',
    theme,
    developers: new Map(),
    subAgents: new Map(),
    qaLedState: 'neutral',
    pets: [
      {
        id: 'cat',
        species: 'cat',
        name: 'Mochi',
        projectId,
        x: catSpot.col,
        y: catSpot.row,
        tile: { ...catSpot },
        path: [],
        facing: 'right',
        mode: 'scratch',
        targetInteractionId: null,
        activeInteractionId: tree.id,
        nextRoamAtMs: Number.MAX_SAFE_INTEGER,
        happyUntilMs: 0,
        animClockMs: 0,
      },
      {
        id: 'dog',
        species: 'dog',
        name: 'Biscuit',
        projectId,
        x: dogSpot.col,
        y: dogSpot.row,
        tile: { ...dogSpot },
        path: [],
        facing: 'right',
        mode: 'play',
        targetInteractionId: null,
        activeInteractionId: toys.id,
        nextRoamAtMs: Number.MAX_SAFE_INTEGER,
        happyUntilMs: 0,
        animClockMs: 0,
      },
    ],
  };
}

export class StudioRenderer {
  private readonly host: HTMLElement;
  private readonly sim: StudioSimulation;
  private readonly callbacks: StudioRendererCallbacks;
  private readonly iso: IsoProjection;
  private standbyRoom: ProjectRoomSim;
  private effectPoints: ReturnType<typeof resolveLayoutEffects>;

  private app: Application | null = null;
  private unbindRenderLoop?: () => void;
  private readonly skyLayer = new Graphics();
  private readonly viewport = new Container();
  private readonly roomLayer = new Container();
  private readonly worldLayer = new Container();
  private readonly fxLayer = new Container();
  private readonly lightingLayer = new Container();
  private readonly weatherOverlay = new Graphics();
  private readonly atmosphereTint = new Graphics();
  private readonly particles = new ParticleSystem();

  private readonly screenFrame = new FrameState();
  private readonly roomSlots = new Map<string, RoomRenderSlot>();
  private hitBoxes: HitBox[] = [];

  private atmosphereMode: AtmosphereMode = 'auto';
  private rainEnabled = false;
  private showCarpets = true;
  private showPets = true;
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private followKey: string | null = null;

  private camX = 0;
  private camY = 0;
  private camZoom = 1.65 / RENDER_SCALE;
  private fittedLayout = '';
  private dragging = false;
  private editing = false;
  private dragMoved = false;
  private dragLastX = 0;
  private dragLastY = 0;

  private steamTimerMs = 0;
  private clockMs = 0;
  private readonly entitySprites = new EntitySpriteSheet();
  private readonly overlaySprites = new OverlaySpriteTextures();
  private readonly furnitureTextures: FurnitureTextures;
  private destroyed = false;

  constructor(
    host: HTMLElement,
    sim: StudioSimulation,
    callbacks: StudioRendererCallbacks = {},
  ) {
    this.host = host;
    this.sim = sim;
    this.callbacks = callbacks;
    this.iso = createRoomIso();
    this.furnitureTextures = new FurnitureTextures(this.iso);
    this.standbyRoom = createStandbyRoom(this.sim.floorplan);
    this.effectPoints = resolveLayoutEffects(this.sim.floorplan, this.iso);
  }

  public async init(): Promise<void> {
    const app = new Application();
    await app.init({
      autoStart: false,
      width: this.host.clientWidth,
      height: this.host.clientHeight,
      backgroundColor: 0x141024,
      antialias: false,
      roundPixels: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.imageRendering = 'pixelated';
    this.host.appendChild(app.canvas);

    // 6-layer PixiJS scene graph
    this.fxLayer.addChild(this.particles.graphics);
    this.viewport.addChild(this.roomLayer);
    this.viewport.addChild(this.worldLayer);
    this.viewport.addChild(this.fxLayer);
    this.viewport.addChild(this.lightingLayer);

    app.stage.addChild(this.skyLayer);
    app.stage.addChild(this.viewport);
    app.stage.addChild(this.atmosphereTint);
    app.stage.addChild(this.weatherOverlay);

    this.attachPointerListeners(app.canvas);

    this.unbindRenderLoop = bindRenderLoop(app, this.host, dtMs => this.onFrame(dtMs), () => {
      this.dragging = false;
      this.hoveredId = null;
      this.callbacks.onHoverAnchor?.(null);
      this.particles.clear();
      // Deliver any pending interactions without replaying old particles on resume.
      for (const fx of this.sim.drainFxEvents()) this.callbacks.onFxEvent?.(fx);
    }, this.callbacks.onFrameProfile);
  }

  public setAtmosphere(mode: AtmosphereMode): void {
    this.atmosphereMode = mode;
  }

  public setRain(enabled: boolean): void {
    this.rainEnabled = enabled;
  }

  public setShowCarpets(show: boolean): void {
    this.showCarpets = show;
  }

  public setShowPets(show: boolean): void {
    this.showPets = show;
    this.sim.setPetsEnabled(show);
  }

  public setSelectedId(id: string | null): void {
    this.selectedId = id;
    if (!id) {
      this.followKey = null;
      this.callbacks.onSelectEntity?.(null);
      this.callbacks.onSelectedAnchor?.(null);
    }
  }

  public setFollowKey(key: string | null): void {
    this.followKey = key;
  }

  // The editor has its own camera. Keep the live transform and follow target
  // intact while simulation, notifications and room membership keep updating.
  public setEditing(editing: boolean): void {
    this.editing = editing;
    this.dragging = false;
    this.hoveredId = null;
  }

  public resetCamera(): void {
    this.followKey = null;
    this.fitCameraToRooms();
  }

  public focusDeveloper(key: string): void {
    this.selectedId = key;
    this.followKey = key;
  }

  private clearRoomSlots(): void {
    for (const slot of this.roomSlots.values()) {
      this.disposeSlot(slot);
    }
    this.roomSlots.clear();
  }

  public replaceFloorplan(plan: Floorplan): void {
    this.sim.replaceFloorplan(plan);
    this.standbyRoom = createStandbyRoom(plan);
    this.effectPoints = resolveLayoutEffects(plan, this.iso);
    this.hitBoxes = [];
    this.steamTimerMs = 0;
    this.particles.clear();
    this.clearRoomSlots();
    this.furnitureTextures.clear();
    clearWallOverlayCaches();
  }

  public destroy(): void {
    this.destroyed = true;
    this.unbindRenderLoop?.();
    this.clearRoomSlots();
    this.furnitureTextures.clear();
    clearWallOverlayCaches();
    this.entitySprites.clear();
    this.overlaySprites.clear();
    this.particles.destroy();
    if (this.app) {
      this.detachPointerListeners(this.app.canvas);
      this.app.destroy(true, { children: true });
      this.app = null;
    }
  }

  private getActiveRooms(): ProjectRoomSim[] {
    const live = this.sim.getRooms();
    return live.length > 0 ? live : [this.standbyRoom];
  }

  private onFrame(dtMs: number): boolean {
    if (!this.app || this.destroyed) return false;
    const nowMs = Date.now();
    this.clockMs += dtMs;

    // Tick simulation + standby pets
    this.sim.tick(dtMs, nowMs);
    for (const pet of this.standbyRoom.pets) {
      pet.animClockMs += dtMs;
      if (pet.mode === 'happy' && nowMs >= pet.happyUntilMs) {
        pet.mode = pet.species === 'cat' ? 'scratch' : 'play';
      }
    }

    const rooms = this.getActiveRooms();
    const timeMode = resolveClockTime(this.atmosphereMode);

    this.syncRoomSlots(rooms);
    const { width, height } = this.app.screen;
    const layout = `${rooms.length}:${width}:${height}`;
    if (layout !== this.fittedLayout && width > 0 && height > 0) {
      // A project can arrive in the background. Preserve the user's view on exit.
      if (!this.editing || !this.fittedLayout) this.fitCameraToRooms();
      this.fittedLayout = layout;
    }

    // Drain FX events from simulation
    for (const fx of this.sim.drainFxEvents()) {
      if (
        !this.showPets &&
        (fx.type === 'pet_heart' || (fx.type === 'state_sfx' && fx.sfx === 'pet'))
      ) {
        continue;
      }
      this.handleFxEvent(fx);
      this.callbacks.onFxEvent?.(fx);
    }

    // The opaque editor covers the live scene. Simulation and alerts still run.
    if (this.editing) {
      this.particles.clear();
      this.app.ticker.maxFPS = 15;
      return false;
    }

    // Use the last published anchor so culling sees the same camera as Pixi.
    this.updateFollowCamera(dtMs);
    const cameraX = Math.round(this.camX);
    const cameraY = Math.round(this.camY);
    this.viewport.position.set(cameraX, cameraY);
    this.viewport.scale.set(this.camZoom);
    this.screenFrame.record(width, height, cameraX, cameraY, this.camZoom, timeMode, this.rainEnabled);
    let dirty = this.rainEnabled;
    let busy = this.dragging || this.rainEnabled || this.hoveredId !== null;
    this.steamTimerMs += dtMs;
    const steam = this.steamTimerMs >= 420 ? this.effectPoints.steam : null;
    if (steam) this.steamTimerMs = 0;

    this.hitBoxes.length = 0;
    for (const room of rooms) {
      const slot = this.roomSlots.get(room.projectId)!;
      const visible = intersectsRoom(cameraX + slot.offsetX * this.camZoom,
        cameraY + slot.offsetY * this.camZoom, this.camZoom, width, height);
      this.screenFrame.record(room.projectId, slot.offsetX, slot.offsetY, visible);
      if (slot.worldContainer.visible !== visible) {
        slot.worldContainer.visible = slot.archSprite.visible = slot.labelText.visible = visible;
        slot.qaGlow.visible = visible;
        for (const glow of slot.lavaGlows) glow.visible = visible;
        for (const glow of slot.lampGlows) glow.visible = visible;
      }
      // A hotbar click can target a room that has never been drawn.
      if (!visible && !roomHasTarget(room, this.followKey) && !roomHasTarget(room, this.selectedId)) continue;
      if (visible && steam) this.particles.spawnCoffeeSteam(slot.offsetX + steam.x, slot.offsetY + steam.y);
      if (visible && roomIsBusy(room)) busy = true;
      if (this.renderRoomSlot(room, slot, timeMode) && visible) dirty = true;
    }
    this.furnitureTextures.flush();
    this.entitySprites.flush();
    this.overlaySprites.flush();
    if (this.particles.update(dtMs)) dirty = true;
    if (this.screenFrame.finish()) {
      this.drawSkyBackdrop(timeMode);
      this.drawAtmosphereOverlay(timeMode);
      dirty = true;
    }
    if (dirty) this.drawWeatherOverlay();
    this.app.ticker.maxFPS = busy || this.followKey ? 30 : 15;

    // Update Hover Floating Tooltip anchor (separate from Click Inspector Drawer)
    if (this.hoveredId && this.hoveredId !== this.selectedId) {
      const hovered = this.hitBoxes.find((h) => h.entity.id === this.hoveredId);
      if (hovered) {
        this.callbacks.onHoverAnchor?.({
          entity: hovered.entity,
          screenX: this.camX + hovered.worldX * this.camZoom,
          screenY: this.camY + hovered.worldY * this.camZoom,
        });
      } else {
        this.callbacks.onHoverAnchor?.(null);
      }
    } else {
      this.callbacks.onHoverAnchor?.(null);
    }

    // Update Selected Entity anchor
    if (this.selectedId) {
      const found = this.hitBoxes.find((h) => h.entity.id === this.selectedId);
      if (found) {
        const screenX = this.camX + found.worldX * this.camZoom;
        const screenY = this.camY + found.worldY * this.camZoom;
        this.callbacks.onSelectedAnchor?.({
          entity: found.entity,
          screenX,
          screenY,
        });
      } else {
        this.selectedId = null;
        this.followKey = null;
        this.callbacks.onSelectEntity?.(null);
        this.callbacks.onSelectedAnchor?.(null);
      }
    }
    return dirty;
  }

  private handleFxEvent(fx: StudioFxEvent): void {
    const slot = this.roomSlots.get(fx.projectId);
    if (!slot) return;

    if (fx.type === 'confetti') {
      const loc = simTileToLocal(fx.x, fx.y);
      const pt = this.iso.pt(loc.dc + 0.5, loc.dr + 0.5, 10);
      this.particles.spawnConfetti(slot.offsetX + pt.x, slot.offsetY + pt.y);
    } else if (fx.type === 'pet_heart') {
      const loc = simTileToLocal(fx.x, fx.y);
      const pt = this.iso.pt(loc.dc + 0.5, loc.dr + 0.5, 6);
      this.particles.spawnHearts(slot.offsetX + pt.x, slot.offsetY + pt.y);
    } else if (fx.type === 'subagent_spawn' || fx.type === 'subagent_despawn') {
      const loc = simTileToLocal(fx.x, fx.y);
      const pt = this.iso.pt(loc.dc + 0.5, loc.dr + 0.5, 8);
      this.particles.spawnPuff(
        slot.offsetX + pt.x,
        slot.offsetY + pt.y,
        fx.type === 'subagent_spawn' ? 0x5eead4 : 0xc4b5fd,
      );
    }
  }

  private syncRoomSlots(rooms: ProjectRoomSim[]): void {
    const activeIds = new Set(rooms.map((r) => r.projectId));
    for (const [id, slot] of this.roomSlots.entries()) {
      if (!activeIds.has(id)) {
        this.disposeSlot(slot);
        this.roomSlots.delete(id);
      }
    }

    const cols = rooms.length <= 1 ? 1 : rooms.length <= 4 ? 2 : 3;
    // On narrower screens nest the two diamonds in each other's empty corners.
    const screen = this.app!.screen;
    const stagger = rooms.length === 2 && screen.width / screen.height < 1.58;
    rooms.forEach((room, idx) => {
      const gridCol = idx % cols;
      const gridRow = Math.floor(idx / cols);
      const offsetX = stagger ? (1 - idx) * 190 * RENDER_SCALE : gridCol * (DIORAMA_CANVAS_W + ROOM_GAP_X);
      const offsetY = stagger ? idx * (DIORAMA_CANVAS_H - 116 * RENDER_SCALE) : gridRow * (DIORAMA_CANVAS_H + ROOM_GAP_Y);

      let slot = this.roomSlots.get(room.projectId);
      // A session may end and restart under the same project ID between ticks.
      if (slot && slot.theme !== room.theme) {
        this.disposeSlot(slot);
        slot = undefined;
      }
      if (!slot) {
        slot = this.createRoomSlot(room, offsetX, offsetY);
        this.roomSlots.set(room.projectId, slot);
      } else {
        if (slot.offsetX !== offsetX || slot.offsetY !== offsetY) {
          const dx = offsetX - slot.offsetX;
          const dy = offsetY - slot.offsetY;
          for (const hb of slot.hitBoxes) {
            hb.worldX += dx;
            hb.worldY += dy;
          }
          slot.offsetX = offsetX;
          slot.offsetY = offsetY;
        }
        slot.archSprite.position.set(offsetX, offsetY);
        slot.worldContainer.position.set(offsetX, offsetY);
        slot.labelText.text = room.projectLabel;
      }
      const labelX = stagger && idx === 0 ? ISO_ORIGIN_X + 60 * RENDER_SCALE : 16 * RENDER_SCALE;
      slot.labelText.position.set(offsetX + labelX, offsetY + 10 * RENDER_SCALE);
    });
  }

  private createRoomSlot(
    room: ProjectRoomSim,
    offsetX: number,
    offsetY: number,
  ): RoomRenderSlot {
    const archSprite = new Sprite();
    archSprite.position.set(offsetX, offsetY);
    this.roomLayer.addChild(archSprite);

    const worldContainer = new Container();
    worldContainer.position.set(offsetX, offsetY);
    this.worldLayer.addChild(worldContainer);
    const spritePool = new SpritePool(worldContainer);

    const labelText = new Text({
      text: room.projectLabel,
      style: {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: 11 * RENDER_SCALE,
        fontWeight: 'bold',
        fill: 0xe2e8f0,
        dropShadow: { color: 0x090b12, distance: RENDER_SCALE, alpha: 0.95, blur: 0 },
      },
    });
    labelText.position.set(offsetX + 16 * RENDER_SCALE, offsetY + 10 * RENDER_SCALE);
    this.roomLayer.addChild(labelText);

    // WebGL additive glow halos
    const glowTex = getGlowTexture();
    const makeGlow = (tint: number, scale: number) => {
      const s = new Sprite(glowTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = tint;
      s.scale.set(scale * RENDER_SCALE);
      this.lightingLayer.addChild(s);
      return s;
    };

    const lavaGlows = this.effectPoints.lavaGlows.map(() => makeGlow(room.theme.lavaLamp.glowHex, 0.9));
    const qaGlow = makeGlow(0x4ade80, 0.85);
    const lampGlows = this.effectPoints.lamps.map(({ tint, scale }) => makeGlow(tint, scale));

    return {
      projectId: room.projectId,
      offsetX,
      offsetY,
      archCanvas: null,
      archSprite,
      archCacheKey: '',
      worldContainer,
      spritePool,
      worldFrame: new FrameState(),
      theme: room.theme,
      hitBoxes: [],
      labelText,
      lavaGlows,
      qaGlow,
      lampGlows,
    };
  }

  private disposeSlot(slot: RoomRenderSlot): void {
    this.roomLayer.removeChild(slot.archSprite);
    this.roomLayer.removeChild(slot.labelText);
    this.worldLayer.removeChild(slot.worldContainer);
    this.lightingLayer.removeChild(slot.qaGlow);
    for (const g of [...slot.lavaGlows, ...slot.lampGlows]) {
      this.lightingLayer.removeChild(g);
      g.destroy();
    }
    if (slot.archCanvas) slot.archSprite.texture.destroy(true);
    slot.archSprite.destroy();
    slot.spritePool.destroy();
    this.furnitureTextures.releaseTheme(slot.theme);
    slot.worldContainer.destroy({ children: true });
    slot.labelText.destroy();
    slot.qaGlow.destroy();
  }

  private renderRoomSlot(
    room: ProjectRoomSim,
    slot: RoomRenderSlot,
    timeMode: AtmosphereTime,
  ): boolean {
    const pal = ISO_PALETTES[room.theme.palette.name];

    // 1. Rebuild static room architecture only when theme/time/carpets change
    const archKey = `${room.theme.seed}:${timeMode}:${this.showCarpets ? 1 : 0}`;
    if (slot.archCacheKey !== archKey) {
      slot.archCacheKey = archKey;
      if (!slot.archCanvas) {
        slot.archCanvas = document.createElement('canvas');
        slot.archCanvas.width = DIORAMA_CANVAS_W;
        slot.archCanvas.height = DIORAMA_CANVAS_H;
        slot.archSprite.texture = Texture.from(slot.archCanvas);
      }
      const actx = slot.archCanvas.getContext('2d')!;
      actx.imageSmoothingEnabled = false;
      drawRoomArchitecture(actx, this.iso, room.theme, timeMode, this.sim.floorplan, this.showCarpets, false);
      slot.archSprite.texture.source.update();
    }

    // 2. Render depth-sorted dynamic 3D furniture, cutaway walls, characters, sub-agents, & pets
    // Map developers seated at each desk or chair so they nestle cleanly between seat & backrest
    const seatedByDesk = new Map<number, DeveloperEntity>();
    const seatedByChair = new Map<string, DeveloperEntity>();
    const chairDirectionByDev = new Map<string, IsoDir>();
    const freeDevelopers: DeveloperEntity[] = [];
    for (const dev of room.developers.values()) {
      const seat = this.sim.floorplan.desks[dev.deskIndex]?.seat;
      const atDesk =
        seat !== undefined &&
        dev.path.length === 0 &&
        Math.abs(dev.x - seat.col) < 0.35 &&
        Math.abs(dev.y - seat.row) < 0.35 &&
        dev.mode === 'working';
      if (atDesk && !seatedByDesk.has(dev.deskIndex)) {
        seatedByDesk.set(dev.deskIndex, dev);
        continue;
      }
      if (
        (dev.mode === 'patrol_sit' || dev.mode === 'patrol_eat' || dev.mode === 'patrol_coffee') &&
        dev.path.length === 0
      ) {
        const chairSlot = this.sim.floorplan.chairSitSlots.find(
          (chair) =>
            !seatedByChair.has(chair.chairId) &&
            Math.abs(dev.x - chair.col) < 0.35 &&
            Math.abs(dev.y - chair.row) < 0.35,
        );
        if (chairSlot) {
          seatedByChair.set(chairSlot.chairId, dev);
          chairDirectionByDev.set(dev.key, chairSitterDirection(chairSlot));
          continue;
        }
      }
      freeDevelopers.push(dev);
    }

    // Track sofa seating matches for free developers
    type SofaMatch = {
      item: Floorplan['furniture'][number];
      insetDc: number;
      insetDr: number;
      sitFacing: IsoDir;
    };
    const sofaMatchByDev = new Map<string, SofaMatch>();
    for (const dev of freeDevelopers) {
      if (dev.mode !== 'patrol_sit' && dev.mode !== 'patrol_sleep') continue;
      for (const item of this.sim.floorplan.furniture) {
        if (item.kind !== 'blue_sofa' && item.kind !== 'couch') continue;
        const f = item.facing ?? 'south';
        // Open seating side of the sofa in world grid coordinates:
        // blue_sofa opens toward local +v; couch opens toward local -v.
        const openSide: 'south' | 'west' | 'north' | 'east' =
          item.kind === 'blue_sofa'
            ? f
            : f === 'south' ? 'north'
              : f === 'north' ? 'south'
                : f === 'west' ? 'east' : 'west';
        if (openSide === 'south' && dev.x >= item.col && dev.x < item.col + item.width && dev.y === item.row + item.height) {
          sofaMatchByDev.set(dev.key, { item, insetDc: 0, insetDr: -1, sitFacing: 'sw' });
          break;
        }
        if (openSide === 'north' && dev.x >= item.col && dev.x < item.col + item.width && dev.y === item.row - 1) {
          sofaMatchByDev.set(dev.key, { item, insetDc: 0, insetDr: 1, sitFacing: 'ne' });
          break;
        }
        if (openSide === 'west' && dev.y >= item.row && dev.y < item.row + item.height && dev.x === item.col - 1) {
          sofaMatchByDev.set(dev.key, { item, insetDc: 1, insetDr: 0, sitFacing: 'nw' });
          break;
        }
        if (openSide === 'east' && dev.y >= item.row && dev.y < item.row + item.height && dev.x === item.col + item.width) {
          sofaMatchByDev.set(dev.key, { item, insetDc: -1, insetDr: 0, sitFacing: 'se' });
          break;
        }
      }
    }

    // Track pet interaction states
    const petUsing = new Map<string, PetEntity>();
    const freePets: PetEntity[] = [];
    for (const pet of room.pets) {
      if (
        pet.activeInteractionId &&
        (pet.mode === 'perch' || pet.mode === 'bed_nap')
      ) {
        petUsing.set(pet.activeInteractionId, pet);
      } else {
        freePets.push(pet);
      }
    }

    const eating = room.pets.some((p) => p.mode === 'eat');
    const playing = room.pets.some((p) => p.mode === 'play');

    // Reuse the previous draw order and hit boxes while visual inputs match.
    const frame = slot.worldFrame;
    frame.record(archKey, slot.offsetX, slot.offsetY, room.projectLabel, this.showPets, this.selectedId, this.hoveredId,
      room.qaLedState, wallFixturesFrameKey(timeMode, this.clockMs),
      this.furnitureTextures.animationKey(this.clockMs, room.qaLedState, eating, playing),
      room.developers.size, room.subAgents.size);
    for (const dev of room.developers.values()) {
      let actualDir: IsoDir;
      let actualPose: CharacterPose;
      if (seatedByDesk.get(dev.deskIndex) === dev) {
        const { pose, dir } = resolveDeveloperPose(dev, true);
        const deskItem = this.sim.floorplan.furniture.find(
          (f) => f.kind === 'desk' && f.deskIndex === dev.deskIndex,
        );
        actualPose = pose;
        actualDir =
          deskItem?.facing === 'west' ? 'se'
            : deskItem?.facing === 'north' ? 'sw'
              : deskItem?.facing === 'east' ? 'sw'
                : dir;
      } else if (chairDirectionByDev.has(dev.key)) {
        const rawPose = resolveDeveloperPose(dev, false).pose;
        actualPose =
          rawPose === 'eat'
            ? 'sit_eat'
            : rawPose === 'drink_coffee'
              ? 'sit_coffee'
              : rawPose;
        actualDir = chairDirectionByDev.get(dev.key)!;
      } else {
        const { pose, dir } = resolveDeveloperPose(dev, false);
        const sofaMatch = sofaMatchByDev.get(dev.key);
        actualPose = pose;
        actualDir = sofaMatch ? sofaMatch.sitFacing : dir;
      }
      const cf = characterFrame(actualDir, actualPose, dev.animClockMs);
      frame.record(dev.key, dev.x, dev.y, dev.facing, dev.mode, dev.displayState, dev.deskIndex,
        actualDir, actualPose, cf.step, cf.beat, cf.blink, cf.sipLift, cf.effect, dev.bubble?.kind,
        dev.startedAt, dev.stateChangedAt, dev.division, dev.modelName, dev.toolName, dev.summary);
      if (dev.bubble) frame.record(Math.floor(dev.animClockMs / 260) % 2, Math.floor(dev.animClockMs / 300) % 3);
    }

    for (const sub of room.subAgents.values()) {
      const dir = facingToIsoDir(sub.facing);
      const pose: CharacterPose = sub.path.length > 0 ? 'walk' : 'idle';
      const cf = characterFrame(dir, pose, sub.animClockMs);
      frame.record(sub.key, sub.x, sub.y, dir, pose, cf.step, cf.beat, cf.blink,
        cf.sipLift, cf.effect, sub.state, sub.parentKey, sub.summary);
    }

    if (this.showPets) {
      for (const pet of room.pets) {
        const usingFurniture =
          Boolean(pet.activeInteractionId) && petUsing.get(pet.activeInteractionId!) === pet;
        const actualFacing = usingFurniture ? (pet.mode === 'perch' ? 'right' : 'down') : pet.facing;
        const pf = petFrame(actualFacing, pet.mode, pet.animClockMs);
        frame.record(pet.id, pet.x, pet.y, actualFacing, pet.mode, pet.activeInteractionId,
          pf.step, pf.tailWag, pf.hop, pf.beat, pf.blink, pf.earTwitch, pf.effect, pf.zBob);
      }
    }

    const changed = frame.finish();
    if (!changed) {
      this.hitBoxes.push(...slot.hitBoxes);
    } else {
      slot.hitBoxes.length = 0;

      slot.spritePool.begin();
      const emit = (tex: Texture, x: number, y: number, scale = 1) => {
        slot.spritePool.emit(tex, x, y, scale);
      };
      const emitCharacter = (
        x: number,
        y: number,
        appearance: DeveloperEntity['appearance'],
        dir: IsoDir,
        pose: CharacterPose,
        animClockMs: number,
      ) => {
        const s = this.entitySprites.getCharacterSprite(appearance, dir, pose, animClockMs);
        emit(s.texture, x + s.dx, y + s.dy, s.scale);
      };
      const emitPet = (
        x: number,
        y: number,
        species: PetEntity['species'],
        facing: PetEntity['facing'],
        mode: PetEntity['mode'],
        animClockMs: number,
      ) => {
        const s = this.entitySprites.getPetSprite(species, facing, mode, animClockMs);
        emit(s.texture, x + s.dx, y + s.dy, s.scale);
      };
      const emitBubble = (x: number, y: number, kind: string, animClockMs: number) => {
        const b = this.overlaySprites.getBubbleSprite(kind, animClockMs);
        emit(b.texture, x + b.dx, y + b.dy);
      };

      emitCachedWallFixtureSprites(emit, this.iso, timeMode, this.clockMs);

      const items: DrawItem[] = [];
      const add = (bounds: Footprint, draw: () => void) => items.push({ bounds, draw });

      const registerHit = (
        entity: SelectedEntityInfo,
        localX: number,
        localY: number,
        isPet = false,
      ) => {
        const worldX = slot.offsetX + localX;
        const worldY = slot.offsetY + localY;
        const box: HitBox = {
          entity,
          worldX,
          worldY,
          rx: 12 * RENDER_SCALE,
          top: (isPet ? 16 : 24) * RENDER_SCALE,
          bot: 6 * RENDER_SCALE,
        };
        slot.hitBoxes.push(box);
        this.hitBoxes.push(box);

        const isSel = this.selectedId === entity.id;
        const isHov = this.hoveredId === entity.id;
        if (isSel || isHov) {
          if (isSel) {
            const fill = this.overlaySprites.getRingLayer('fill');
            emit(fill.texture, localX + fill.dx, localY + fill.dy);
          }
          const ring = this.overlaySprites.getRingLayer(isSel ? 'selected' : 'hover');
          slot.spritePool.emit(ring.texture, localX + ring.dx, localY + ring.dy, 1, ringTint(entity.provider));
        }
      };

      const style = {
        theme: room.theme,
        tick: this.clockMs,
        qa: room.qaLedState,
        eating,
        playing,
      };
      for (const item of this.sim.floorplan.furniture) {
        if (item.kind === 'whiteboard') continue;
        if (!this.showPets && FURNITURE_CATALOG[item.kind].category === 'pets') continue;

        const pet = petUsing.get(item.id);
        const chairSitter = seatedByChair.get(item.id);
        if (item.kind === 'desk' && item.deskIndex !== undefined) {
          const decor = room.theme.desks[item.deskIndex] ?? room.theme.desks[0]!;
          const sitter = seatedByDesk.get(item.deskIndex);
          const deskActive = Boolean(sitter && sitter.displayState !== 'idle');
          add(item, () => this.furnitureTextures.emitItem(emit, item, { ...style, deskActive }));

          const { seat } = this.sim.floorplan.desks[item.deskIndex]!;
          add({ ...seat, width: 1, height: 1 }, () => {
            this.furnitureTextures.emitChair(emit, seat, decor.chairHex, ({ x, y }) => {
              if (!sitter) return;
              const { pose, dir } = resolveDeveloperPose(sitter, true);
              const seatedDir =
                item.facing === 'west' ? 'se'
                  : item.facing === 'north' ? 'sw'
                    : item.facing === 'east' ? 'sw'
                      : dir;
              registerHit(this.buildDevInfo(sitter), x, y);
              emitCharacter(x, y, sitter.appearance, seatedDir, pose, sitter.animClockMs);
              if (sitter.bubble) emitBubble(x, y, sitter.bubble.kind, sitter.animClockMs);
            }, item.facing);
          });
        } else if (chairSitter) {
          const seatedDir = chairDirectionByDev.get(chairSitter.key)!;
          add(item, () => this.furnitureTextures.emitItem(emit, item, {
            ...style,
            drawSitter: ({ x, y }) => {
              const rawPose = resolveDeveloperPose(chairSitter, false).pose;
              const pose =
                rawPose === 'eat'
                  ? 'sit_eat'
                  : rawPose === 'drink_coffee'
                    ? 'sit_coffee'
                    : rawPose;
              registerHit(this.buildDevInfo(chairSitter), x, y);
              emitCharacter(
                x, y, chairSitter.appearance, seatedDir, pose, chairSitter.animClockMs,
              );
              if (chairSitter.bubble) {
                emitBubble(x, y, chairSitter.bubble.kind, chairSitter.animClockMs);
              }
            },
          }));
        } else if (pet) {
          add(item, () => this.furnitureTextures.emitItem(emit, item, {
            ...style,
            drawPet: ({ x, y }) => {
              registerHit(this.buildPetInfo(pet, room.projectLabel), x, y, true);
              const facing = pet.mode === 'perch' ? 'right' : 'down';
              emitPet(x, y, pet.species, facing, pet.mode, pet.animClockMs);
            },
          }));
        } else {
          add(item, () => this.furnitureTextures.emitItem(emit, item, style));
        }
      }

      for (const partition of this.sim.floorplan.partitions) {
        const { col, row, width, length } = partition;
        add({ col, row, width, height: length }, () => this.furnitureTextures.emitDivider(emit, partition, room.theme));
      }

      // Free / Walking / Standing Developers
      for (const dev of freeDevelopers) {
        // Walk to the clear approach tile, then sit on the adjoining cushion.
        // The sofa footprint itself stays blocked throughout the interaction.
        const sofaMatch = sofaMatchByDev.get(dev.key);
        const loc = simTileToLocal(dev.x, dev.y);
        const { pose, dir } = resolveDeveloperPose(dev, false);
        add(sofaMatch?.item || feet(dev.x, dev.y), () => {
          const pt = this.iso.pt(
            loc.dc + 0.5 + (sofaMatch?.insetDc ?? 0),
            loc.dr + 0.5 + (sofaMatch?.insetDr ?? 0),
            sofaMatch ? 5 : 0,
          );
          registerHit(this.buildDevInfo(dev), pt.x, pt.y);
          const facing = sofaMatch ? sofaMatch.sitFacing : dir;
          emitCharacter(pt.x, pt.y, dev.appearance, facing, pose, dev.animClockMs);
          if (dev.bubble) {
            emitBubble(pt.x, pt.y, dev.bubble.kind, dev.animClockMs);
          }
        });
      }

      // Sub-Agents (75% energetic mini-assistants)
      for (const sub of room.subAgents.values()) {
        const loc = simTileToLocal(sub.x, sub.y);
        const dir = facingToIsoDir(sub.facing);
        const pose = sub.path.length > 0 ? 'walk' : 'idle';
        add(feet(sub.x, sub.y), () => {
          const pt = this.iso.pt(loc.dc + 0.5, loc.dr + 0.5, 0);
          registerHit(this.buildSubAgentInfo(sub, room), pt.x, pt.y);
          emitCharacter(pt.x, pt.y, sub.appearance, dir, pose, sub.animClockMs);
        });
      }

      // Free / Roaming / Scratching / Eating / Playing Pets
      if (this.showPets) {
        for (const pet of freePets) {
          const loc = simTileToLocal(pet.x, pet.y);
          add(feet(pet.x, pet.y), () => {
            const pt = this.iso.pt(loc.dc + 0.5, loc.dr + 0.5, 0);
            registerHit(this.buildPetInfo(pet, room.projectLabel), pt.x, pt.y, true);
            emitPet(pt.x, pt.y, pet.species, pet.facing, pet.mode, pet.animClockMs);
          });
        }
      }

      drawInDepthOrder(items);

      // Ultra-low front cutaway perimeter walls
      emit(getFrontCutawayRimTexture(this.iso, pal), 0, 0);

      // Pixel-dithered diagonal window light shafts across dark charcoal parquet floor!
      emit(getWindowShaftsTexture(this.iso, timeMode), 0, 0);

      slot.spritePool.end();
    }

    // Pulsing lights remain animated even between sprite changes.
    const pulsing = slot.lavaGlows.length > 0 || room.qaLedState === 'running' || room.qaLedState === 'fail';
    if (!changed && !pulsing) return false;
    slot.lavaGlows.forEach((glow, index) => {
      const lavaPt = this.effectPoints.lavaGlows[index];
      glow.position.set(slot.offsetX + lavaPt.x, slot.offsetY + lavaPt.y);
      glow.alpha =
        (timeMode === 'night' ? 0.58 : 0.34) + Math.sin(this.clockMs / 500) * 0.06;
    });

    const qaPt = this.effectPoints.qa;
    if (qaPt) slot.qaGlow.position.set(slot.offsetX + qaPt.x, slot.offsetY + qaPt.y);
    if (!qaPt) {
      slot.qaGlow.alpha = 0;
    } else if (room.qaLedState === 'pass') {
      slot.qaGlow.tint = 0x4ade80;
      slot.qaGlow.alpha = 0.55;
    } else if (room.qaLedState === 'fail') {
      slot.qaGlow.tint = 0xf87171;
      slot.qaGlow.alpha = 0.48 + Math.sin(this.clockMs / 180) * 0.16;
    } else if (room.qaLedState === 'running') {
      slot.qaGlow.tint = 0xfacc15;
      slot.qaGlow.alpha = 0.42 + Math.sin(this.clockMs / 240) * 0.12;
    } else {
      slot.qaGlow.alpha = 0;
    }

    const lampAlpha = timeMode === 'night' ? 0.42 : timeMode === 'sunset' ? 0.16 : 0;
    slot.lampGlows.forEach((glow, idx) => {
      const pt = this.effectPoints.lamps[idx]!;
      glow.position.set(slot.offsetX + pt.x, slot.offsetY + pt.y);
      glow.alpha = lampAlpha;
    });
    return true;
  }

  private buildDevInfo(dev: DeveloperEntity): SelectedEntityInfo {
    return {
      id: dev.key,
      entityType: 'developer',
      provider: dev.provider,
      badge: dev.appearance.badgeLabel,
      name: dev.appearance.displayName,
      harness: formatHarnessLabel(dev.provider),
      role: 'Main Agent',
      model: dev.modelName ?? 'default',
      projectId: dev.projectId,
      projectLabel: dev.projectLabel,
      divisionLabel: formatDivisionLabel(dev.division),
      stateLabel: dev.displayState,
      startedAt: dev.startedAt,
      stateChangedAt: dev.stateChangedAt,
      activityText: dev.toolName
        ? `${dev.toolName}${dev.summary ? ` — ${dev.summary}` : ''}`
        : (dev.summary ?? 'Ready'),
    };
  }

  private buildSubAgentInfo(
    sub: SubAgentEntity,
    room: ProjectRoomSim,
  ): SelectedEntityInfo {
    const parent = room.developers.get(sub.parentKey);
    const parentName = parent?.appearance.displayName ?? 'Main Agent';
    return {
      id: sub.key,
      entityType: 'subagent',
      provider: sub.provider,
      badge: sub.appearance.badgeLabel,
      name: `${sub.appearance.displayName} (Sub-Agent)`,
      harness: formatHarnessLabel(sub.provider),
      role: `Sub-Agent of ${parentName}`,
      model: parent?.modelName ?? 'subagent',
      projectId: sub.projectId,
      projectLabel: room.projectLabel,
      divisionLabel: parent ? formatDivisionLabel(parent.division) : 'DEV DEN',
      stateLabel: sub.state,
      startedAt: parent?.startedAt ?? Date.now(),
      stateChangedAt: parent?.stateChangedAt ?? Date.now(),
      activityText: sub.summary ?? 'Assisting parent developer',
    };
  }

  private buildPetInfo(
    pet: PetEntity,
    projectLabel: string,
  ): SelectedEntityInfo {
    const act = formatPetActivity(pet);
    return {
      id: `pet:${pet.projectId}:${pet.id}`,
      entityType: 'pet',
      provider: 'pet',
      badge: pet.species === 'cat' ? 'CAT' : 'DOG',
      name: pet.name,
      harness:
        pet.species === 'cat'
          ? 'Office Pet • Calico Tabby'
          : 'Office Pet • Corgi / Shiba',
      role: pet.species === 'cat' ? 'Chief Morale Cat' : 'Good Boy QA Mascot',
      model: pet.species === 'cat' ? 'purr-v2' : 'bork-v2',
      projectId: pet.projectId,
      projectLabel,
      divisionLabel: 'PET CORNER',
      stateLabel: act.state,
      startedAt: 0,
      stateChangedAt: 0,
      activityText: act.detail,
      petId: pet.id,
    };
  }

  private drawSkyBackdrop(timeMode: AtmosphereTime): void {
    if (!this.app) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const color =
      timeMode === 'morning'
        ? 0x141024
        : timeMode === 'sunset'
          ? 0x181126
          : 0x0b0917;
    this.skyLayer.clear();
    this.skyLayer.rect(0, 0, w, h).fill({ color });
  }

  private drawAtmosphereOverlay(timeMode: AtmosphereTime): void {
    if (!this.app) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.atmosphereTint.clear();
    if (timeMode === 'sunset') {
      this.atmosphereTint.rect(0, 0, w, h).fill({ color: 0xff783c, alpha: 0.06 });
    } else if (timeMode === 'night') {
      this.atmosphereTint.rect(0, 0, w, h).fill({ color: 0x0b1536, alpha: 0.24 });
    }
  }

  private drawWeatherOverlay(): void {
    if (!this.app) return;
    const g = this.weatherOverlay;
    g.clear();
    if (!this.rainEnabled) return;

    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const t = this.clockMs;
    for (let i = 0; i < 65; i += 1) {
      const rx = ((i * 113 + t * 0.14) % (w + 60)) - 30;
      const ry = ((i * 71 + t * 0.55) % (h + 40)) - 20;
      g.moveTo(rx, ry)
        .lineTo(rx - 4, ry + 14)
        .stroke({ color: 0xbae6fd, width: 1, alpha: 0.22 });
    }
  }

  private updateFollowCamera(dtMs: number): void {
    if (!this.followKey || !this.app) return;
    const target = this.hitBoxes.find((h) => h.entity.id === this.followKey);
    if (!target) return;

    const desiredX = this.app.screen.width * 0.5 - target.worldX * this.camZoom;
    const desiredY = this.app.screen.height * 0.52 - target.worldY * this.camZoom;
    // Preserve the original 10% easing per 60 Hz frame at lower frame rates.
    const blend = 1 - Math.pow(0.9, dtMs / (1000 / 60));
    this.camX += (desiredX - this.camX) * blend;
    this.camY += (desiredY - this.camY) * blend;
  }

  private fitCameraToRooms(): void {
    if (!this.app) return;
    const slots = Array.from(this.roomSlots.values());
    if (slots.length === 0) return;

    let maxX = DIORAMA_CANVAS_W;
    let maxY = DIORAMA_CANVAS_H;
    for (const s of slots) {
      maxX = Math.max(maxX, s.offsetX + DIORAMA_CANVAS_W);
      maxY = Math.max(maxY, s.offsetY + DIORAMA_CANVAS_H);
    }

    const availW = Math.max(200, this.app.screen.width - 32);
    const availH = Math.max(200, this.app.screen.height - 154);
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(2.0 / RENDER_SCALE, Math.min(availW / maxX, availH / maxY)),
    );
    this.camZoom = zoom;
    this.camX = (this.app.screen.width - maxX * zoom) * 0.5;
    this.camY = (this.app.screen.height - maxY * zoom) * 0.5 + 12;
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.app) return { x: 0, y: 0 };
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.camX) / this.camZoom,
      y: (sy - this.camY) / this.camZoom,
    };
  }

  private hitTestWorld(wx: number, wy: number): HitBox | null {
    for (let i = this.hitBoxes.length - 1; i >= 0; i -= 1) {
      const b = this.hitBoxes[i]!;
      if (
        wx >= b.worldX - b.rx &&
        wx <= b.worldX + b.rx &&
        wy >= b.worldY - b.top &&
        wy <= b.worldY + b.bot
      ) {
        return b;
      }
    }
    return null;
  }

  private readonly onPointerDown = (evt: PointerEvent): void => {
    if (evt.button !== 0) return;
    this.dragging = true;
    this.dragMoved = false;
    this.dragLastX = evt.clientX;
    this.dragLastY = evt.clientY;
  };

  private readonly onPointerMove = (evt: PointerEvent): void => {
    if (this.editing) return;
    if (this.dragging) {
      const dx = evt.clientX - this.dragLastX;
      const dy = evt.clientY - this.dragLastY;
      if (Math.hypot(dx, dy) > 3) {
        this.dragMoved = true;
        this.followKey = null;
      }
      this.camX += dx;
      this.camY += dy;
      this.dragLastX = evt.clientX;
      this.dragLastY = evt.clientY;
      return;
    }

    const world = this.screenToWorld(evt.clientX, evt.clientY);
    const hit = this.hitTestWorld(world.x, world.y);
    this.hoveredId = hit ? hit.entity.id : null;
    if (this.app) {
      this.app.canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private readonly onPointerUp = (evt: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.dragMoved) return;

    const world = this.screenToWorld(evt.clientX, evt.clientY);
    const hit = this.hitTestWorld(world.x, world.y);
    if (!hit) {
      this.selectedId = null;
      this.followKey = null;
      this.callbacks.onSelectEntity?.(null);
      this.callbacks.onSelectedAnchor?.(null);
      return;
    }

    this.selectedId = hit.entity.id;
    if (hit.entity.entityType === 'pet' && hit.entity.petId) {
      const ok = this.sim.petAnimal(hit.entity.projectId, hit.entity.petId);
      if (!ok && hit.entity.projectId === this.standbyRoom.projectId) {
        const pet = this.standbyRoom.pets.find((p) => p.id === hit.entity.petId);
        if (pet) {
          pet.mode = 'happy';
          pet.happyUntilMs = Date.now() + 2500;
          this.particles.spawnHearts(hit.worldX, hit.worldY);
        }
      }
    }

    this.callbacks.onSelectEntity?.(hit.entity);
    const screenX = this.camX + hit.worldX * this.camZoom;
    const screenY = this.camY + hit.worldY * this.camZoom;
    this.callbacks.onSelectedAnchor?.({
      entity: hit.entity,
      screenX,
      screenY,
    });
  };

  private readonly onWheel = (evt: WheelEvent): void => {
    if (!this.app) return;
    evt.preventDefault();
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = evt.clientX - rect.left;
    const sy = evt.clientY - rect.top;
    const worldBeforeX = (sx - this.camX) / this.camZoom;
    const worldBeforeY = (sy - this.camY) / this.camZoom;

    const factor = evt.deltaY < 0 ? 1.12 : 0.89;
    this.camZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camZoom * factor));
    this.camX = sx - worldBeforeX * this.camZoom;
    this.camY = sy - worldBeforeY * this.camZoom;
  };

  private readonly onDoubleClick = (): void => {
    this.resetCamera();
  };

  private attachPointerListeners(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('dblclick', this.onDoubleClick);
  }

  private detachPointerListeners(canvas: HTMLCanvasElement): void {
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('dblclick', this.onDoubleClick);
  }
}
