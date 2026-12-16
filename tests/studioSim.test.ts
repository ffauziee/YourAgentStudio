import { describe, expect, it, vi } from 'vitest';
import { deliverSessionAlerts } from '../client/sessionAlerts.ts';
import { createEditor, drop } from '../client/editor/layoutEditor.ts';
import { isTransitTile } from '../client/simulation/floorplan.ts';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import { StudioSimulation } from '../client/simulation/studioSim.ts';
import {
  makeSessionKey,
  resolveDivision,
  type AgentActivity,
  type AgentSessionSnapshot,
  type AgentState,
  type Provider,
} from '../shared/protocol.ts';

function makeSnapshot(
  overrides: Partial<AgentSessionSnapshot> & {
    provider?: Provider;
    sessionId?: string;
    agentId?: string;
    state?: AgentState;
    activity?: AgentActivity;
  } = {},
): AgentSessionSnapshot {
  const provider = overrides.provider ?? 'codex';
  const sessionId = overrides.sessionId ?? 's1';
  const agentId = overrides.agentId ?? 'main';
  const state = overrides.state ?? 'idle';
  const activity = overrides.activity ?? 'idle';

  return {
    key: makeSessionKey(provider, sessionId, agentId),
    provider,
    sessionId,
    agentId,
    projectId: overrides.projectId ?? 'D:\\Projects\\agent-studio',
    projectLabel: overrides.projectLabel ?? 'agent-studio',
    state,
    activity,
    division: resolveDivision(state, activity),
    startedAt: 1000,
    stateChangedAt: 1000,
    lastSeenAt: 1000,
    lastOccurredAt: 1000,
    history: [],
    ...overrides,
  };
}

function advanceSim(
  sim: StudioSimulation,
  totalMs: number,
  startNowMs: number,
  stepMs = 100,
): number {
  let now = startNowMs;
  let remaining = totalMs;
  while (remaining > 0) {
    const dt = Math.min(stepMs, remaining);
    now += dt;
    sim.tick(dt, now);
    remaining -= dt;
  }
  return now;
}

describe('StudioSimulation', () => {
  it('updates status and alerts without frames and retains only visible effects', ({ onTestFinished }) => {
    const page = { hidden: true };
    const notify = vi.fn();
    vi.stubGlobal('document', page);
    vi.stubGlobal('Notification', class {
      static permission = 'granted';
      constructor(title: string) { notify(title); }
    });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const sim = new StudioSimulation();
    const audio = { playSfx: vi.fn() };
    let waiting = new Set<string>();
    const sync = (state: AgentState) => {
      const session = makeSnapshot({ state });
      sim.syncSessions([session]);
      waiting = deliverSessionAlerts([session], waiting, { sim, audio, desktopNotification: true });
      expect(sim.getDeveloper(session.key)?.state).toBe(state);
    };

    sync('coding');
    sync('waiting');
    sync('waiting');
    sync('success');
    sync('failure');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(audio.playSfx.mock.calls).toEqual([['waiting'], ['success'], ['failure']]);
    expect(sim.drainFxEvents()).toEqual([]);

    page.hidden = false;
    sync('failure');
    sync('waiting');
    sync('success');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(audio.playSfx).toHaveBeenCalledTimes(5);
    expect(sim.drainFxEvents().map(event => event.type)).toEqual(['confetti']);
  });

  it('replans existing rooms in place and uses the saved workstations for later projects', () => {
    const sim = new StudioSimulation();
    const activities = [
      ['coding', 'edit'], ['waiting', 'permission'], ['running', 'test'],
      ['planning', 'plan'], ['idle', 'idle'], ['success', 'test'],
    ] as const;
    const sessions = activities.flatMap(([state, activity], i) => [
      makeSnapshot({ sessionId: String(i), state, activity, projectId: 'first' }),
      makeSnapshot({ sessionId: String(i), agentId: 'sub', parentAgentId: 'main', projectId: 'first' }),
    ]);
    sessions.push(makeSnapshot({ projectId: 'second', sessionId: 'other' }));
    sim.syncSessions(sessions, 1000);
    sim.tick(120, 1120);
    const room = sim.getRoom('first')!;
    const devs = [...room.developers.values()];
    const heldUntil = devs[5].stateHoldUntilMs;
    const oldSeat = sim.floorplan.desks[1].seat;
    const pet = room.pets[0];
    Object.assign(pet, { activeInteractionId: 'cat-tree', mode: 'perch', x: oldSeat.col, y: oldSeat.row });
    const draft = createDefaultLayout();
    for (const [id, col, row] of [
      ['desk-0', 14, 6], ['desk-1', 18, 7], ['cat-tree', 34, 17],
      ['qa-bench-2', 30, 10], ['plan-table', 4, 7],
    ] as const) Object.assign(draft.furniture.find(i => i.id === id)!, { col, row });
    const plan = createFloorplan(draft);
    sim.replaceFloorplan(plan, 1120);
    expect(sim.getRoom('first')).toBe(room);
    expect(room.subAgents.size).toBe(6);
    expect(room.pets).toHaveLength(2);
    expect(pet).toMatchObject({ mode: 'idle', activeInteractionId: null, targetInteractionId: null });
    expect(devs[5].stateHoldUntilMs).toBe(heldUntil);
    expect(devs[1].mode).toBe('waiting');
    expect(devs[1].tile).not.toEqual(oldSeat);
    expect(devs[0].targetTile).toEqual(plan.desks[0].seat);
    expect(plan.qaSlots).toContainEqual(devs[2].targetTile);
    expect(plan.planningSlots).toContainEqual(devs[3].targetTile);
    for (const [index, dev] of devs.entries()) {
      expect(sim.getDeveloper(dev.key)).toBe(dev);
      expect([dev.state, dev.activity, dev.deskIndex]).toEqual([...activities[index], index]);
    }
    const movers = [...devs, ...room.subAgents.values(), ...room.pets];
    for (let frame = 0; frame < 120; frame++) {
      for (const mover of movers) {
        const seat = 'deskIndex' in mover ? plan.desks[mover.deskIndex].seat : null;
        for (const round of [Math.floor, Math.ceil]) {
          const col = round(mover.x), row = round(mover.y);
          expect(isTransitTile(plan, col, row) || (seat?.col === col && seat.row === row)).toBe(true);
        }
      }
      sim.tick(60, 1120 + frame * 60);
    }
    expect(sim.getRoom('second')!.developers.get(sessions.at(-1)!.key)!.tile).toEqual(plan.desks[0].seat);
    const fresh = makeSnapshot({ projectId: 'third', sessionId: 'new' });
    sim.syncSessions([...sessions, fresh], 9000);
    expect(sim.getDeveloper(fresh.key)!.tile).toEqual(plan.desks[0].seat);
  });

  it('keeps new sessions on the live desks while a standby layout draft is open', () => {
    const sim = new StudioSimulation();
    const editor = createEditor(sim.floorplan);
    const desk = editor.draft.furniture.find(item => item.id === 'desk-0')!;
    const edited = drop(editor, { ...desk, col: 14 });
    const first = makeSnapshot({ projectId: 'first' });
    sim.syncSessions([first]);
    sim.syncSessions([first, makeSnapshot({ projectId: 'second', sessionId: 'two' })]);
    expect(sim.getRooms()).toHaveLength(2);
    for (const room of sim.getRooms()) {
      expect([...room.developers.values()][0].tile).toEqual({ col: 14, row: 7 });
    }
    expect(createFloorplan(edited.draft).desks[0].seat).toEqual({ col: 15, row: 7 });
    expect(createEditor(sim.floorplan).draft).toEqual(editor.initial);
  });

  it('uses one custom floorplan across projects without sharing their developers', () => {
    const layout = createDefaultLayout();
    layout.furniture.find(item => item.id === 'desk-0')!.col = 14;
    const sim = new StudioSimulation({}, createFloorplan(layout));
    sim.syncSessions([
      makeSnapshot({ projectId: 'first', sessionId: 'one' }),
      makeSnapshot({ projectId: 'second', sessionId: 'two' }),
    ]);
    expect(sim.getRooms()).toHaveLength(2);
    for (const room of sim.getRooms()) {
      expect([...room.developers.values()]).toMatchObject([
        { projectId: room.projectId, tile: { col: 15, row: 7 } },
      ]);
    }
  });

  it('shares one studio across Windows path variants and keeps each agent at its own desk', () => {
    const sim = new StudioSimulation();
    const codex = makeSnapshot({ projectId: 'D:\\Projects\\agent-studio' });
    const ag = makeSnapshot({ provider: 'antigravity', projectId: 'd:\\Projects\\agent-studio' });
    const sub = makeSnapshot({
      agentId: 'helper', parentAgentId: 'main', projectId: 'd:/projects/AGENT-STUDIO/',
    });
    sim.syncSessions([codex, ag, sub]);
    expect(sim.getRooms()).toHaveLength(1);
    const room = sim.getRoom(ag.projectId)!;
    expect(room.developers.size).toBe(2);
    expect(room.subAgents.get(sub.key)?.projectId).toBe(room.projectId);
    const first = room.developers.get(codex.key)!;
    expect(first.deskIndex).not.toBe(room.developers.get(ag.key)?.deskIndex);
    sim.syncSessions([ag, { ...codex, projectId: sub.projectId }]);
    expect(sim.getRoom(codex.projectId)).toBe(room);
    expect(sim.getDeveloper(codex.key)).toBe(first);
  });

  it('keeps same-named folders in different directories or drives separate', () => {
    const sim = new StudioSimulation();
    const paths = ['D:/Team/agent-studio', 'D:/Other/agent-studio', 'E:/Team/agent-studio'];
    sim.syncSessions(paths.map((projectId, i) => makeSnapshot({ projectId, sessionId: String(i) })));
    expect(sim.getRooms()).toHaveLength(3);
  });

  it('keeps moving developers, assistants and pets on clear lanes through interruptions', () => {
    const sim = new StudioSimulation({ rngSeed: 52, patrolMinDelayMs: 500, patrolMaxDelayMs: 900 });
    const phases = [
      { state: 'planning', activity: 'plan', frames: 89 },
      { state: 'running', activity: 'test', frames: 156 },
      { state: 'waiting', activity: 'permission', frames: 7 },
      { state: 'coding', activity: 'edit', frames: 167 },
      { state: 'idle', activity: 'idle', frames: 600 },
    ] as const;
    let now = 10000;
    for (const { frames, ...phase } of phases) {
      const sessions = sim.floorplan.desks.flatMap(({ index: desk }) => {
        const sessionId = 'desk-' + desk;
        return [
          makeSnapshot({ sessionId, ...phase }),
          makeSnapshot({ sessionId, agentId: 'sub', parentAgentId: 'main', activity: 'subagent' }),
        ];
      });
      sim.syncSessions(sessions, now);
      const room = sim.getRooms()[0]!;
      expect(room.developers.size).toBe(6);
      expect(room.subAgents.size).toBe(6);
      const movers = [...room.developers.values(), ...room.subAgents.values(), ...room.pets];
      for (let frame = 0; frame < frames; frame++) {
        now += 47;
        sim.tick(47, now);
        if (frame === 62) sim.petAnimal(room.projectId, room.pets[0]!.id, now);
        for (const mover of movers) {
          const { x, y } = mover;
          const seat = 'deskIndex' in mover ? sim.floorplan.desks[mover.deskIndex]!.seat : null;
          const onAxis = Number.isInteger(x) || Number.isInteger(y);
          // Check both endpoints of the occupied segment, including fractional frames.
          const clear = (col: number, row: number) =>
            (seat?.col === col && seat.row === row) || isTransitTile(sim.floorplan, col, row);
          if (!onAxis || !clear(Math.floor(x), Math.floor(y)) || !clear(Math.ceil(x), Math.ceil(y))) {
            throw new Error('Blocked movement at ' + x + ', ' + y + ' during ' + phase.activity);
          }
        }
      }
    }
  });

  it('routes developers across Planning, Dev, and QA divisions and holds test success for 3.5s', () => {
    const sim = new StudioSimulation({ rngSeed: 1234 });
    let now = 10_000;

    // 1. Planning -> Planning Whiteboard
    sim.syncSessions(
      [makeSnapshot({ state: 'planning', activity: 'plan' })],
      now,
    );
    now = advanceSim(sim, 6000, now);

    const dev = sim.getDeveloper('codex:s1:main')!;
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;
    expect(dev.division).toBe('planning');
    expect(dev.tile.col).toBeLessThanOrEqual(room.theme ? 10 : 10);
    expect(dev.mode).toBe('working');

    // 2. Running tests -> QA Test Bench + QA LED running
    sim.syncSessions(
      [makeSnapshot({ state: 'running', activity: 'test' })],
      now,
    );
    now = advanceSim(sim, 8000, now);
    expect(dev.division).toBe('qa');
    expect(dev.tile.col).toBeGreaterThanOrEqual(26);
    expect(room.qaLedState).toBe('running');

    // 3. Test success -> QA LED pass + confetti FX + 3.5s hold even when idle arrives early
    sim.drainFxEvents();
    sim.syncSessions(
      [makeSnapshot({ state: 'success', activity: 'test' })],
      now,
    );
    const fx = sim.drainFxEvents();
    expect(fx.some((e) => e.type === 'confetti')).toBe(true);
    expect(fx.some((e) => e.type === 'state_sfx' && e.sfx === 'success')).toBe(
      true,
    );
    expect(room.qaLedState).toBe('pass');

    // Immediate Stop -> idle arrives 500ms later; celebration must still hold
    now = advanceSim(sim, 500, now);
    sim.syncSessions([makeSnapshot({ state: 'idle', activity: 'idle' })], now);
    expect(dev.displayState).toBe('success');

    // After full 3.5s hold elapses, developer returns to Dev Desk
    now = advanceSim(sim, 4000, now);
    expect(dev.displayState).toBe('idle');
    now = advanceSim(sim, 7000, now);
    expect(dev.tile).toEqual(sim.floorplan.desks[dev.deskIndex]!.seat);
  });

  it('triggers idle patrol and immediately interrupts patrol on a new coding event', () => {
    const sim = new StudioSimulation({
      rngSeed: 77,
      patrolMinDelayMs: 2000,
      patrolMaxDelayMs: 2500,
    });
    let now = 10_000;

    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', state: 'idle', activity: 'idle' }),
        makeSnapshot({
          provider: 'antigravity',
          sessionId: 's2',
          state: 'coding',
          activity: 'edit',
        }),
      ],
      now,
    );

    const dev1 = sim.getDeveloper('codex:s1:main')!;
    const deskSeat = sim.floorplan.desks[dev1.deskIndex]!.seat;
    expect(dev1.tile).toEqual(deskSeat);

    // Advance past patrol delay so dev1 begins walking on patrol
    now = advanceSim(sim, 3000, now);
    expect(dev1.mode.startsWith('patrol_')).toBe(true);

    // New coding event must immediately cancel patrol and route back to desk
    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', state: 'coding', activity: 'edit' }),
        makeSnapshot({
          provider: 'antigravity',
          sessionId: 's2',
          state: 'coding',
          activity: 'edit',
        }),
      ],
      now,
    );
    expect(dev1.patrolStopKind).toBeNull();
    expect(dev1.patrolStopsRemaining).toBe(0);
    expect(dev1.displayState).toBe('coding');

    now = advanceSim(sim, 6000, now);
    expect(dev1.tile).toEqual(deskSeat);
    expect(dev1.mode).toBe('working');
  });

  it('freezes developer in waiting state with urgent alert and SFX', () => {
    const sim = new StudioSimulation();
    let now = 10_000;

    sim.syncSessions(
      [makeSnapshot({ state: 'planning', activity: 'plan' })],
      now,
    );
    now = advanceSim(sim, 400, now);
    sim.drainFxEvents();

    sim.syncSessions(
      [makeSnapshot({ state: 'waiting', activity: 'permission' })],
      now,
    );

    const dev = sim.getDeveloper('codex:s1:main')!;
    expect(dev.mode).toBe('waiting');
    expect(dev.path).toHaveLength(0);
    expect(dev.bubble?.kind).toBe('wait');
    expect(
      sim
        .drainFxEvents()
        .some((e) => e.type === 'state_sfx' && e.sfx === 'waiting'),
    ).toBe(true);
  });

  it('spawns sub-agents near parent, follows movement, and emits despawn FX on removal', () => {
    const sim = new StudioSimulation();
    let now = 10_000;

    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', agentId: 'main', state: 'coding', activity: 'edit' }),
        makeSnapshot({
          sessionId: 's1',
          agentId: 'sub-1',
          parentAgentId: 'main',
          state: 'thinking',
          activity: 'subagent',
        }),
      ],
      now,
    );

    const room = sim.getRoom('D:\\Projects\\agent-studio')!;
    expect(room.subAgents.size).toBe(1);
    expect(sim.drainFxEvents().some((e) => e.type === 'subagent_spawn')).toBe(
      true,
    );

    // Move parent to QA and verify sub-agent follows
    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', agentId: 'main', state: 'running', activity: 'test' }),
        makeSnapshot({
          sessionId: 's1',
          agentId: 'sub-1',
          parentAgentId: 'main',
          state: 'thinking',
          activity: 'subagent',
        }),
      ],
      now,
    );
    now = advanceSim(sim, 9000, now);
    const parent = room.developers.get('codex:s1:main')!;
    const sub = room.subAgents.get('codex:s1:sub-1')!;
    const dist = Math.abs(parent.x - sub.x) + Math.abs(parent.y - sub.y);
    expect(dist).toBeLessThanOrEqual(2.5);

    // Remove sub-agent and verify despawn FX
    sim.syncSessions(
      [makeSnapshot({ sessionId: 's1', agentId: 'main', state: 'idle', activity: 'idle' })],
      now,
    );
    expect(room.subAgents.size).toBe(0);
    expect(sim.drainFxEvents().some((e) => e.type === 'subagent_despawn')).toBe(
      true,
    );
  });

  it('roams cat & dog independently and handles pet click interaction', () => {
    const sim = new StudioSimulation({
      rngSeed: 55,
      petRoamMinDelayMs: 1000,
      petRoamMaxDelayMs: 1500,
    });
    let now = 10_000;

    sim.syncSessions([makeSnapshot()], now);
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;
    expect(room.pets).toHaveLength(2);
    expect(room.pets.map((p) => p.species).sort()).toEqual(['cat', 'dog']);

    const initialCatPos = { x: room.pets[0]!.x, y: room.pets[0]!.y };
    now = advanceSim(sim, 4000, now);
    const catMoved =
      room.pets[0]!.x !== initialCatPos.x ||
      room.pets[0]!.y !== initialCatPos.y ||
      room.pets[0]!.mode === 'walking';
    expect(catMoved).toBe(true);

    // Clicking the dog triggers happy mode + heart FX + pet SFX
    sim.drainFxEvents();
    const ok = sim.petAnimal(room.projectId, 'dog', now);
    expect(ok).toBe(true);
    const dog = room.pets.find((p) => p.id === 'dog')!;
    expect(dog.mode).toBe('happy');
    const fx = sim.drainFxEvents();
    expect(fx.some((e) => e.type === 'pet_heart' && e.petId === 'dog')).toBe(
      true,
    );
    expect(fx.some((e) => e.type === 'state_sfx' && e.sfx === 'pet')).toBe(
      true,
    );
  });

  it('allows pets to visit Pet Corner furniture and trigger interaction modes', () => {
    const sim = new StudioSimulation({
      rngSeed: 7,
      petRoamMinDelayMs: 500,
      petRoamMaxDelayMs: 800,
    });
    let now = 10_000;
    sim.syncSessions([makeSnapshot()], now);
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;

    const interactionModes = new Set([
      'scratch',
      'perch',
      'bed_nap',
      'eat',
      'play',
    ]);
    let observedInteraction = false;

    for (let i = 0; i < 40; i += 1) {
      now = advanceSim(sim, 1000, now);
      if (room.pets.some((p) => interactionModes.has(p.mode))) {
        observedInteraction = true;
        break;
      }
    }

    expect(observedInteraction).toBe(true);
    expect(sim.floorplan.petInteractions.length).toBeGreaterThanOrEqual(4);
  });

  it('lets idle developers walk, jump, sleep, eat, drink, and interact with characters & furniture', () => {
    const sim = new StudioSimulation({
      rngSeed: 19,
      patrolMinDelayMs: 400,
      patrolMaxDelayMs: 600,
      patrolDwellMinMs: 700,
      patrolDwellMaxMs: 900,
    });
    let now = 10_000;
    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', state: 'idle', activity: 'idle' }),
        makeSnapshot({ provider: 'antigravity', sessionId: 's2', state: 'idle', activity: 'idle' }),
        makeSnapshot({ sessionId: 's3', state: 'idle', activity: 'idle' }),
      ],
      now,
    );

    const observedModes = new Set<string>();
    const observedBubbles = new Set<string>();
    let observedWalk = false;
    let observedChairSit = false;
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;

    for (let step = 0; step < 500; step += 1) {
      now = advanceSim(sim, 400, now);
      for (const dev of room.developers.values()) {
        if (dev.path.length > 0) {
          observedWalk = true;
        }
        if (dev.mode.startsWith('patrol_') && dev.mode !== 'patrol_walking') {
          observedModes.add(dev.mode);
          if (dev.bubble) observedBubbles.add(dev.bubble.kind);
          if (
            dev.mode === 'patrol_sit' &&
            sim.floorplan.chairSitSlots.some(
              (s) => s.col === dev.tile.col && s.row === dev.tile.row,
            )
          ) {
            observedChairSit = true;
          }
        }
      }
    }

    expect(observedWalk).toBe(true);
    expect(observedChairSit).toBe(true);
    expect(observedModes.has('patrol_coffee')).toBe(true);
    expect(observedModes.has('patrol_hydrate')).toBe(true);
    expect(observedModes.has('patrol_eat')).toBe(true);
    expect(observedModes.has('patrol_sleep')).toBe(true);
    expect(observedModes.has('patrol_jump')).toBe(true);
    expect(observedModes.has('patrol_chat')).toBe(true);
    expect(observedModes.has('patrol_print')).toBe(true);
    expect(observedModes.has('patrol_read')).toBe(true);
    expect(observedModes.has('patrol_supply')).toBe(true);
    expect(observedModes.has('patrol_chill')).toBe(true);
    expect(observedModes.has('patrol_qa')).toBe(true);
    expect(observedModes.has('patrol_sit')).toBe(true);
    expect(observedBubbles.has('coffee')).toBe(true);
    expect(observedBubbles.has('water')).toBe(true);
    expect(observedBubbles.has('eat')).toBe(true);
    expect(observedBubbles.has('sleep')).toBe(true);
    expect(observedBubbles.has('jump')).toBe(true);
    expect(observedBubbles.has('print')).toBe(true);
    expect(observedBubbles.has('book')).toBe(true);
    expect(observedBubbles.has('box')).toBe(true);
    expect(observedBubbles.has('lava')).toBe(true);
    expect(observedBubbles.has('qa')).toBe(true);
  });

  it('suppresses pet patrol stops and pet_heart FX when pets are hidden', () => {
    const sim = new StudioSimulation({
      rngSeed: 19,
      patrolMinDelayMs: 300,
      patrolMaxDelayMs: 500,
      patrolDwellMinMs: 500,
      patrolDwellMaxMs: 700,
    });
    sim.setPetsEnabled(false);
    let now = 10_000;
    sim.syncSessions(
      [
        makeSnapshot({ sessionId: 's1', state: 'idle', activity: 'idle' }),
        makeSnapshot({ provider: 'antigravity', sessionId: 's2', state: 'idle', activity: 'idle' }),
      ],
      now,
    );
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;

    let sawPatrol = false;
    for (let step = 0; step < 150; step += 1) {
      now = advanceSim(sim, 300, now);
      for (const dev of room.developers.values()) {
        expect(dev.mode).not.toBe('patrol_pet');
        expect(dev.patrolStopKind).not.toBe('pet');
        if (dev.mode.startsWith('patrol_')) sawPatrol = true;
      }
      const fx = sim.drainFxEvents();
      expect(fx.some((e) => e.type === 'pet_heart')).toBe(false);
      expect(fx.some((e) => e.type === 'state_sfx' && e.sfx === 'pet')).toBe(false);
    }
    expect(sawPatrol).toBe(true);
  });

  it('converges mid-patrol developers, mid-walk pets, and rotated workstations after replaceFloorplan', () => {
    const sim = new StudioSimulation({
      rngSeed: 31,
      patrolMinDelayMs: 250,
      patrolMaxDelayMs: 400,
      petRoamMinDelayMs: 250,
      petRoamMaxDelayMs: 400,
    });
    let now = 10_000;
    const sessions = [
      makeSnapshot({ sessionId: 's0', state: 'idle', activity: 'idle' }),
      makeSnapshot({ sessionId: 's1', state: 'coding', activity: 'edit' }),
      makeSnapshot({ sessionId: 's2', state: 'planning', activity: 'plan' }),
      makeSnapshot({ sessionId: 's3', state: 'running', activity: 'test' }),
      makeSnapshot({ sessionId: 's4', state: 'waiting', activity: 'permission' }),
      makeSnapshot({ sessionId: 's5', state: 'idle', activity: 'idle' }),
      makeSnapshot({ sessionId: 's1', agentId: 'sub', parentAgentId: 'main', activity: 'subagent' }),
    ];
    sim.syncSessions(sessions, now);
    now = advanceSim(sim, 1200, now);

    const layout = createDefaultLayout();
    const desk1 = layout.furniture.find((item) => item.id === 'desk-1')!;
    desk1.facing = 'north';
    const plan = createFloorplan(layout);

    sim.replaceFloorplan(plan, now);
    const room = sim.getRoom('D:\\Projects\\agent-studio')!;
    const devs = [...room.developers.values()];
    const movers = [...devs, ...room.subAgents.values(), ...room.pets];

    for (let step = 0; step < 200; step += 1) {
      now += 60;
      sim.tick(60, now);
      for (const mover of movers) {
        const seat = 'deskIndex' in mover ? plan.desks[mover.deskIndex]!.seat : null;
        for (const round of [Math.floor, Math.ceil]) {
          const col = round(mover.x);
          const row = round(mover.y);
          expect(isTransitTile(plan, col, row) || (seat?.col === col && seat.row === row)).toBe(true);
        }
      }
    }

    const codingDev = room.developers.get('codex:s1:main')!;
    const planningDev = room.developers.get('codex:s2:main')!;
    const qaDev = room.developers.get('codex:s3:main')!;
    const waitingDev = room.developers.get('codex:s4:main')!;
    expect(codingDev.tile).toEqual(plan.desks[codingDev.deskIndex]!.seat);
    expect(plan.planningSlots).toContainEqual(planningDev.tile);
    expect(plan.qaSlots).toContainEqual(qaDev.tile);
    expect(waitingDev.mode).toBe('waiting');
  });

  it('keeps arriving, ending, and waiting sessions accurate across both Save and Cancel', ({ onTestFinished }) => {
    vi.stubGlobal('document', { hidden: false });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const sim = new StudioSimulation();
    const audio = { playSfx: vi.fn() };
    let waiting = new Set<string>();
    const syncWithAlerts = (list: AgentSessionSnapshot[], now: number) => {
      sim.syncSessions(list, now);
      waiting = deliverSessionAlerts(list, waiting, { sim, audio, desktopNotification: false });
    };

    const s1 = makeSnapshot({ projectId: 'proj-a', sessionId: 'a1', state: 'coding', activity: 'edit' });
    const s2 = makeSnapshot({ projectId: 'proj-a', sessionId: 'a2', state: 'idle', activity: 'idle' });
    syncWithAlerts([s1, s2], 1000);

    // Open draft, make an edit, then while editing: s2 ends, s1 enters waiting, and s3 arrives in proj-b
    const draft = createEditor(sim.floorplan);
    const desk0 = draft.draft.furniture.find((item) => item.id === 'desk-0')!;
    const edited = drop(draft, { ...desk0, col: 14 });
    const s1Waiting = { ...s1, state: 'waiting' as const, activity: 'permission' as const };
    const s3 = makeSnapshot({ projectId: 'proj-b', sessionId: 'b1', state: 'planning', activity: 'plan' });
    syncWithAlerts([s1Waiting, s3], 2000);

    // Cancel path: floorplan stays original, waiting alert was triggered once, ended session stays gone
    expect(audio.playSfx).toHaveBeenCalledTimes(1);
    expect(audio.playSfx).toHaveBeenCalledWith('waiting');
    expect(sim.getRoom('proj-a')!.developers.has(s2.key)).toBe(false);
    expect(sim.getDeveloper(s1.key)!.mode).toBe('waiting');
    expect(sim.getRoom('proj-b')!.developers.has(s3.key)).toBe(true);

    // Save path: applying edited layout preserves waiting state and does not re-trigger duplicate alert
    sim.replaceFloorplan(createFloorplan(edited.draft), 2500);
    syncWithAlerts([s1Waiting, s3], 2600);
    expect(audio.playSfx).toHaveBeenCalledTimes(1);
    expect(sim.getDeveloper(s1.key)!.mode).toBe('waiting');
    expect(sim.getRoom('proj-a')!.developers.has(s2.key)).toBe(false);
    expect(sim.getRoom('proj-b')!.developers.has(s3.key)).toBe(true);
    expect(sim.floorplan.desks[0]!.seat).toEqual({ col: 15, row: 7 });
  });
});
