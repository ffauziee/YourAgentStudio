import type { AtmosphereMode } from '../renderer/studioRenderer.ts';

export type HpDirection = 'remaining' | 'used';

export interface StudioSettings {
  hpDirection: HpDirection;
  lowHpThreshold: number;
  masterVolume: number; // 0..100
  sfxEnabled: boolean;
  lofiEnabled: boolean;
  rainAudioEnabled: boolean;
  tabTitleAlert: boolean;
  desktopNotification: boolean;
  atmosphere: AtmosphereMode;
  rainVisual: boolean;
  showCarpets: boolean;
  showPets: boolean;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  hpDirection: 'remaining',
  lowHpThreshold: 20,
  masterVolume: 65,
  sfxEnabled: true,
  lofiEnabled: false,
  rainAudioEnabled: false,
  tabTitleAlert: true,
  desktopNotification: false,
  atmosphere: 'morning',
  rainVisual: false,
  showCarpets: true,
  showPets: true,
};

const STORAGE_KEY = 'agent-studio-settings-v1';

export function loadSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: StudioSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode errors
  }
}
