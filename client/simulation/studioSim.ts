import {
  makeSessionKey,
  normalizeProjectId,
  resolveDivision,
  type AgentActivity,
  type AgentSessionSnapshot,
  type AgentState,
  type Division,
  type Provider,
} from '../../shared/protocol.ts';
import {
  createFloorplan,
  isTransitTile,
  tilesEqual,
  type Floorplan,
  type TileCoord,
} from './floorplan.ts';
import { findPath, routeFromPosition } from './pathfinding.ts';
import {
  fnv1a,
  generateCharacterAppearance,
  generateProjectTheme,
  mulberry32,
  type CharacterAppearance,
  type ProjectTheme,
} from './seed.ts';

export type Facing = 'up' | 'down' | 'left' | 'right';

export type DeveloperMode =
  | 'working'
  | 'walking'
  | 'patrol_walking'
  | 'patrol_coffee'
  | 'patrol_hydrate'
  | 'patrol_eat'
  | 'patrol_sleep'
  | 'patrol_jump'
  | 'patrol_print'
  | 'patrol_read'
  | 'patrol_supply'
  | 'patrol_chill'
  | 'patrol_qa'
  | 'patrol_chat'
  | 'patrol_browse'
  | 'patrol_sit'
  | 'patrol_pet'
  | 'waiting'
  | 'celebrating'
  | 'despairing';

export type BubbleKind =
  | 'think'
  | 'plan'
  | 'wait'
  | 'success'
  | 'failure'
  | 'chat'
  | 'coffee'
  | 'water'
  | 'eat'
  | 'sleep'
  | 'jump'
  | 'print'
  | 'book'
  | 'box'
  | 'lava'
  | 'pet'
  | 'qa';

export interface BubbleState {
  kind: BubbleKind;
  text?: string;
}

export type PatrolStopKind =
  | 'coffee'
  | 'hydrate'
  | 'eat'
  | 'sleep'
  | 'jump'
  | 'print'
  | 'read'
  | 'supply'
  | 'chill'
  | 'qa'
  | 'browse'
  | 'chat'
  | 'sit'
  | 'pet';

export interface DeveloperEntity {
  key: string;
  provider: Provider;
  sessionId: string;
  agentId: string;
  projectId: string;
  projectLabel: string;
  modelName?: string;
  appearance: CharacterAppearance;
  deskIndex: number;
  state: AgentState;
  displayState: AgentState;
  activity: AgentActivity;
  division: Division;
  toolName?: string;
  summary?: string;
  startedAt: number;
  stateChangedAt: number;
  x: number;
  y: number;
  tile: TileCoord;
  targetTile: TileCoord;
  path: TileCoord[];
  facing: Facing;
  mode: DeveloperMode;
  bubble: BubbleState | null;
  stateHoldUntilMs: number;
  idleSinceMs: number;
  nextPatrolAtMs: number;
  patrolStopsRemaining: number;
  patrolStopKind: PatrolStopKind | null;
  patrolDwellUntilMs: number;
  chatPartnerKey: string | null;
  externalChatUntilMs: number;
  animClockMs: number;
}

export interface SubAgentEntity {
  key: string;
  parentKey: string;
  provider: Provider;
  sessionId: string;
  agentId: string;
  projectId: string;
  appearance: CharacterAppearance;
  state: AgentState;
  summary?: string;
  x: number;
  y: number;
  tile: TileCoord;
  path: TileCoord[];
  facing: Facing;
  animClockMs: number;
}

export type PetSpecies = 'cat' | 'dog';
export type PetMode =
  | 'idle'
  | 'walking'
  | 'nap'
  | 'groom'
  | 'happy'
  | 'scratch'
  | 'perch'
  | 'bed_nap'
  | 'eat'
  | 'play';

export interface PetEntity {
  id: string;
  species: PetSpecies;
  name: string;
  projectId: string;
  x: number;
  y: number;
  tile: TileCoord;
  path: TileCoord[];
  facing: Facing;
  mode: PetMode;
  targetInteractionId: string | null;
  activeInteractionId: string | null;
  nextRoamAtMs: number;
  happyUntilMs: number;
  animClockMs: number;
}

export type QaLedState = 'neutral' | 'running' | 'pass' | 'fail';

export interface ProjectRoomSim {
  projectId: string;
  projectLabel: string;
  theme: ProjectTheme;
  developers: Map<string, DeveloperEntity>;
  subAgents: Map<string, SubAgentEntity>;
  pets: PetEntity[];
  qaLedState: QaLedState;
}

export type StudioFxEvent =
  | { type: 'confetti'; projectId: string; x: number; y: number }
  | { type: 'pet_heart'; projectId: string; petId: string; x: number; y: number }
  | { type: 'subagent_spawn'; projectId: string; key: string; x: number; y: number }
  | { type: 'subagent_despawn'; projectId: string; key: string; x: number; y: number }
  | {
    type: 'state_sfx';
    sfx: 'waiting' | 'success' | 'failure' | 'pet';
    projectId: string;
    key: string;
  };

export interface StudioSimConfig {
  devSpeedTilesPerSec?: number;
  subAgentSpeedTilesPerSec?: number;
  petSpeedTilesPerSec?: number;
  resultHoldMs?: number;
  patrolMinDelayMs?: number;
  patrolMaxDelayMs?: number;
  patrolDwellMinMs?: number;
  patrolDwellMaxMs?: number;
  petRoamMinDelayMs?: number;
  petRoamMaxDelayMs?: number;
  petHappyDurationMs?: number;
  rngSeed?: number;
}

const DEFAULT_CONFIG: Required<StudioSimConfig> = {
  devSpeedTilesPerSec: 4.5,
  subAgentSpeedTilesPerSec: 5.2,
  petSpeedTilesPerSec: 2.2,
  resultHoldMs: 3500,
  patrolMinDelayMs: 18_000,
  patrolMaxDelayMs: 40_000,
  patrolDwellMinMs: 3000,
  patrolDwellMaxMs: 4000,
  petRoamMinDelayMs: 35_000,
  petRoamMaxDelayMs: 90_000,
  petHappyDurationMs: 2500,
  rngSeed: 0x51a7f00d,
};

function isResultState(state: AgentState): state is 'success' | 'failure' {
  return state === 'success' || state === 'failure';
}

function isQaActivity(activity: AgentActivity): boolean {
  return activity === 'test' || activity === 'build';
}

function computeFacing(dx: number, dy: number, fallback: Facing): Facing {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  if (Math.abs(dy) > 0.001) {
    return dy >= 0 ? 'down' : 'up';
  }
  return fallback;
}

function nearestTransit(plan: Floorplan, x: number, y: number): TileCoord {
  const col = Math.round(x);
  const row = Math.round(y);
  if (isTransitTile(plan, col, row)) return { col, row };
  let nearest = plan.desks[0]!.visit;
  let distance = Infinity;
  for (let r = 0; r < plan.rows; r++) {
    for (let c = 0; c < plan.cols; c++) {
      const d = Math.abs(c - x) + Math.abs(r - y);
      if (d < distance && isTransitTile(plan, c, r)) {
        distance = d;
        nearest = { col: c, row: r };
      }
    }
  }
  return { ...nearest };
}

export class StudioSimulation {
  private plan: Floorplan;
  public get floorplan(): Floorplan { return this.plan; }
  private readonly rooms = new Map<string, ProjectRoomSim>();
  private readonly config: Required<StudioSimConfig>;
  private readonly rng: () => number;
  private fxQueue: StudioFxEvent[] = [];
  private petsEnabled = true;

  constructor(config: StudioSimConfig = {}, floorplan: Floorplan = createFloorplan()) {
    this.plan = floorplan;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.rng = mulberry32(this.config.rngSeed);
  }

  public getRooms(): ProjectRoomSim[] {
    return Array.from(this.rooms.values());
  }

  public setPetsEnabled(enabled: boolean, nowMs = Date.now()): void {
    if (this.petsEnabled === enabled) return;
    this.petsEnabled = enabled;
    if (enabled) return;
    this.fxQueue = this.fxQueue.filter(
      (event) => event.type !== 'pet_heart' && !(event.type === 'state_sfx' && event.sfx === 'pet'),
    );
    for (const room of this.rooms.values()) {
      for (const dev of room.developers.values()) {
        if (dev.patrolStopKind === 'pet' || dev.mode === 'patrol_pet') {
          this.cancelPatrol(room, dev);
          if (dev.displayState === 'idle') {
            this.routeDeveloperTo(dev, this.plan.desks[dev.deskIndex]!.seat, false);
            dev.nextPatrolAtMs = nowMs + this.randomPatrolDelay();
          }
        }
      }
    }
  }

  /** Retain room/entity identity and session state. Only spatial state expires. */
  public replaceFloorplan(plan: Floorplan, nowMs = Date.now()): void {
    this.plan = plan;
    this.fxQueue = this.fxQueue.filter(event => event.type === 'state_sfx');
    const settle = (entity: DeveloperEntity | SubAgentEntity | PetEntity, seat?: TileCoord) => {
      const rounded = { col: Math.round(entity.x), row: Math.round(entity.y) };
      const tile = seat && tilesEqual(rounded, seat) ? { ...seat } : nearestTransit(plan, entity.x, entity.y);
      entity.x = tile.col;
      entity.y = tile.row;
      entity.tile = tile;
      entity.path = [];
    };

    for (const room of this.rooms.values()) {
      // Clear all previous reservations before choosing planning and QA slots.
      for (const dev of room.developers.values()) {
        this.cancelPatrol(room, dev);
        dev.externalChatUntilMs = 0;
        settle(dev, plan.desks[dev.deskIndex]!.seat);
        dev.targetTile = { ...dev.tile };
      }
      for (const dev of room.developers.values()) {
        if (dev.displayState === 'waiting') {
          dev.mode = 'waiting';
        } else {
          const goal = this.pickTargetTileForState(room, dev, dev.displayState, dev.activity);
          this.routeDeveloperTo(dev, goal, false);
          if (dev.displayState === 'idle') dev.nextPatrolAtMs = nowMs + this.randomPatrolDelay();
        }
        this.syncDeveloperWorkingBubble(dev, nowMs);
      }
      for (const sub of room.subAgents.values()) {
        settle(sub);
        sub.path = findPath(plan, sub.tile, this.findSubAgentAnchor(room, sub.parentKey));
      }
      for (const pet of room.pets) {
        settle(pet);
        pet.mode = 'idle';
        pet.activeInteractionId = null;
        pet.targetInteractionId = null;
        pet.happyUntilMs = 0;
        pet.nextRoamAtMs = nowMs + this.randomPetDelay();
      }
    }
  }

  public getRoom(projectId: string): ProjectRoomSim | undefined {
    return this.rooms.get(normalizeProjectId(projectId));
  }

  public getDeveloper(key: string): DeveloperEntity | undefined {
    for (const room of this.rooms.values()) {
      const found = room.developers.get(key);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  public drainFxEvents(): StudioFxEvent[] {
    if (this.fxQueue.length === 0) {
      return [];
    }
    const events = this.fxQueue;
    this.fxQueue = [];
    return events;
  }

  /** Deliver alerts at session sync time, leaving visual effects for the next frame. */
  public drainSounds(keepVisuals: boolean) {
    const sounds: Extract<StudioFxEvent, { type: 'state_sfx' }>['sfx'][] = [];
    for (const event of this.drainFxEvents()) {
      if (event.type === 'state_sfx') sounds.push(event.sfx);
      else if (keepVisuals) this.fxQueue.push(event);
    }
    return sounds;
  }

  /**
   * Synchronizes the simulation world against the latest canonical session list.
   */
  public syncSessions(
    sessions: readonly AgentSessionSnapshot[],
    nowMs = Date.now(),
  ): void {
    const byProject = new Map<string, AgentSessionSnapshot[]>();
    for (const session of sessions) {
      // Already-running servers may still send the original casing in snapshots.
      const projectId = normalizeProjectId(session.projectId);
      const list = byProject.get(projectId) ?? [];
      list.push(session);
      byProject.set(projectId, list);
    }

    // Remove rooms with no active sessions
    for (const projectId of Array.from(this.rooms.keys())) {
      if (!byProject.has(projectId)) {
        this.rooms.delete(projectId);
      }
    }

    // Upsert each project room
    for (const [projectId, projectSessions] of byProject.entries()) {
      const label = projectSessions[0]?.projectLabel ?? 'workspace';
      let room = this.rooms.get(projectId);
      if (!room) {
        room = this.createRoom(projectId, label, nowMs);
        this.rooms.set(projectId, room);
      } else {
        room.projectLabel = label;
      }

      const primarySessions = projectSessions.filter((s) => !s.parentAgentId);
      const subSessions = projectSessions.filter((s) => Boolean(s.parentAgentId));

      // Remove departed primary developers
      const activePrimaryKeys = new Set(primarySessions.map((s) => s.key));
      for (const devKey of Array.from(room.developers.keys())) {
        if (!activePrimaryKeys.has(devKey)) {
          this.clearChatLink(room, devKey);
          room.developers.delete(devKey);
        }
      }

      // Upsert primary developers
      for (const session of primarySessions) {
        const existing = room.developers.get(session.key);
        if (!existing) {
          const created = this.createDeveloper(room, session, nowMs);
          room.developers.set(session.key, created);
        } else {
          this.updateDeveloperFromSession(room, existing, session, nowMs);
        }
      }

      // Remove departed sub-agents
      const activeSubKeys = new Set(subSessions.map((s) => s.key));
      for (const [subKey, sub] of Array.from(room.subAgents.entries())) {
        if (!activeSubKeys.has(subKey)) {
          this.fxQueue.push({
            type: 'subagent_despawn',
            projectId: room.projectId,
            key: subKey,
            x: sub.x,
            y: sub.y,
          });
          room.subAgents.delete(subKey);
        }
      }

      // Upsert sub-agents
      for (const session of subSessions) {
        const parentKey = makeSessionKey(
          session.provider,
          session.sessionId,
          session.parentAgentId ?? 'main',
        );
        const existing = room.subAgents.get(session.key);
        if (!existing) {
          const created = this.createSubAgent(room, session, parentKey);
          room.subAgents.set(session.key, created);
          this.fxQueue.push({
            type: 'subagent_spawn',
            projectId: room.projectId,
            key: created.key,
            x: created.x,
            y: created.y,
          });
        } else {
          existing.state = session.state;
          existing.summary = session.summary;
          existing.parentKey = parentKey;
        }
      }

      this.refreshRoomQaLed(room);
    }
  }

  /**
   * Advances simulation movement, timers, idle patrol/chats, sub-agents, and pet roaming.
   */
  public tick(dtMs: number, nowMs = Date.now()): void {
    const safeDt = Math.max(0, Math.min(dtMs, 250));
    const dtSec = safeDt / 1000;

    for (const room of this.rooms.values()) {
      for (const dev of room.developers.values()) {
        dev.animClockMs += safeDt;
        this.tickDeveloper(room, dev, dtSec, nowMs);
      }

      for (const sub of room.subAgents.values()) {
        sub.animClockMs += safeDt;
        this.tickSubAgent(room, sub, dtSec);
      }

      for (const pet of room.pets) {
        pet.animClockMs += safeDt;
        this.tickPet(pet, dtSec, nowMs);
      }

      this.refreshRoomQaLed(room);
    }
  }

  /**
   * User clicks on the office cat or dog to pet it.
   */
  public petAnimal(
    projectId: string,
    petId: string,
    nowMs = Date.now(),
  ): boolean {
    const room = this.getRoom(projectId);
    if (!room) {
      return false;
    }
    const pet = room.pets.find((p) => p.id === petId);
    if (!pet) {
      return false;
    }

    pet.mode = 'happy';
    pet.path = [];
    pet.happyUntilMs = nowMs + this.config.petHappyDurationMs;
    this.fxQueue.push({
      type: 'pet_heart',
      projectId: room.projectId,
      petId: pet.id,
      x: pet.x,
      y: pet.y,
    });
    this.fxQueue.push({
      type: 'state_sfx',
      sfx: 'pet',
      projectId: room.projectId,
      key: pet.id,
    });
    return true;
  }

  private createRoom(
    projectId: string,
    projectLabel: string,
    nowMs: number,
  ): ProjectRoomSim {
    const theme = generateProjectTheme(projectId, this.floorplan.petSpots.length);
    const petRng = mulberry32(fnv1a(`${projectId}:pets`));
    const catSpot =
      this.floorplan.petSpots[theme.catStartIndex] ?? this.floorplan.petSpots[0]!;
    const dogSpot =
      this.floorplan.petSpots[theme.dogStartIndex] ?? this.floorplan.petSpots[1]!;

    const randPetDelay = () =>
      this.config.petRoamMinDelayMs +
      petRng() * (this.config.petRoamMaxDelayMs - this.config.petRoamMinDelayMs);

    const pets: PetEntity[] = [
      {
        id: 'cat',
        species: 'cat',
        name: 'Mochi',
        projectId,
        x: catSpot.col,
        y: catSpot.row,
        tile: { ...catSpot },
        path: [],
        facing: 'down',
        mode: 'idle',
        targetInteractionId: null,
        activeInteractionId: null,
        nextRoamAtMs: nowMs + Math.min(8000, randPetDelay()),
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
        facing: 'down',
        mode: 'idle',
        targetInteractionId: null,
        activeInteractionId: null,
        nextRoamAtMs: nowMs + Math.min(12000, randPetDelay()),
        happyUntilMs: 0,
        animClockMs: 0,
      },
    ];

    return {
      projectId,
      projectLabel,
      theme,
      developers: new Map(),
      subAgents: new Map(),
      pets,
      qaLedState: 'neutral',
    };
  }

  private allocateDeskIndex(room: ProjectRoomSim): number {
    const used = new Set<number>();
    for (const dev of room.developers.values()) {
      used.add(dev.deskIndex);
    }
    for (let i = 0; i < this.floorplan.desks.length; i += 1) {
      if (!used.has(i)) {
        return i;
      }
    }
    return room.developers.size % this.floorplan.desks.length;
  }

  private createDeveloper(
    room: ProjectRoomSim,
    session: AgentSessionSnapshot,
    nowMs: number,
  ): DeveloperEntity {
    const deskIndex = this.allocateDeskIndex(room);
    const desk = this.floorplan.desks[deskIndex]!;
    const appearance = generateCharacterAppearance(
      session.sessionId,
      session.provider,
    );

    const dev: DeveloperEntity = {
      key: session.key,
      provider: session.provider,
      sessionId: session.sessionId,
      agentId: session.agentId,
      projectId: room.projectId,
      projectLabel: session.projectLabel,
      modelName: session.modelName,
      appearance,
      deskIndex,
      state: session.state,
      displayState: session.state,
      activity: session.activity,
      division: resolveDivision(session.state, session.activity),
      toolName: session.toolName,
      summary: session.summary,
      startedAt: session.startedAt,
      stateChangedAt: session.stateChangedAt,
      x: desk.seat.col,
      y: desk.seat.row,
      tile: { ...desk.seat },
      targetTile: { ...desk.seat },
      path: [],
      facing: 'up',
      mode: 'working',
      bubble: null,
      stateHoldUntilMs: isResultState(session.state)
        ? nowMs + this.config.resultHoldMs
        : 0,
      idleSinceMs: nowMs,
      nextPatrolAtMs: nowMs + this.randomPatrolDelay(),
      patrolStopsRemaining: 0,
      patrolStopKind: null,
      patrolDwellUntilMs: 0,
      chatPartnerKey: null,
      externalChatUntilMs: 0,
      animClockMs: 0,
    };

    this.applyStateTransition(room, dev, null, session.state, session.activity, nowMs);
    return dev;
  }

  private updateDeveloperFromSession(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    session: AgentSessionSnapshot,
    nowMs: number,
  ): void {
    const prevState = dev.state;
    const prevActivity = dev.activity;

    dev.modelName = session.modelName;
    dev.toolName = session.toolName;
    dev.summary = session.summary;
    dev.startedAt = session.startedAt;
    dev.stateChangedAt = session.stateChangedAt;
    dev.state = session.state;
    dev.activity = session.activity;

    const stateOrActivityChanged =
      prevState !== session.state || prevActivity !== session.activity;

    if (!stateOrActivityChanged) {
      return;
    }

    // Preserve brief success/failure celebration for 3.5s if followed immediately by idle
    if (
      session.state === 'idle' &&
      isResultState(dev.displayState) &&
      nowMs < dev.stateHoldUntilMs
    ) {
      return;
    }

    this.applyStateTransition(
      room,
      dev,
      prevState,
      session.state,
      session.activity,
      nowMs,
    );
  }

  private applyStateTransition(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    prevState: AgentState | null,
    nextState: AgentState,
    nextActivity: AgentActivity,
    nowMs: number,
  ): void {
    // Interrupt any ongoing idle patrol / coworker chat immediately on any active event
    if (nextState !== 'idle') {
      this.cancelPatrol(room, dev);
    }

    dev.displayState = nextState;
    dev.division = resolveDivision(nextState, nextActivity);

    if (nextState === 'waiting') {
      dev.stateHoldUntilMs = 0;
      dev.path = [];
      dev.mode = 'waiting';
      dev.bubble = { kind: 'wait', text: '!' };
      if (prevState !== 'waiting') {
        this.fxQueue.push({
          type: 'state_sfx',
          sfx: 'waiting',
          projectId: room.projectId,
          key: dev.key,
        });
      }
      return;
    }

    if (isResultState(nextState)) {
      dev.stateHoldUntilMs = nowMs + this.config.resultHoldMs;
      const target = this.pickTargetTileForState(room, dev, nextState, nextActivity);
      this.routeDeveloperTo(dev, target, false);
      if (dev.path.length === 0) {
        dev.mode = nextState === 'success' ? 'celebrating' : 'despairing';
      }
      dev.bubble = {
        kind: nextState === 'success' ? 'success' : 'failure',
        text: nextState === 'success' ? '✓' : '✕',
      };
      if (prevState !== nextState) {
        this.fxQueue.push({
          type: 'state_sfx',
          sfx: nextState,
          projectId: room.projectId,
          key: dev.key,
        });
        if (nextState === 'success') {
          this.fxQueue.push({
            type: 'confetti',
            projectId: room.projectId,
            x: dev.x,
            y: dev.y,
          });
        }
      }
      return;
    }

    dev.stateHoldUntilMs = 0;

    if (nextState === 'idle') {
      dev.idleSinceMs = nowMs;
      dev.nextPatrolAtMs = nowMs + this.randomPatrolDelay();
    }

    const target = this.pickTargetTileForState(room, dev, nextState, nextActivity);
    this.routeDeveloperTo(dev, target, false);
    this.syncDeveloperWorkingBubble(dev, nowMs);
  }

  private pickTargetTileForState(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    state: AgentState,
    activity: AgentActivity,
  ): TileCoord {
    const division = resolveDivision(state, activity);

    if (division === 'planning') {
      return this.pickBestSlot(room, dev.key, this.floorplan.planningSlots, dev.deskIndex);
    }

    if (division === 'qa') {
      return this.pickBestSlot(room, dev.key, this.floorplan.qaSlots, dev.deskIndex);
    }

    return { ...this.floorplan.desks[dev.deskIndex]!.seat };
  }

  private pickBestSlot(
    room: ProjectRoomSim,
    selfKey: string,
    slots: readonly TileCoord[],
    preferredIdx: number,
  ): TileCoord {
    const occupied = new Set<string>();
    for (const other of room.developers.values()) {
      if (other.key === selfKey) {
        continue;
      }
      occupied.add(`${other.targetTile.col},${other.targetTile.row}`);
    }

    for (let offset = 0; offset < slots.length; offset += 1) {
      const slot = slots[(preferredIdx + offset) % slots.length]!;
      if (!occupied.has(`${slot.col},${slot.row}`)) {
        return { ...slot };
      }
    }

    return { ...slots[preferredIdx % slots.length]! };
  }

  private routeDeveloperTo(
    dev: DeveloperEntity,
    goal: TileCoord,
    isPatrol: boolean,
  ): void {
    dev.targetTile = { ...goal };
    dev.path = routeFromPosition(this.floorplan, dev, goal);
    if (dev.path.length > 0) {
      dev.mode = isPatrol ? 'patrol_walking' : 'walking';
    } else if (!isPatrol) {
      dev.facing = 'up';
      dev.mode = this.settledModeForDisplayState(dev.displayState);
    }
  }

  private settledModeForDisplayState(state: AgentState): DeveloperMode {
    if (state === 'waiting') {
      return 'waiting';
    }
    if (state === 'success') {
      return 'celebrating';
    }
    if (state === 'failure') {
      return 'despairing';
    }
    return 'working';
  }

  private syncDeveloperWorkingBubble(dev: DeveloperEntity, nowMs: number): void {
    if (dev.externalChatUntilMs > nowMs && dev.displayState === 'idle') {
      dev.bubble = { kind: 'chat', text: '💬' };
      return;
    }

    switch (dev.displayState) {
      case 'waiting':
        dev.bubble = { kind: 'wait', text: '!' };
        break;
      case 'success':
        dev.bubble = { kind: 'success', text: '✓' };
        break;
      case 'failure':
        dev.bubble = { kind: 'failure', text: '✕' };
        break;
      case 'planning':
        dev.bubble = { kind: 'plan', text: '✎' };
        break;
      case 'thinking':
        dev.bubble = { kind: 'think', text: '…' };
        break;
      case 'running':
        dev.bubble = isQaActivity(dev.activity)
          ? { kind: 'qa', text: 'QA' }
          : null;
        break;
      default:
        dev.bubble = null;
        break;
    }
  }

  private tickDeveloper(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    dtSec: number,
    nowMs: number,
  ): void {
    // Release result hold once 3.5s elapses and actual state is idle
    if (
      isResultState(dev.displayState) &&
      dev.stateHoldUntilMs > 0 &&
      nowMs >= dev.stateHoldUntilMs &&
      dev.state === 'idle'
    ) {
      this.applyStateTransition(room, dev, dev.displayState, 'idle', 'idle', nowMs);
    }

    // Move along A* path if walking
    if (dev.path.length > 0) {
      const arrived = this.stepAlongPath(
        dev,
        this.config.devSpeedTilesPerSec * dtSec,
      );
      if (arrived) {
        if (dev.mode === 'patrol_walking') {
          this.onPatrolStopArrived(room, dev, nowMs);
        } else {
          dev.mode = this.settledModeForDisplayState(dev.displayState);
          dev.facing = 'up';
          this.syncDeveloperWorkingBubble(dev, nowMs);
        }
      }
      return;
    }

    // Handle active patrol dwell (coffee / hydrate / eat / sleep / jump / print / read / supply / chill / qa / browse / chat / sit / pet)
    if (
      dev.mode === 'patrol_coffee' ||
      dev.mode === 'patrol_hydrate' ||
      dev.mode === 'patrol_eat' ||
      dev.mode === 'patrol_sleep' ||
      dev.mode === 'patrol_jump' ||
      dev.mode === 'patrol_print' ||
      dev.mode === 'patrol_read' ||
      dev.mode === 'patrol_supply' ||
      dev.mode === 'patrol_chill' ||
      dev.mode === 'patrol_qa' ||
      dev.mode === 'patrol_browse' ||
      dev.mode === 'patrol_chat' ||
      dev.mode === 'patrol_sit' ||
      dev.mode === 'patrol_pet'
    ) {
      if (nowMs >= dev.patrolDwellUntilMs) {
        this.clearChatLink(room, dev.key);
        if (dev.patrolStopsRemaining > 0) {
          this.startNextPatrolStop(room, dev, nowMs);
        } else {
          // Return to Dev Desk
          dev.patrolStopKind = null;
          dev.nextPatrolAtMs = nowMs + this.randomPatrolDelay();
          const seat = this.floorplan.desks[dev.deskIndex]!.seat;
          this.routeDeveloperTo(dev, seat, false);
          this.syncDeveloperWorkingBubble(dev, nowMs);
        }
      }
      return;
    }

    // Trigger idle patrol once developer has stayed idle at desk long enough
    if (
      dev.displayState === 'idle' &&
      dev.mode === 'working' &&
      nowMs >= dev.nextPatrolAtMs
    ) {
      dev.patrolStopsRemaining = 1 + Math.floor(this.rng() * 3); // 1–3 stops
      this.startNextPatrolStop(room, dev, nowMs);
      return;
    }

    this.syncDeveloperWorkingBubble(dev, nowMs);
  }

  private startNextPatrolStop(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    nowMs: number,
  ): void {
    dev.patrolStopsRemaining = Math.max(0, dev.patrolStopsRemaining - 1);

    // Find eligible coworkers at or near their desks
    const coworkers = Array.from(room.developers.values()).filter(
      (other) =>
        other.key !== dev.key &&
        other.displayState !== 'waiting' &&
        other.mode !== 'patrol_walking' &&
        other.mode !== 'walking' &&
        other.chatPartnerKey === null,
    );

    const choices: PatrolStopKind[] = ['coffee', 'eat', 'sleep', 'jump', 'sit', 'browse'];
    if (this.petsEnabled && this.floorplan.petPlaySlots.length > 0) choices.push('pet');
    if (this.floorplan.chairSitSlots.length > 0) choices.push('sit');
    if (this.floorplan.hydrateSlots.length > 0) choices.push('hydrate');
    if (this.floorplan.printSlots.length > 0) choices.push('print');
    if (this.floorplan.readSlots.length > 0) choices.push('read');
    if (this.floorplan.supplySlots.length > 0) choices.push('supply');
    if (this.floorplan.chillSlots.length > 0) choices.push('chill');
    if (this.floorplan.qaBeaconSlots.length > 0) choices.push('qa');
    if (coworkers.length > 0) {
      choices.push('chat', 'chat'); // Slight preference for cozy socializing when coworkers exist
    }
    const choice = choices[Math.floor(this.rng() * choices.length)]!;
    dev.patrolStopKind = choice;

    if (choice === 'chat' && coworkers.length > 0) {
      const partner = coworkers[Math.floor(this.rng() * coworkers.length)]!;
      dev.chatPartnerKey = partner.key;
      const visitTile = this.floorplan.desks[partner.deskIndex]!.visit;
      this.routeDeveloperTo(dev, visitTile, true);
      if (dev.path.length === 0) {
        this.onPatrolStopArrived(room, dev, nowMs);
      }
      return;
    }

    const sitSlots = [...this.floorplan.loungeSitSlots, ...this.floorplan.chairSitSlots];
    const eatSlots =
      this.floorplan.cafeSlots.length > 0
        ? [...this.floorplan.cafeSlots, ...this.floorplan.coffeeSlots]
        : this.floorplan.coffeeSlots;
    const jumpSlots = this.petsEnabled
      ? [...this.floorplan.petPlaySlots, ...this.floorplan.loungeSitSlots]
      : this.floorplan.loungeSitSlots;

    const slots = choice === 'sit' ? sitSlots
      : choice === 'sleep' ? this.floorplan.loungeSitSlots
        : choice === 'eat' ? eatSlots
          : choice === 'jump' ? jumpSlots
            : choice === 'pet' ? this.floorplan.petPlaySlots
              : choice === 'browse' ? this.floorplan.planningSlots
                : choice === 'hydrate' ? this.floorplan.hydrateSlots
                  : choice === 'print' ? this.floorplan.printSlots
                    : choice === 'read' ? this.floorplan.readSlots
                      : choice === 'supply' ? this.floorplan.supplySlots
                        : choice === 'chill' ? this.floorplan.chillSlots
                          : choice === 'qa' ? this.floorplan.qaBeaconSlots
                            : [...this.floorplan.coffeeSlots, ...this.floorplan.cafeSlots];
    const preferred = Math.floor(this.rng() * slots.length);
    this.routeDeveloperTo(dev, this.pickBestSlot(room, dev.key, slots, preferred), true);
    if (dev.path.length === 0) {
      this.onPatrolStopArrived(room, dev, nowMs);
    }
  }

  private faceNearestFurniture(
    tile: TileCoord,
    kinds: ReadonlyArray<string>,
    fallback: Facing = 'up',
  ): Facing {
    let bestDist = Infinity;
    let bestFacing: Facing = fallback;
    for (const item of this.floorplan.furniture) {
      if (!kinds.includes(item.kind)) continue;
      const cx = item.col + (item.width - 1) * 0.5;
      const cy = item.row + (item.height - 1) * 0.5;
      const dx = cx - tile.col;
      const dy = cy - tile.row;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist < bestDist) {
        bestDist = dist;
        bestFacing = Math.abs(dy) >= Math.abs(dx)
          ? (dy < 0 ? 'up' : 'down')
          : (dx < 0 ? 'left' : 'right');
      }
    }
    return bestFacing;
  }

  private onPatrolStopArrived(
    room: ProjectRoomSim,
    dev: DeveloperEntity,
    nowMs: number,
  ): void {
    const dwell =
      this.config.patrolDwellMinMs +
      this.rng() * (this.config.patrolDwellMaxMs - this.config.patrolDwellMinMs);
    dev.patrolDwellUntilMs = nowMs + dwell;

    if (dev.patrolStopKind === 'chat') {
      dev.mode = 'patrol_chat';
      dev.facing = 'left';
      dev.bubble = { kind: 'chat', text: '💬' };

      if (dev.chatPartnerKey) {
        const partner = room.developers.get(dev.chatPartnerKey);
        if (partner) {
          partner.externalChatUntilMs = dev.patrolDwellUntilMs;
          if (partner.displayState === 'idle') {
            partner.bubble = { kind: 'chat', text: '💬' };
          }
        }
      }
      return;
    }

    if (dev.patrolStopKind === 'sit') {
      dev.mode = 'patrol_sit';
      dev.facing = 'down';
      dev.bubble = null;
      return;
    }

    if (dev.patrolStopKind === 'sleep') {
      dev.mode = 'patrol_sleep';
      dev.facing = 'down';
      dev.patrolDwellUntilMs = nowMs + dwell * 1.35;
      dev.bubble = { kind: 'sleep', text: 'Zzz' };
      return;
    }

    if (dev.patrolStopKind === 'eat') {
      dev.mode = 'patrol_eat';
      dev.facing = this.faceNearestFurniture(dev.tile, ['cafe_table', 'coffee_table', 'coffee_bar']);
      dev.bubble = { kind: 'eat', text: '🍙' };
      return;
    }

    if (dev.patrolStopKind === 'jump') {
      dev.mode = 'patrol_jump';
      dev.facing = 'down';
      dev.patrolDwellUntilMs = nowMs + dwell * 0.65;
      dev.bubble = { kind: 'jump', text: '★' };
      return;
    }

    if (dev.patrolStopKind === 'pet') {
      if (!this.petsEnabled) {
        dev.mode = 'patrol_sit';
        dev.facing = 'down';
        dev.bubble = null;
        return;
      }
      dev.mode = 'patrol_pet';
      dev.facing = 'right';
      dev.bubble = { kind: 'pet', text: '♥' };
      const firstPet = room.pets[0];
      if (firstPet) {
        firstPet.happyUntilMs = Math.max(firstPet.happyUntilMs, dev.patrolDwellUntilMs);
        this.fxQueue.push({
          type: 'pet_heart',
          projectId: room.projectId,
          petId: firstPet.id,
          x: firstPet.x,
          y: firstPet.y,
        });
      }
      return;
    }

    if (dev.patrolStopKind === 'browse') {
      dev.mode = 'patrol_browse';
      dev.facing = 'up';
      dev.bubble = { kind: 'plan', text: '…' };
      return;
    }

    if (dev.patrolStopKind === 'hydrate') {
      dev.mode = 'patrol_hydrate';
      dev.facing = this.faceNearestFurniture(dev.tile, ['water_cooler', 'beverage_fridge']);
      dev.bubble = { kind: 'water', text: '💧' };
      return;
    }

    if (dev.patrolStopKind === 'print') {
      dev.mode = 'patrol_print';
      dev.facing = this.faceNearestFurniture(dev.tile, ['photocopier', 'drawer_desk']);
      dev.bubble = { kind: 'print', text: '📄' };
      return;
    }

    if (dev.patrolStopKind === 'read') {
      dev.mode = 'patrol_read';
      dev.facing = this.faceNearestFurniture(dev.tile, [
        'bookshelf',
        'display_cabinet',
        'binder_cabinet',
        'wood_cabinet',
      ]);
      dev.bubble = { kind: 'book', text: '📖' };
      return;
    }

    if (dev.patrolStopKind === 'supply') {
      dev.mode = 'patrol_supply';
      dev.facing = this.faceNearestFurniture(dev.tile, ['boxes']);
      dev.bubble = { kind: 'box', text: '📦' };
      return;
    }

    if (dev.patrolStopKind === 'chill') {
      dev.mode = 'patrol_chill';
      dev.facing = this.faceNearestFurniture(dev.tile, ['lava_lamp']);
      dev.bubble = { kind: 'lava', text: '✨' };
      return;
    }

    if (dev.patrolStopKind === 'qa') {
      dev.mode = 'patrol_qa';
      dev.facing = this.faceNearestFurniture(dev.tile, ['qa_led_pillar', 'qa_bench', 'server_rack']);
      dev.bubble = { kind: 'qa', text: '✓' };
      return;
    }

    dev.mode = 'patrol_coffee';
    dev.facing = this.faceNearestFurniture(dev.tile, ['coffee_bar', 'cafe_table', 'coffee_table']);
    dev.bubble = { kind: 'coffee', text: '☕' };
  }

  private cancelPatrol(room: ProjectRoomSim, dev: DeveloperEntity): void {
    this.clearChatLink(room, dev.key);
    dev.patrolStopsRemaining = 0;
    dev.patrolStopKind = null;
    dev.patrolDwellUntilMs = 0;
  }

  private clearChatLink(room: ProjectRoomSim, devKey: string): void {
    const dev = room.developers.get(devKey);
    if (dev?.chatPartnerKey) {
      const partner = room.developers.get(dev.chatPartnerKey);
      if (partner) {
        partner.externalChatUntilMs = 0;
        if (partner.bubble?.kind === 'chat' && partner.mode !== 'patrol_chat') {
          partner.bubble = null;
        }
      }
      dev.chatPartnerKey = null;
    }

    for (const other of room.developers.values()) {
      if (other.chatPartnerKey === devKey) {
        other.chatPartnerKey = null;
      }
    }
  }

  private createSubAgent(
    room: ProjectRoomSim,
    session: AgentSessionSnapshot,
    parentKey: string,
  ): SubAgentEntity {
    const anchor = this.findSubAgentAnchor(room, parentKey);
    const appearance = generateCharacterAppearance(
      `${session.sessionId}:${session.agentId}`,
      session.provider,
    );

    return {
      key: session.key,
      parentKey,
      provider: session.provider,
      sessionId: session.sessionId,
      agentId: session.agentId,
      projectId: room.projectId,
      appearance,
      state: session.state,
      summary: session.summary,
      x: anchor.col,
      y: anchor.row,
      tile: { ...anchor },
      path: [],
      facing: 'up',
      animClockMs: 0,
    };
  }

  private findSubAgentAnchor(
    room: ProjectRoomSim,
    parentKey: string,
  ): TileCoord {
    const parent = room.developers.get(parentKey);
    if (!parent) {
      return { ...this.floorplan.desks[0]!.visit };
    }

    const pCol = Math.round(parent.x);
    const pRow = Math.round(parent.y);
    const offsets: readonly TileCoord[] = [
      { col: 1, row: 0 },
      { col: -1, row: 0 },
      { col: 0, row: 1 },
      { col: 1, row: 1 },
      { col: -1, row: 1 },
    ];
    for (const offset of offsets) {
      const c = pCol + offset.col;
      const r = pRow + offset.row;
      if (isTransitTile(this.floorplan, c, r)) {
        return { col: c, row: r };
      }
    }
    return nearestTransit(this.floorplan, pCol, pRow);
  }

  private tickSubAgent(
    room: ProjectRoomSim,
    sub: SubAgentEntity,
    dtSec: number,
  ): void {
    const desired = this.findSubAgentAnchor(room, sub.parentKey);
    const distToDesired =
      Math.abs(desired.col - sub.x) + Math.abs(desired.row - sub.y);

    if (sub.path.length === 0 && distToDesired > 1.5) {
      sub.path = findPath(
        this.floorplan,
        { col: Math.round(sub.x), row: Math.round(sub.y) },
        desired,
      );
    }

    if (sub.path.length > 0) {
      this.stepAlongPath(sub, this.config.subAgentSpeedTilesPerSec * dtSec);
    }
  }

  private tickPet(pet: PetEntity, dtSec: number, nowMs: number): void {
    if (pet.mode === 'happy') {
      if (nowMs >= pet.happyUntilMs) {
        pet.mode = 'idle';
      }
      return;
    }

    if (pet.path.length > 0) {
      const arrived = this.stepAlongPath(
        pet,
        this.config.petSpeedTilesPerSec * dtSec,
      );
      if (arrived) {
        if (pet.targetInteractionId) {
          const spot = this.floorplan.petInteractions.find(
            (s) => s.id === pet.targetInteractionId,
          );
          if (spot && spot.modes.length > 0) {
            const chosenMode =
              spot.modes[Math.floor(this.rng() * spot.modes.length)]!;
            pet.mode = chosenMode;
            pet.activeInteractionId = spot.id;
            pet.targetInteractionId = null;
            pet.facing = 'right';
            pet.nextRoamAtMs = nowMs + this.randomPetDelay();
            return;
          }
        }
        pet.activeInteractionId = null;
        pet.targetInteractionId = null;
        const settleRoll = this.rng();
        pet.mode = settleRoll < 0.35 ? 'nap' : settleRoll < 0.65 ? 'groom' : 'idle';
        pet.nextRoamAtMs = nowMs + this.randomPetDelay();
      }
      return;
    }

    if (nowMs >= pet.nextRoamAtMs) {
      const currentTile = { col: Math.round(pet.x), row: Math.round(pet.y) };
      pet.activeInteractionId = null;

      // 60% chance to visit a Pet Corner furniture interaction spot!
      const eligibleSpots = this.floorplan.petInteractions.filter(
        (s) => s.species === 'both' || s.species === pet.species,
      );
      if (eligibleSpots.length > 0 && this.rng() < 0.65) {
        const spot =
          eligibleSpots[Math.floor(this.rng() * eligibleSpots.length)]!;
        const path = routeFromPosition(this.floorplan, pet, spot.standTile);
        pet.targetInteractionId = spot.id;
        if (path.length > 0) {
          pet.path = path;
          pet.mode = 'walking';
        } else {
          // Already standing at the furniture spot -> start interacting right away
          const chosenMode =
            spot.modes[Math.floor(this.rng() * spot.modes.length)]!;
          pet.mode = chosenMode;
          pet.activeInteractionId = spot.id;
          pet.targetInteractionId = null;
          pet.nextRoamAtMs = nowMs + this.randomPetDelay();
        }
        return;
      }

      const waypoints = this.floorplan.petRoamWaypoints;
      let dest = waypoints[Math.floor(this.rng() * waypoints.length)]!;
      if (tilesEqual(dest, currentTile) && waypoints.length > 1) {
        const idx = waypoints.findIndex((w) => tilesEqual(w, currentTile));
        dest = waypoints[(idx + 1) % waypoints.length]!;
      }

      pet.targetInteractionId = null;
      const path = routeFromPosition(this.floorplan, pet, dest);
      if (path.length > 0) {
        pet.path = path;
        pet.mode = 'walking';
      } else {
        pet.nextRoamAtMs = nowMs + this.randomPetDelay();
      }
    }
  }

  private stepAlongPath(
    mover: { x: number; y: number; tile: TileCoord; path: TileCoord[]; facing: Facing },
    maxStep: number,
  ): boolean {
    let remaining = maxStep;

    while (remaining > 0 && mover.path.length > 0) {
      const next = mover.path[0]!;
      const dx = next.col - mover.x;
      const dy = next.row - mover.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0.0001) {
        mover.x = next.col;
        mover.y = next.row;
        mover.tile = { ...next };
        mover.path.shift();
        continue;
      }

      mover.facing = computeFacing(dx, dy, mover.facing);

      if (remaining >= dist) {
        mover.x = next.col;
        mover.y = next.row;
        mover.tile = { ...next };
        mover.path.shift();
        remaining -= dist;
      } else {
        const ratio = remaining / dist;
        mover.x += dx * ratio;
        mover.y += dy * ratio;
        remaining = 0;
      }
    }

    return mover.path.length === 0;
  }

  private refreshRoomQaLed(room: ProjectRoomSim): void {
    let hasFail = false;
    let hasPass = false;
    let hasRunning = false;

    for (const dev of room.developers.values()) {
      if (dev.division !== 'qa' && !isQaActivity(dev.activity)) {
        continue;
      }
      if (dev.displayState === 'failure') {
        hasFail = true;
      } else if (dev.displayState === 'success') {
        hasPass = true;
      } else if (dev.displayState === 'running') {
        hasRunning = true;
      }
    }

    room.qaLedState = hasFail
      ? 'fail'
      : hasPass
        ? 'pass'
        : hasRunning
          ? 'running'
          : 'neutral';
  }

  private randomPatrolDelay(): number {
    return (
      this.config.patrolMinDelayMs +
      this.rng() * (this.config.patrolMaxDelayMs - this.config.patrolMinDelayMs)
    );
  }

  private randomPetDelay(): number {
    return (
      this.config.petRoamMinDelayMs +
      this.rng() * (this.config.petRoamMaxDelayMs - this.config.petRoamMinDelayMs)
    );
  }
}
