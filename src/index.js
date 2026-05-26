// ABOUTME: DWC plugin entry point. Registers the CNC Visualizer route and settings tab.
// ABOUTME: Uses DWC's @/ alias which resolves when built within DWC's source tree.

import CNCVisualizerPage from './CNCVisualizer.vue';
import CNCVisualizerSettings from './Settings.vue';
import { registerRoute } from '@/routes';

registerRoute(CNCVisualizerPage, {
  Job: {
    CNCVisualizer: {
      icon: 'mdi-rotate-3d-variant',
      caption: 'CNC Toolpath',
      path: '/Plugins/CNCVisualizer',
    },
  },
});

registerRoute(CNCVisualizerSettings, {
  Settings: {
    'Machine-Specific': {
      CNCVisualizerSettings: {
        icon: 'mdi-rotate-3d-variant',
        caption: 'CNC Visualizer',
        path: '/Settings/CNCVisualizer',
      },
    },
  },
});
