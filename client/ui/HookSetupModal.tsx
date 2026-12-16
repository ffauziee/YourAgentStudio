import { useCallback, useEffect, useState } from 'react';
import type { HookProvider, HookProviderStatus } from '../../shared/protocol.ts';

interface HookSetupModalProps {
  open: boolean;
  onClose: () => void;
  onStatusesUpdated: (statuses: HookProviderStatus[]) => void;
}

function statusBadgeLabel(state: HookProviderStatus['state']): string {
  switch (state) {
    case 'live':
      return '● LIVE';
    case 'installed':
      return '● INSTALLED';
    case 'error':
      return '✕ ERROR';
    default:
      return '○ NOT INSTALLED';
  }
}

export function HookSetupModal({
  open,
  onClose,
  onStatusesUpdated,
}: HookSetupModalProps) {
  const [statuses, setStatuses] = useState<HookProviderStatus[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/hooks/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { statuses: HookProviderStatus[] };
      setStatuses(data.statuses);
      onStatusesUpdated(data.statuses);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hook status');
    }
  }, [onStatusesUpdated]);

  useEffect(() => {
    if (open) {
      setMessage(null);
      void fetchStatus();
    }
  }, [open, fetchStatus]);

  if (!open) return null;

  const runAction = async (
    label: string,
    url: string,
    body: Record<string, unknown>,
  ) => {
    setBusy(label);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        statuses?: HookProviderStatus[];
      };
      if (!res.ok || data.ok === false) {
        setError(data.error ?? `Action failed (${res.status})`);
      } else {
        setMessage(`${label} succeeded!`);
      }
      if (data.statuses) {
        setStatuses(data.statuses);
        onStatusesUpdated(data.statuses);
      } else {
        await fetchStatus();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="game-panel modal-window">
        <div className="modal-titlebar">
          <div className="modal-title-group">
            <span className="modal-dot modal-dot-amber" />
            <span className="modal-title">🔌 HOOK SETUP (WINDOWS NATIVE)</span>
          </div>
          <button type="button" className="game-btn modal-close" onClick={onClose}>
            ✕ ESC
          </button>
        </div>

        <div className="modal-body">
          <div className="game-subpanel hook-notice">
            <strong className="state-warn">CODEX TRUST REMINDER:</strong> After clicking{' '}
            <em>Install Hook</em>, open <strong>Codex Desktop &rarr; Settings &rarr; Hooks &rarr; Trust</strong>{' '}
            to allow the hook to send events to <code>127.0.0.1:43110</code>. Installed hooks are automatically paused when Agent Studio closes and restored on startup; manual changes back up existing configs (<code>.bak-*</code>).
          </div>

          {error && <div className="game-subpanel msg-error">✕ {error}</div>}
          {message && <div className="game-subpanel msg-ok">✓ {message}</div>}

          <div className="hook-provider-list">
            {statuses.map((st) => {
              const isCx = st.provider === 'codex';
              return (
                <div
                  key={st.provider}
                  className={`game-subpanel hook-card ${
                    isCx ? 'border-l-cx' : 'border-l-ag'
                  }`}
                >
                  <div className="hook-card-head">
                    <div className="hook-card-title">
                      <span className={`mini-badge ${isCx ? 'emblem-cx' : 'emblem-ag'}`}>
                        {isCx ? 'CX' : 'AG'}
                      </span>
                      <span className="hook-name">
                        {isCx ? 'CODEX DESKTOP' : 'ANTIGRAVITY DESKTOP'}
                      </span>
                    </div>
                    <span className={`hook-state-pill hook-state-${st.state}`}>
                      {statusBadgeLabel(st.state)}
                    </span>
                  </div>

                  <div className="hook-paths">
                    <div>
                      <span className="path-key">CONFIG:</span>{' '}
                      <code>{st.configPath}</code>
                    </div>
                    <div>
                      <span className="path-key">EMITTER:</span>{' '}
                      <code>{st.emitterPath}</code>
                    </div>
                    {st.error && <div className="state-err">ERROR: {st.error}</div>}
                  </div>

                  <div className="hook-card-actions">
                    <button
                      type="button"
                      disabled={busy !== null}
                      className="game-btn game-btn-active"
                      onClick={() =>
                        void runAction(`Install ${st.provider}`, '/api/hooks/install', {
                          providers: [st.provider as HookProvider],
                        })
                      }
                    >
                      {st.installed ? 'REINSTALL' : 'INSTALL HOOK'}
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      className="game-btn"
                      onClick={() =>
                        void runAction(`Test ${st.provider}`, '/api/hooks/test', {
                          provider: st.provider,
                        })
                      }
                    >
                      ▶ SEND TEST EVENT
                    </button>
                    {st.installed && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        className="game-btn game-btn-danger"
                        onClick={() =>
                          void runAction(`Uninstall ${st.provider}`, '/api/hooks/uninstall', {
                            providers: [st.provider as HookProvider],
                          })
                        }
                      >
                        UNINSTALL
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            disabled={busy !== null}
            className="game-btn game-btn-active"
            onClick={() =>
              void runAction('Install All Hooks', '/api/hooks/install', {
                providers: ['codex', 'antigravity'],
              })
            }
          >
            ⚡ INSTALL BOTH (CX + AG)
          </button>
          <button type="button" className="game-btn" onClick={onClose}>
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
