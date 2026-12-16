import type { AgentSessionSnapshot } from '../../shared/protocol.ts';
import { generateCharacterAppearance } from '../simulation/seed.ts';

interface AgentStripProps {
  sessions: AgentSessionSnapshot[];
  selectedId: string | null;
  onSelectSession: (session: AgentSessionSnapshot) => void;
}

function shortStateLabel(state: AgentSessionSnapshot['state']): string {
  switch (state) {
    case 'waiting':
      return 'WAITING';
    case 'planning':
      return 'PLAN';
    case 'coding':
      return 'CODING';
    case 'running':
      return 'TESTING';
    case 'thinking':
      return 'THINK';
    case 'researching':
      return 'READ';
    case 'success':
      return 'PASS ✓';
    case 'failure':
      return 'FAIL ✕';
    default:
      return 'IDLE';
  }
}

export function AgentStrip({
  sessions,
  selectedId,
  onSelectSession,
}: AgentStripProps) {
  const mainAgents = sessions.filter((s) => !s.parentAgentId).slice(0, 9);
  if (mainAgents.length === 0) {
    return (
      <div className="hud-bottom-strip">
        <div className="game-panel hud-empty-strip">
          AWAITING CODEX / ANTIGRAVITY SESSIONS
        </div>
      </div>
    );
  }

  return (
    <div className="hud-bottom-strip">
      <div className="party-hotbar-viewport">
        <div className="game-panel party-hotbar">
          {mainAgents.map((session, idx) => {
            const app = generateCharacterAppearance(
              session.sessionId,
              session.provider,
            );
            const isCx = session.provider === 'codex';
            const isWaiting = session.state === 'waiting';
            const isSel = selectedId === session.key;
            const stateText = shortStateLabel(session.state);

            return (
              <button
                key={session.key}
                type="button"
                className={`pixel-slot ${isSel ? 'pixel-slot-selected' : ''} ${
                  isWaiting ? 'pixel-slot-waiting' : ''
                }`}
                onClick={() => onSelectSession(session)}
                title={`${app.displayName} (${session.projectLabel}) — [${idx + 1}]`}
              >
                {isWaiting && <span className="quest-bob quest-bang">!</span>}
                <span className="slot-key">[{idx + 1}]</span>
                <span className={`slot-emblem ${isCx ? 'emblem-cx' : 'emblem-ag'}`}>
                  {app.badgeLabel}
                </span>
                <span className="slot-meta">
                  <span className="slot-name">{app.displayName}</span>
                  <span
                    className={`slot-state ${
                      isWaiting
                        ? 'state-warn'
                        : session.state === 'success'
                          ? 'state-ok'
                          : session.state === 'failure'
                            ? 'state-err'
                            : ''
                    }`}
                  >
                    {stateText}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
