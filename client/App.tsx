import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentSessionSnapshot,
  CodexUsageLimits,
  GeminiUsageLimits,
  HookProvider,
  HookProviderStatus,
  StudioSnapshot,
  WsMessage,
} from '../shared/protocol.ts';
import { SoundEngine, type SfxKind } from './audio/soundEngine.ts';
import type { LayoutSnapshot, LayoutState } from '../shared/layoutSchema.ts';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import { LayoutEditor } from './editor/LayoutEditor.tsx';
import {
  StudioRenderer,
  type SelectedAnchorPayload,
  type SelectedEntityInfo,
} from './renderer/studioRenderer.ts';
import { StudioSimulation } from './simulation/studioSim.ts';
import { deliverSessionAlerts } from './sessionAlerts.ts';
import { AgentInspector } from './ui/AgentInspector.tsx';
import { AgentStrip } from './ui/AgentStrip.tsx';
import { HookSetupModal } from './ui/HookSetupModal.tsx';
import { SettingsModal } from './ui/SettingsModal.tsx';
import { TopBar } from './ui/TopBar.tsx';
import { UsageHpHud } from './ui/UsageHpHud.tsx';
import { loadSettings, saveSettings, type StudioSettings } from './ui/types.ts';

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const hoverCardRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<StudioSimulation | null>(null);
  const rendererRef = useRef<StudioRenderer | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const sessionsRef = useRef<Map<string, AgentSessionSnapshot>>(new Map());
  const settingsRef = useRef<StudioSettings>(loadSettings());
  const notifiedWaitingRef = useRef<Set<string>>(new Set());

  const [settings, setSettings] = useState<StudioSettings>(() => settingsRef.current);
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'offline'>(
    'connecting',
  );
  const [sessions, setSessions] = useState<AgentSessionSnapshot[]>([]);
  const [hookStatuses, setHookStatuses] = useState<HookProviderStatus[]>([]);
  const [codexUsage, setCodexUsage] = useState<CodexUsageLimits | null>();
  const [geminiUsage, setGeminiUsage] = useState<GeminiUsageLimits | null>();
  const [hoveredEntity, setHoveredEntity] = useState<SelectedEntityInfo | null>(
    null,
  );
  const [selectedEntity, setSelectedEntity] =
    useState<SelectedEntityInfo | null>(null);
  const [followingId, setFollowingId] = useState<string | null>(null);
  const [hooksOpen, setHooksOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<LayoutState | null>(null);
  const layoutRef = useRef<LayoutState | null>(null);
  const [layoutNotice, setLayoutNotice] = useState('');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const applyLayout = useCallback((next: LayoutState, reconnect = false) => {
    const previous = layoutRef.current;
    // The PUT response and WS broadcast may arrive in either order. A fresh
    // connection is authoritative even after the server restored a backup.
    if (!reconnect && previous && next.revision <= previous.revision) return;
    if (!previous || JSON.stringify(previous.layout) !== JSON.stringify(next.layout)) {
      rendererRef.current?.replaceFloorplan(createFloorplan(next.layout));
    }
    layoutRef.current = next;
    setLayout(next);
    setLayoutNotice(next.warning ?? '');
  }, []);

  async function saveLayout(snapshot: LayoutSnapshot) {
    const response = await fetch('/api/layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const failure = await response.json() as { current?: LayoutState; error?: string };
      if (response.status === 409 && failure.current) applyLayout(failure.current);
      throw new Error(failure.error ?? 'Layout could not be saved.');
    }
    const saved = await response.json() as LayoutState;
    applyLayout(saved);
  }

  // Persist & apply settings cleanly to Renderer + SoundEngine
  const applySettings = useCallback((next: StudioSettings) => {
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
    rendererRef.current?.setAtmosphere(next.atmosphere);
    rendererRef.current?.setRain(next.rainVisual);
    rendererRef.current?.setShowCarpets(next.showCarpets);
    rendererRef.current?.setShowPets(next.showPets);
    soundRef.current?.setVolume(next.masterVolume / 100);
    soundRef.current?.setSfxEnabled(next.sfxEnabled);
    soundRef.current?.setLofiEnabled(next.lofiEnabled);
    soundRef.current?.setRainEnabled(next.rainAudioEnabled);
  }, []);

  const syncWorldSessions = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;

    const currentSessions = Array.from(sessionsRef.current.values());
    sim.syncSessions(currentSessions);
    setSessions(currentSessions);

    notifiedWaitingRef.current = deliverSessionAlerts(currentSessions, notifiedWaitingRef.current, {
      sim,
      audio: soundRef.current,
      desktopNotification: settingsRef.current.desktopNotification,
    });
  }, []);

  const positionHoverCard = useCallback((payload: SelectedAnchorPayload | null) => {
    const card = hoverCardRef.current;
    const host = hostRef.current;
    if (!card || !host) return;
    if (!payload) {
      card.style.display = 'none';
      setHoveredEntity(null);
      return;
    }

    card.style.display = 'block';
    const cardW = card.offsetWidth || 248;
    const cardH = card.offsetHeight || 168;
    const maxW = host.clientWidth;
    const maxH = host.clientHeight;

    let left = payload.screenX + 18;
    if (left + cardW > maxW - 14) {
      left = payload.screenX - cardW - 18;
    }
    left = Math.max(14, Math.min(maxW - cardW - 14, left));

    let top = payload.screenY - cardH * 0.65;
    top = Math.max(96, Math.min(maxH - cardH - 84, top));

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;

    setHoveredEntity((prev) => {
      if (
        prev &&
        prev.id === payload.entity.id &&
        prev.stateLabel === payload.entity.stateLabel &&
        prev.activityText === payload.entity.activityText
      ) {
        return prev;
      }
      return payload.entity;
    });
  }, []);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const sound = new SoundEngine();
    sound.setVolume(settingsRef.current.masterVolume / 100);
    sound.setSfxEnabled(settingsRef.current.sfxEnabled);
    sound.setLofiEnabled(settingsRef.current.lofiEnabled);
    sound.setRainEnabled(settingsRef.current.rainAudioEnabled);
    soundRef.current = sound;

    const unlockOnce = () => {
      sound.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      sound.destroy();
      soundRef.current = null;
    };
  }, []);

  // Mount the renderer and simulation.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const sim = new StudioSimulation();
    simRef.current = sim;

    const renderer = new StudioRenderer(host, sim, {
      onSelectEntity: (entity) => {
        setSelectedEntity(entity);
        if (!entity) {
          setFollowingId(null);
        }
      },
      onHoverAnchor: (payload) => {
        positionHoverCard(payload);
      },
      onSelectedAnchor: (payload) => {
        if (!payload) return;
        setSelectedEntity((prev) => {
          if (
            prev &&
            prev.id === payload.entity.id &&
            prev.stateLabel === payload.entity.stateLabel &&
            prev.activityText === payload.entity.activityText &&
            prev.divisionLabel === payload.entity.divisionLabel
          ) {
            return prev;
          }
          return payload.entity;
        });
      },
      onFxEvent: (fx) => {
        if (fx.type === 'state_sfx') {
          soundRef.current?.playSfx(fx.sfx);
        } else if (fx.type === 'pet_heart') {
          soundRef.current?.playSfx('pet');
        }
      },
    });
    rendererRef.current = renderer;

    renderer.setAtmosphere(settingsRef.current.atmosphere);
    renderer.setRain(settingsRef.current.rainVisual);
    renderer.setShowCarpets(settingsRef.current.showCarpets);
    renderer.setShowPets(settingsRef.current.showPets);
    void renderer.init();

    syncWorldSessions();

    const clockInterval = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(clockInterval);
      renderer.destroy();
      layoutRef.current = null;
      rendererRef.current = null;
      simRef.current = null;
    };
  }, [positionHoverCard, syncWorldSessions]);

  // Fetch Hook Statuses on startup
  useEffect(() => {
    let cancelled = false;
    const loadHooks = async () => {
      try {
        const res = await fetch('/api/hooks/status', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { statuses: HookProviderStatus[] };
        setHookStatuses(data.statuses);
      } catch {
        // Ignore offline server during dev startup
      }
    };
    void loadHooks();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      const fetchLimits = async <T,>(url: string): Promise<T | null> => {
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) return null;
          const data = (await response.json()) as { usage: T | null };
          return data?.usage ?? null;
        } catch {
          return null;
        }
      };

      const [nextCodex, nextGemini] = await Promise.all([
        fetchLimits<CodexUsageLimits>('/api/usage/codex'),
        fetchLimits<GeminiUsageLimits>('/api/usage/gemini'),
      ]);
      if (!controller.signal.aborted) {
        setCodexUsage(nextCodex);
        setGeminiUsage(nextGemini);
      }
    };

    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    return () => {
      window.clearInterval(interval);
      controller.abort();
    };
  }, []);

  // The first WebSocket message on every connection contains both snapshots.
  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let retryMs = 500;
    let reconnectTimer: number | null = null;

    const applySnapshot = (snapshot: StudioSnapshot) => {
      sessionsRef.current = new Map(snapshot.sessions.map((session) => [session.key, session]));
      syncWorldSessions();
    };

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      setWsState('connecting');

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.addEventListener('open', () => {
        if (cancelled) return;
        retryMs = 500;
      });

      ws.addEventListener('message', (evt) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(String(evt.data)) as WsMessage;
          if (msg.type === 'snapshot') {
            if (msg.layout) applyLayout(msg.layout, true);
            else {
              setLayout(null);
              setLayoutNotice('Restart the Agent Studio server to enable layout saving.');
            }
            applySnapshot(msg.snapshot);
            setWsState('connected');
          } else if (msg.type === 'layout') {
            applyLayout(msg.layout);
          } else if (msg.type === 'upsert') {
            sessionsRef.current.set(msg.session.key, msg.session);
            syncWorldSessions();
          } else if (msg.type === 'remove') {
            sessionsRef.current.delete(msg.key);
            syncWorldSessions();
          }
        } catch {
          // Ignore malformed WS payloads
        }
      });

      ws.addEventListener('close', () => {
        if (cancelled) return;
        setWsState('offline');
        scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        ws?.close();
      });
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      reconnectTimer = window.setTimeout(() => {
        retryMs = Math.min(retryMs * 2, 5000);
        connect();
      }, retryMs);
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [applyLayout, syncWorldSessions]);

  // Derived counts & waiting alerts
  const { codexCount, antigravityCount, waitingCount } = useMemo(() => {
    let cx = 0;
    let ag = 0;
    let wait = 0;
    for (const s of sessions) {
      if (s.state === 'waiting') wait += 1;
      if (s.parentAgentId) continue;
      if (s.provider === 'codex') cx += 1;
      else if (s.provider === 'antigravity') ag += 1;
    }
    return { codexCount: cx, antigravityCount: ag, waitingCount: wait };
  }, [sessions]);

  // Dynamic Browser Tab Title Alert (`[! Waiting] Agent Studio`)
  useEffect(() => {
    if (settings.tabTitleAlert && waitingCount > 0) {
      document.title = `[! Waiting (${waitingCount})] Agent Studio`;
    } else {
      document.title = 'Agent Studio';
    }
  }, [settings.tabTitleAlert, waitingCount]);

  // Keyboard shortcuts: 1-9 jump to party unit, Esc closes modals/drawer
  const mainSessions = useMemo(
    () => sessions.filter((s) => !s.parentAgentId),
    [sessions],
  );

  const selectSessionByUnit = useCallback((session: AgentSessionSnapshot) => {
    rendererRef.current?.focusDeveloper(session.key);
    setFollowingId(session.key);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editing) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (hooksOpen) {
          setHooksOpen(false);
          return;
        }
        rendererRef.current?.setSelectedId(null);
        setSelectedEntity(null);
        setFollowingId(null);
        return;
      }
      if (settingsOpen || hooksOpen) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < 9 && mainSessions[idx]) {
        selectSessionByUnit(mainSessions[idx]!);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, hooksOpen, mainSessions, selectSessionByUnit, settingsOpen]);

  const handleDismissSession = (key: string) => {
    sessionsRef.current.delete(key);
    rendererRef.current?.setSelectedId(null);
    setSelectedEntity(null);
    setFollowingId(null);
    syncWorldSessions();
    void fetch(`/api/sessions/${encodeURIComponent(key)}/dismiss`, {
      method: 'POST',
    }).catch(() => {});
  };

  const handleProviderPlateClick = (provider: HookProvider) => {
    const match = mainSessions.find((s) => s.provider === provider);
    if (match) {
      selectSessionByUnit(match);
    } else {
      setHooksOpen(true);
    }
  };

  const selectedSession = useMemo(() => {
    if (!selectedEntity) return null;
    return sessions.find((s) => s.key === selectedEntity.id) ?? null;
  }, [selectedEntity, sessions]);

  const selectedSubAgents = useMemo(() => {
    if (!selectedSession) return [];
    return sessions.filter(
      (s) =>
        s.provider === selectedSession.provider &&
        s.sessionId === selectedSession.sessionId &&
        s.parentAgentId === selectedSession.agentId,
    );
  }, [selectedSession, sessions]);

  const cxHookLive = hookStatuses.some(
    (h) => h.provider === 'codex' && h.state === 'live',
  );
  const agHookLive = hookStatuses.some(
    (h) => h.provider === 'antigravity' && h.state === 'live',
  );

  return (
    <div className="studio-root">
      {/* PixiJS v8 True 2.5D Isometric Pixel Art Canvas */}
      <div ref={hostRef} className="studio-canvas-host" />
      {layoutNotice && !editing && (
        <div className="layout-notice game-panel" role="alert">
          {layoutNotice}
          <button className="game-btn" onClick={() => setLayoutNotice('')}>DISMISS</button>
        </div>
      )}

      {editing && simRef.current && (
        <LayoutEditor
          plan={simRef.current.floorplan}
          layout={layout}
          onSave={saveLayout}
          theme={simRef.current.getRooms()[0]?.theme}
          carpets={settings.showCarpets}
          agents={mainSessions.length}
          waiting={waitingCount}
          connection={wsState}
          onClose={() => {
            rendererRef.current?.setEditing(false);
            setEditing(false);
          }}
        />
      )}

      {/* Top-Left Game HUD: Codex & Gemini/Antigravity Usage Health Bars */}
      <UsageHpHud
        codexCount={codexCount}
        antigravityCount={antigravityCount}
        codexUsage={codexUsage}
        geminiUsage={geminiUsage}
        nowMs={nowTick}
        direction={settings.hpDirection}
        lowHpThreshold={settings.lowHpThreshold}
        codexLive={cxHookLive}
        antigravityLive={agHookLive}
        onClickProvider={handleProviderPlateClick}
      />

      {/* Top-Right Game HUD: System Menu Bar + Settings Button */}
      <TopBar
        wsState={wsState}
        hookStatuses={hookStatuses}
        sfxEnabled={settings.sfxEnabled}
        lofiEnabled={settings.lofiEnabled}
        atmosphere={settings.atmosphere}
        rainVisual={settings.rainVisual}
        totalAgents={mainSessions.length}
        waitingCount={waitingCount}
        onToggleSfx={() => {
          soundRef.current?.unlock();
          applySettings({ ...settings, sfxEnabled: !settings.sfxEnabled });
        }}
        onToggleLofi={() => {
          soundRef.current?.unlock();
          applySettings({ ...settings, lofiEnabled: !settings.lofiEnabled });
        }}
        onOpenHooks={() => setHooksOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onEdit={() => {
          rendererRef.current?.setEditing(true);
          setEditing(true);
        }}
      />

      {/* Hover RPG Unit Tooltip Card */}
      <div ref={hoverCardRef} className="game-panel hover-tooltip">
        {hoveredEntity && (
          <>
            <div className="hover-head">
              <div
                className={`hover-portrait ${
                  hoveredEntity.entityType === 'pet'
                    ? 'emblem-pet'
                    : hoveredEntity.provider === 'codex'
                      ? 'emblem-cx'
                      : 'emblem-ag'
                }`}
              >
                {hoveredEntity.badge}
              </div>
              <div className="hover-head-text">
                <div className="hover-name-row">
                  <span className="hover-name">{hoveredEntity.name}</span>
                  <span
                    className={`mini-badge ${
                      hoveredEntity.entityType === 'pet'
                        ? 'emblem-pet'
                        : hoveredEntity.provider === 'codex'
                          ? 'emblem-cx'
                          : 'emblem-ag'
                    }`}
                  >
                    {hoveredEntity.badge}
                  </span>
                </div>
                <div className="hover-harness">{hoveredEntity.harness}</div>
              </div>
            </div>
            <div className="hover-rows">
              <div className="hover-row">
                <span className="hover-label">MODEL</span>
                <span>{hoveredEntity.model}</span>
              </div>
              <div className="hover-row">
                <span className="hover-label">STATUS</span>
                <span className="state-ok">
                  {hoveredEntity.divisionLabel} &bull; {hoveredEntity.stateLabel}
                </span>
              </div>
              <div className="game-subpanel hover-act">
                {hoveredEntity.activityText}
              </div>
            </div>
            <div className="hover-hint">
              <span>▶ CLICK TO OPEN SHEET</span>
              <span>[LMB]</span>
            </div>
          </>
        )}
      </div>

      {/* Right-Side Game Character Sheet (Click Inspector Drawer) */}
      {selectedEntity && (
        <AgentInspector
          entity={selectedEntity}
          session={selectedSession}
          subAgents={selectedSubAgents}
          nowMs={nowTick}
          following={followingId === selectedEntity.id}
          onToggleFollow={() => {
            const next =
              followingId === selectedEntity.id ? null : selectedEntity.id;
            setFollowingId(next);
            rendererRef.current?.setFollowKey(next);
          }}
          onDismiss={handleDismissSession}
          onClose={() => {
            rendererRef.current?.setSelectedId(null);
            setSelectedEntity(null);
            setFollowingId(null);
          }}
        />
      )}

      {/* Bottom-Center RPG Party Hotbar (Agent Strip [1]-[9]) */}
      <AgentStrip
        sessions={sessions}
        selectedId={selectedEntity?.id ?? null}
        onSelectSession={selectSessionByUnit}
      />

      {/* Game-Style Hook Setup Modal */}
      <HookSetupModal
        open={hooksOpen}
        onClose={() => setHooksOpen(false)}
        onStatusesUpdated={setHookStatuses}
      />

      {/* Game-Style System Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={applySettings}
        onTestSfx={(kind: SfxKind) => {
          soundRef.current?.unlock();
          soundRef.current?.playSfx(kind, true);
        }}
        onResetCamera={() => {
          setFollowingId(null);
          rendererRef.current?.resetCamera();
        }}
        onOpenHooks={() => {
          setSettingsOpen(false);
          setHooksOpen(true);
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
