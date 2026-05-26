// ABOUTME: Vuex module for plugin settings with localStorage persistence.
// ABOUTME: Stores visualization preferences (theme overrides, camera defaults, toggle states).

const STORAGE_KEY = 'dwc-cnc-visualizer-settings';

export interface VisualizerSettings {
  hideProcessedLines: boolean;
  showRapids: boolean;
  projectionMode: 'perspective' | 'orthographic';
  defaultView: 'isometric' | 'top' | 'front' | 'right';
}

const defaults: VisualizerSettings = {
  hideProcessedLines: false,
  showRapids: true,
  projectionMode: 'perspective',
  defaultView: 'isometric',
};

function loadSettings(): VisualizerSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...defaults, ...JSON.parse(stored) };
    }
  } catch {
    // Ignore parse errors, use defaults
  }
  return { ...defaults };
}

function saveSettings(settings: VisualizerSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors (quota, etc.)
  }
}

export function getSettings(): VisualizerSettings {
  return loadSettings();
}

export function updateSettings(partial: Partial<VisualizerSettings>): VisualizerSettings {
  const current = loadSettings();
  const updated = { ...current, ...partial };
  saveSettings(updated);
  return updated;
}

export function resetSettings(): VisualizerSettings {
  saveSettings(defaults);
  return { ...defaults };
}
