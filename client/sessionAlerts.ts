import type { AgentSessionSnapshot } from '../shared/protocol.ts';
import type { SoundEngine } from './audio/soundEngine.ts';
import type { StudioSimulation } from './simulation/studioSim.ts';

/** Run on session updates, even when the studio has no animation frames. */
export function deliverSessionAlerts(
  sessions: readonly AgentSessionSnapshot[],
  previousWaiting: ReadonlySet<string>,
  { sim, audio, desktopNotification }: {
    sim: StudioSimulation;
    audio: Pick<SoundEngine, 'playSfx'> | null;
    desktopNotification: boolean;
  },
): Set<string> {
  const waiting = new Set<string>();
  for (const session of sessions) {
    if (session.state !== 'waiting') continue;
    waiting.add(session.key);
    if (
      !previousWaiting.has(session.key) && desktopNotification && document.hidden &&
      typeof Notification !== 'undefined' && Notification.permission === 'granted'
    ) {
      try {
        new Notification('Agent Studio — Waiting for Input', {
          body: `${session.provider.toUpperCase()} (${session.projectLabel}): ${
            session.summary ?? 'Needs your attention'
          }`,
        });
      } catch {
        // Some browsers expose Notification but do not support its constructor.
      }
    }
  }

  for (const sound of sim.drainSounds(!document.hidden)) {
    try {
      audio?.playSfx(sound);
    } catch {
      // Unavailable audio must not interrupt WebSocket updates or notification tracking.
    }
  }
  return waiting;
}
