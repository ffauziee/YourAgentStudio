import { useState } from 'react';
import type { SfxKind } from '../audio/soundEngine.ts';
import type { AtmosphereMode } from '../renderer/studioRenderer.ts';
import {
  DEFAULT_SETTINGS,
  type HpDirection,
  type StudioSettings,
} from './types.ts';

interface SettingsModalProps {
  open: boolean;
  settings: StudioSettings;
  onChange: (next: StudioSettings) => void;
  onTestSfx: (kind: SfxKind) => void;
  onResetCamera: () => void;
  onOpenHooks: () => void;
  onClose: () => void;
}

type SettingsTab = 'usage' | 'audio' | 'studio';

export function SettingsModal({
  open,
  settings,
  onChange,
  onTestSfx,
  onResetCamera,
  onOpenHooks,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('usage');

  if (!open) return null;

  const patch = (partial: Partial<StudioSettings>) => {
    onChange({ ...settings, ...partial });
  };

  const handleDesktopNotifToggle = async (checked: boolean) => {
    if (checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        patch({ desktopNotification: perm === 'granted' });
        return;
      } catch {
        patch({ desktopNotification: false });
        return;
      }
    }
    patch({ desktopNotification: checked });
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
            <span className="modal-dot modal-dot-sky" />
            <span className="modal-title">⚙ SYSTEM SETTINGS</span>
          </div>
          <button type="button" className="game-btn modal-close" onClick={onClose}>
            ✕ ESC
          </button>
        </div>

        {/* RPG Option Tabs */}
        <div className="modal-tabs">
          <button
            type="button"
            className={`game-btn ${tab === 'usage' ? 'game-btn-active' : 'game-btn-muted'}`}
            onClick={() => setTab('usage')}
          >
            ♥ HP / USAGE
          </button>
          <button
            type="button"
            className={`game-btn ${tab === 'audio' ? 'game-btn-active' : 'game-btn-muted'}`}
            onClick={() => setTab('audio')}
          >
            🔊 AUDIO &amp; ALERTS
          </button>
          <button
            type="button"
            className={`game-btn ${tab === 'studio' ? 'game-btn-active' : 'game-btn-muted'}`}
            onClick={() => setTab('studio')}
          >
            🏢 STUDIO &amp; VIEW
          </button>
        </div>

        <div className="modal-body">
          {tab === 'usage' && (
            <div className="settings-stack">
              <div className="game-subpanel settings-box">
                <div className="settings-row">
                  <span className="settings-label">BAR DIRECTION</span>
                  <select
                    className="pixel-input"
                    value={settings.hpDirection}
                    onChange={(e) => patch({ hpDirection: e.target.value as HpDirection })}
                  >
                    <option value="remaining">HP Remaining (100% &rarr; 0%)</option>
                    <option value="used">Usage Used (0% &rarr; 100%)</option>
                  </select>
                </div>
                <div className="settings-row">
                  <span className="settings-label">LOW-HP CRITICAL AT</span>
                  <div className="settings-slider-group">
                    <input
                      type="range"
                      min={10}
                      max={40}
                      value={settings.lowHpThreshold}
                      onChange={(e) => patch({ lowHpThreshold: Number(e.target.value) })}
                    />
                    <span className="state-err slider-readout">
                      {settings.lowHpThreshold}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="settings-two-col">
                <div className="game-subpanel settings-box border-l-cx">
                  <span className="text-cx font-bold">CODEX (CX)</span>
                  <span>Usage and reset times come from the signed-in Codex account.</span>
                </div>

                <div className="game-subpanel settings-box border-l-ag">
                  <span className="text-ag font-bold">GEMINI / ANTIGRAVITY (AG)</span>
                  <span>
                    5-hour / daily and weekly usage limits come from the signed-in Antigravity account (<code>agy usage</code>).
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="settings-stack">
              <div className="game-subpanel settings-box">
                <div className="settings-row">
                  <span className="settings-label">MASTER VOLUME</span>
                  <div className="settings-slider-group">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.masterVolume}
                      onChange={(e) => patch({ masterVolume: Number(e.target.value) })}
                    />
                    <span className="slider-readout">{settings.masterVolume}%</span>
                  </div>
                </div>

                <label className="settings-check">
                  <span>CHIPTUNE / LO-FI SFX (Waiting, Pass, Fail, Pet)</span>
                  <input
                    type="checkbox"
                    checked={settings.sfxEnabled}
                    onChange={(e) => patch({ sfxEnabled: e.target.checked })}
                  />
                </label>

                <label className="settings-check">
                  <span>COZY LO-FI CHORD LOOP</span>
                  <input
                    type="checkbox"
                    checked={settings.lofiEnabled}
                    onChange={(e) => patch({ lofiEnabled: e.target.checked })}
                  />
                </label>

                <label className="settings-check">
                  <span>RAIN AMBIENT NOISE</span>
                  <input
                    type="checkbox"
                    checked={settings.rainAudioEnabled}
                    onChange={(e) => patch({ rainAudioEnabled: e.target.checked })}
                  />
                </label>

                <div className="settings-test-row">
                  <span className="settings-label">TEST SFX:</span>
                  <button
                    type="button"
                    className="game-btn state-warn"
                    onClick={() => onTestSfx('waiting')}
                  >
                    ▶ WAITING
                  </button>
                  <button
                    type="button"
                    className="game-btn state-ok"
                    onClick={() => onTestSfx('success')}
                  >
                    ▶ PASS
                  </button>
                  <button
                    type="button"
                    className="game-btn state-err"
                    onClick={() => onTestSfx('failure')}
                  >
                    ▶ FAIL
                  </button>
                  <button
                    type="button"
                    className="game-btn"
                    onClick={() => onTestSfx('pet')}
                  >
                    ▶ PET
                  </button>
                </div>
              </div>

              <div className="game-subpanel settings-box">
                <div className="settings-label">NOTIFICATIONS</div>
                <label className="settings-check">
                  <span>TAB TITLE ALERT ([! Waiting] Agent Studio)</span>
                  <input
                    type="checkbox"
                    checked={settings.tabTitleAlert}
                    onChange={(e) => patch({ tabTitleAlert: e.target.checked })}
                  />
                </label>
                <label className="settings-check">
                  <span>WINDOWS DESKTOP NOTIFICATION (when tab hidden)</span>
                  <input
                    type="checkbox"
                    checked={settings.desktopNotification}
                    onChange={(e) => void handleDesktopNotifToggle(e.target.checked)}
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'studio' && (
            <div className="settings-stack">
              <div className="game-subpanel settings-box">
                <div className="settings-row">
                  <span className="settings-label">TIME OF DAY / LIGHTING</span>
                  <select
                    className="pixel-input"
                    value={settings.atmosphere}
                    onChange={(e) =>
                      patch({ atmosphere: e.target.value as AtmosphereMode })
                    }
                  >
                    <option value="auto">Auto (System Clock)</option>
                    <option value="morning">Daylight (Crisp Shafts)</option>
                    <option value="sunset">Dusk (Warm Sconces)</option>
                    <option value="night">Night (Cozy Glow)</option>
                  </select>
                </div>

                <label className="settings-check">
                  <span>WEATHER: COZY RAIN OVERLAY</span>
                  <input
                    type="checkbox"
                    checked={settings.rainVisual}
                    onChange={(e) => patch({ rainVisual: e.target.checked })}
                  />
                </label>

                <label className="settings-check">
                  <span>SHOW NAMED ZONE CARPETS (PLANNING/DEV/QA/LOUNGE)</span>
                  <input
                    type="checkbox"
                    checked={settings.showCarpets}
                    onChange={(e) => patch({ showCarpets: e.target.checked })}
                  />
                </label>

                <label className="settings-check">
                  <span>SHOW PET CORNER (MOCHI &amp; BISCUIT)</span>
                  <input
                    type="checkbox"
                    checked={settings.showPets}
                    onChange={(e) => patch({ showPets: e.target.checked })}
                  />
                </label>
              </div>

              <div className="settings-two-col">
                <button
                  type="button"
                  className="game-btn"
                  onClick={() => {
                    onResetCamera();
                    onClose();
                  }}
                >
                  ◎ RESET CAMERA VIEW
                </button>
                <button
                  type="button"
                  className="game-btn state-warn"
                  onClick={() => {
                    onClose();
                    onOpenHooks();
                  }}
                >
                  🔌 OPEN HOOK SETUP
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="game-btn game-btn-muted"
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
          >
            RESET DEFAULTS
          </button>
          <button
            type="button"
            className="game-btn game-btn-active"
            onClick={onClose}
          >
            ✓ SAVE &amp; CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
