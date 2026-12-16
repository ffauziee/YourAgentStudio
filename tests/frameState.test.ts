import { expect, it } from 'vitest';
import { FrameState, intersectsRoom, roomHasTarget, roomIsBusy } from '../client/renderer/frameState.ts';
import { DIORAMA_CANVAS_W } from '../client/renderer/roomLayout.ts';
import { StudioSimulation } from '../client/simulation/studioSim.ts';

it('keeps partially visible rooms and their glow, including at fractional zoom', () => {
  expect(intersectsRoom(799, 100, 0.5, 800, 600)).toBe(true);
  expect(intersectsRoom(820, 100, 0.5, 800, 600)).toBe(true);
  expect(intersectsRoom(900, 100, 0.5, 800, 600)).toBe(false);
  expect(intersectsRoom(-DIORAMA_CANVAS_W / 2, 0, 0.5, 800, 600)).toBe(true);
  expect(intersectsRoom(-DIORAMA_CANVAS_W, 0, 0.5, 800, 600)).toBe(false);
  expect(intersectsRoom(100, 800, 1, 800, 600)).toBe(false);
  expect(intersectsRoom(100, -1000, 1, 800, 600)).toBe(false);
});

it('compares fields without separator collisions and notices removed entities', () => {
  const frame = new FrameState();
  frame.record('a:b', 'c', 1);
  expect(frame.finish()).toBe(true);
  frame.record('a:b', 'c', 1);
  expect(frame.finish()).toBe(false);
  frame.record('a', 'b:c', 1);
  expect(frame.finish()).toBe(true);
  frame.record('a', 'b:c');
  expect(frame.finish()).toBe(true);
  frame.record('a', 'b:c');
  expect(frame.finish()).toBe(false);
});

it('finds offscreen targets and distinguishes idle rooms from active ones', () => {
  const sim = new StudioSimulation();
  sim.syncSessions([{
    key: 'main', provider: 'demo', sessionId: 'test', agentId: 'main',
    projectId: 'sample', projectLabel: 'Sample', state: 'coding', activity: 'edit',
    division: 'dev', startedAt: 1, stateChangedAt: 1, lastSeenAt: 1, lastOccurredAt: 1, history: [],
  }]);
  const room = sim.getRooms()[0]!;
  expect(roomIsBusy(room)).toBe(true);
  expect(roomHasTarget(room, 'main')).toBe(true);
  expect(roomHasTarget(room, 'elsewhere')).toBe(false);
  expect(roomHasTarget(room, `pet:${room.projectId}:${room.pets[0]!.id}`)).toBe(true);
  room.developers.clear();
  expect(roomIsBusy(room)).toBe(false);
  room.pets[0]!.mode = 'happy';
  expect(roomIsBusy(room)).toBe(true);
});
