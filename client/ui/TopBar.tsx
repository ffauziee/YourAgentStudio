import type { HookProviderStatus } from '../../shared/protocol.ts';
import type { AtmosphereMode } from '../renderer/studioRenderer.ts';

interface TopBarProps {
  wsState: 'connecting' | 'connected' | 'offline';
  hookStatuses: HookProviderStatus[];
  sfxEnabled: boolean;
  lofiEnabled: boolean;
  atmosphere: AtmosphereMode;
  rainVisual: boolean;
  totalAgents: number;
  waitingCount: number;
  onToggleSfx: () => void;
  onToggleLofi: () => void;
  onOpenHooks: () => void;
  onOpenSettings: () => void;
  onEdit: () => void;
}

function gemClass(status?: HookProviderStatus): string {
  if (!status) return 'gem-off';
  if (status.state === 'live') return 'gem-live';
  if (status.state === 'installed') return 'gem-installed';
  if (status.state === 'error') return 'gem-error';
  return 'gem-off';
}

function formatAtmosphereLabel(mode: AtmosphereMode, rain: boolean): string {
  const prefix = rain ? '🌧 ' : '';
  if (mode === 'morning') return `${prefix}${rain ? 'DAY' : '☀ DAY'}`;
  if (mode === 'sunset') return `${prefix}${rain ? 'DUSK' : '🌇 DUSK'}`;
  if (mode === 'night') return `${prefix}${rain ? 'NIGHT' : '🌙 NIGHT'}`;
  return `${prefix}${rain ? 'AUTO' : '🕒 AUTO'}`;
}

export function TopBar({
  wsState,
  hookStatuses,
  sfxEnabled,
  lofiEnabled,
  atmosphere,
  rainVisual,
  totalAgents,
  waitingCount,
  onToggleSfx,
  onToggleLofi,
  onOpenHooks,
  onOpenSettings,
  onEdit,
}: TopBarProps) {
  const cxHook = hookStatuses.find((h) => h.provider === 'codex');
  const agHook = hookStatuses.find((h) => h.provider === 'antigravity');
  const hookSummary = `Codex: ${cxHook?.state ?? 'unknown'} · Antigravity: ${agHook?.state ?? 'unknown'}`;

  return (
    <header className="hud-top-right">
      <div className="game-panel hud-menu-bar">
        <span className="hud-brand">
          <span className={`ws-gem ws-gem-${wsState}`} />
          <span>STUDIO</span>
        </span>
        <button
          type="button"
          className="game-btn hud-icon-btn hud-btn-edit"
          onClick={onEdit}
          aria-label="Edit shared layout"
          title="Edit shared layout"
        >
          <span className="hud-icon hud-icon-layout" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="game-btn hud-icon-btn hud-btn-hooks"
          onClick={onOpenHooks}
          aria-label="Setup Codex & Antigravity Hooks"
          aria-describedby="hud-hook-status"
          title={`Hooks · ${hookSummary}`}
        >
          <span className="hud-icon hud-icon-hooks" aria-hidden="true" />
          <span className="hook-gems" aria-hidden="true">
            <span className={`hook-gem ${gemClass(cxHook)}`} title={`Codex: ${cxHook?.state ?? 'unknown'}`} />
            <span className={`hook-gem ${gemClass(agHook)}`} title={`Antigravity: ${agHook?.state ?? 'unknown'}`} />
          </span>
        </button>
        <span id="hud-hook-status" hidden>{hookSummary}</span>
        <button
          type="button"
          className={`game-btn hud-icon-btn ${sfxEnabled ? 'game-btn-active' : 'game-btn-muted'}`}
          onClick={onToggleSfx}
          aria-label="Sound effects"
          aria-pressed={sfxEnabled}
          title={sfxEnabled ? 'Sound effects on' : 'Sound effects off'}
        >
          <span className="hud-icon hud-icon-sfx" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`game-btn hud-icon-btn ${lofiEnabled ? 'game-btn-active' : 'game-btn-muted'}`}
          onClick={onToggleLofi}
          aria-label="Lo-fi music"
          aria-pressed={lofiEnabled}
          title={lofiEnabled ? 'Lo-fi music on' : 'Lo-fi music off'}
        >
          <span className="hud-icon hud-icon-lofi" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="game-btn hud-icon-btn hud-btn-set"
          onClick={onOpenSettings}
          aria-label="System Settings"
          title="System Settings"
        >
          <span className="hud-icon hud-icon-settings" aria-hidden="true" />
        </button>
      </div>

      <div className="game-subpanel hud-status-pill">
        <span>{formatAtmosphereLabel(atmosphere, rainVisual)}</span>
        <span className="hud-sep">|</span>
        <span>
          AGENTS: <strong className="hud-bright">{totalAgents}</strong>
        </span>
        {waitingCount > 0 && (
          <>
            <span className="hud-sep">|</span>
            <span className="hud-waiting-text">{waitingCount} WAITING!</span>
          </>
        )}
      </div>
    </header>
  );
}
