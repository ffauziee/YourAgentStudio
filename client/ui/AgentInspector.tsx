import type { AgentSessionSnapshot } from '../../shared/protocol.ts';
import type { SelectedEntityInfo } from '../renderer/studioRenderer.ts';

interface AgentInspectorProps {
  entity: SelectedEntityInfo;
  session: AgentSessionSnapshot | null;
  subAgents: AgentSessionSnapshot[];
  nowMs: number;
  following: boolean;
  onToggleFollow: () => void;
  onDismiss: (key: string) => void;
  onClose: () => void;
}

function formatDuration(startMs: number, nowMs: number): string {
  if (startMs <= 0) return 'Always here';
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${String(mins % 60).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function formatTimeStamp(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function AgentInspector({
  entity,
  session,
  subAgents,
  nowMs,
  following,
  onToggleFollow,
  onDismiss,
  onClose,
}: AgentInspectorProps) {
  const isCx = entity.provider === 'codex';
  const isPet = entity.entityType === 'pet';
  const history = session ? [...session.history].reverse() : [];

  return (
    <aside className="game-panel inspector-drawer" aria-label="Unit Inspector Sheet">
      <div className="inspector-header">
        <div className="inspector-title-group">
          <span className="inspector-title-dot" />
          <span className="inspector-title">
            {isPet ? 'PET SHEET' : 'UNIT SHEET'}
          </span>
        </div>
        <button
          type="button"
          className="game-btn inspector-close"
          onClick={onClose}
          title="Close (Esc)"
        >
          ✕
        </button>
      </div>

      {/* Portrait & Identity */}
      <div className="game-subpanel inspector-identity">
        <div
          className={`inspector-portrait ${
            isPet ? 'emblem-pet' : isCx ? 'emblem-cx' : 'emblem-ag'
          }`}
        >
          {entity.badge}
        </div>
        <div className="inspector-id-text">
          <div className="inspector-name-row">
            <span className="inspector-name">{entity.name}</span>
            <span
              className={`mini-badge ${
                isPet ? 'emblem-pet' : isCx ? 'emblem-cx' : 'emblem-ag'
              }`}
            >
              {entity.badge}
            </span>
          </div>
          <div className="inspector-sub">
            {entity.harness} &bull; {entity.model}
          </div>
          <div
            className={`inspector-state ${
              entity.stateLabel === 'waiting'
                ? 'state-warn'
                : entity.stateLabel === 'failure'
                  ? 'state-err'
                  : 'state-ok'
            }`}
          >
            {entity.divisionLabel} &bull; {entity.stateLabel.toUpperCase()}
          </div>
        </div>
      </div>

      {/* RPG Stat Grid */}
      <div className="inspector-stats">
        <div className="game-subpanel stat-box">
          <div className="stat-label">QUEST / PROJECT</div>
          <div className="stat-val" title={entity.projectId}>
            {entity.projectLabel}
          </div>
        </div>
        <div className="game-subpanel stat-box">
          <div className="stat-label">UPTIME / STATE</div>
          <div className="stat-val">
            {formatDuration(entity.startedAt, nowMs)}
          </div>
          {!isPet && (
            <div className="stat-sub">
              State: {formatDuration(entity.stateChangedAt, nowMs)}
            </div>
          )}
        </div>
      </div>

      {/* Current Active Tool / Action */}
      <div className="game-subpanel inspector-action-box">
        <div className="stat-label">ACTIVE ACTION</div>
        <div className="inspector-action-text">{entity.activityText}</div>
      </div>

      {/* Active Sub-Agents ("Summons") */}
      {subAgents.length > 0 && (
        <div className="game-subpanel inspector-subagents">
          <div className="stat-label">ACTIVE SUB-AGENTS ({subAgents.length})</div>
          <div className="subagent-list">
            {subAgents.map((sub) => (
              <div key={sub.key} className="subagent-item">
                <span className="subagent-id">{sub.agentId}</span>
                <span className="subagent-state">{sub.state}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scrollable 50-Item Activity Timeline */}
      <div className="inspector-log-wrap">
        <div className="stat-label">
          ACTIVITY LOG ({history.length}/50)
        </div>
        <div className="inspector-log-list">
          {history.length === 0 ? (
            <div className="game-subpanel log-empty">
              {isPet
                ? 'Studio mascot active in Pet Corner.'
                : 'No timeline entries yet.'}
            </div>
          ) : (
            history.map((entry) => (
              <div key={entry.id} className="game-subpanel log-row">
                <span className="log-time">[{formatTimeStamp(entry.occurredAt)}]</span>
                <span
                  className={`log-msg ${
                    entry.state === 'success'
                      ? 'state-ok'
                      : entry.state === 'failure'
                        ? 'state-err'
                        : entry.state === 'waiting'
                          ? 'state-warn'
                          : ''
                  }`}
                >
                  {entry.toolName ? `${entry.toolName} — ` : ''}
                  {entry.summary ?? `${entry.state} (${entry.activity})`}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Bottom Tactile Pixel Buttons */}
      <div className="inspector-footer">
        <button
          type="button"
          className={`game-btn flex-1 ${following ? 'game-btn-active' : ''}`}
          onClick={onToggleFollow}
        >
          {following ? '◎ FOLLOWING' : '◎ FOLLOW CAM'}
        </button>
        {!isPet && session && (
          <button
            type="button"
            className="game-btn game-btn-danger"
            onClick={() => onDismiss(session.key)}
            title="Dismiss stale or finished session"
          >
            DISMISS
          </button>
        )}
      </div>
    </aside>
  );
}
