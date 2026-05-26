// ABOUTME: DWC plugin entry point. Registers the CNC Visualizer route and settings tab.
// ABOUTME: Relative imports resolve when this source is placed in DWC's src/plugins/CNCVisualizer/.

import CNCVisualizerPage from './CNCVisualizer.vue';
import CNCVisualizerSettings from './Settings.vue';
import { registerRoute } from '../../routes';

export default {
  install() {
    registerRoute(CNCVisualizerPage, {
      Job: {
        CNCVisualizer: {
          icon: 'mdi-rotate-3d-variant',
          caption: 'CNC Toolpath',
          path: '/CNCVisualizer',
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
  },
};
