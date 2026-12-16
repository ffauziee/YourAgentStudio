// Vite development entry only. No server, session data or persisted settings.
import { makeSessionKey, type AgentSessionSnapshot } from '../shared/protocol.ts';
import { StudioRenderer } from './renderer/studioRenderer.ts';
import { StudioSimulation } from './simulation/studioSim.ts';

const host = document.querySelector<HTMLElement>('#studio')!;
const output = document.querySelector('output')!;
const sim = new StudioSimulation({ rngSeed: 42 });
const sessions = Array.from({ length: 9 }, (_, i): AgentSessionSnapshot => {
  const sessionId = 'sample-' + i;
  const now = Date.now();
  return {
    key: makeSessionKey('demo', sessionId, 'main'), provider: 'demo', sessionId, agentId: 'main',
    projectId: sessionId, projectLabel: 'Studio ' + (i + 1), state: 'coding', activity: 'edit',
    division: 'dev', startedAt: now, stateChangedAt: now, lastSeenAt: now, lastOccurredAt: now, history: [],
  };
});

function zoom() {
  const canvas = host.querySelector('canvas')!;
  const rect = canvas.getBoundingClientRect();
  for (let i = 0; i < 18; i++) {
    canvas.dispatchEvent(new WheelEvent('wheel', {
      clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, deltaY: -1,
    }));
  }
}

const scenarios = [
  { label: 'Standby', setup: () => sim.syncSessions([]) },
  { label: '1 coding', setup: () => sim.syncSessions(sessions.slice(0, 1)) },
  { label: '9 overview', setup: () => sim.syncSessions(sessions) },
  { label: '9 zoom', setup: zoom },
  { label: '9 refit', setup: () => renderer.resetCamera() },
  { label: '9 covered', setup: () => renderer.setEditing(true) },
  { label: '9 follow', setup: () => {
    renderer.setEditing(false);
    zoom();
    renderer.focusDeveloper(sessions[0].key);
  } },
];
let index = 0;
let start = 0;
let draws = 0;
let followed = false;
let updates = 0;
let renders = 0;
const samples: number[] = [];
let results = 'Scene         Ticks   Draws/s   Update ms   Submit ms   p95 ms   Work ms/s\n';
function restartSample() {
  start = performance.now();
  draws = updates = renders = samples.length = 0;
  output.value = results + 'Measuring ' + scenarios[index].label + '… Keep this tab visible.';
}

function profile(update: number, render: number, drawn: boolean) {
  if (index >= scenarios.length) return;
  const elapsed = performance.now() - start - 2500;
  if (elapsed < 0) return;
  updates += update;
  renders += render;
  if (drawn) draws++;
  samples.push(update + render);
  if (elapsed < 4000) return;
  samples.sort((a, b) => a - b);
  const n = samples.length;
  const values = [draws * 1000 / elapsed, updates / n, renders / n,
    samples[Math.ceil(n * 0.95) - 1], (updates + renders) * 1000 / elapsed];
  results += scenarios[index].label.padEnd(14) + String(n).padEnd(8)
    + values.map(value => value.toFixed(2).padEnd(11)).join('') + '\n';
  index++;
  if (index === scenarios.length) {
    output.value = results + 'Complete. Camera follow ' + (followed ? 'passed.' : 'failed.') + ' Reload to repeat.';
    renderer.resetCamera();
    renderer.setSelectedId(null);
    sim.syncSessions([]);
    return;
  }
  scenarios[index].setup();
  restartSample();
}

const renderer: StudioRenderer = new StudioRenderer(host, sim, {
  onFrameProfile: profile,
  onSelectedAnchor: anchor => {
    if (anchor?.entity.id === sessions[0].key && Math.abs(anchor.screenX - host.clientWidth * 0.5) < 2
      && Math.abs(anchor.screenY - host.clientHeight * 0.52) < 2) followed = true;
  },
});
renderer.setAtmosphere('morning');
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && index < scenarios.length) restartSample();
});
await renderer.init();
scenarios[index].setup();
restartSample();
