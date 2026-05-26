<template>
  <v-card>
    <v-card-title>CNC Visualizer Settings</v-card-title>
    <v-card-text>
      <v-row>
        <v-col cols="12" sm="6">
          <v-subheader>Defaults</v-subheader>
          <v-select
            v-model="settings.defaultView"
            :items="viewOptions"
            label="Default Camera View"
            dense
            outlined
            @change="save"
          />
          <v-select
            v-model="settings.projectionMode"
            :items="projectionOptions"
            label="Default Projection"
            dense
            outlined
            @change="save"
          />
        </v-col>
        <v-col cols="12" sm="6">
          <v-subheader>Visualization</v-subheader>
          <v-switch
            v-model="settings.hideProcessedLines"
            label="Hide processed lines by default"
            dense
            @change="save"
          />
          <v-switch
            v-model="settings.showRapids"
            label="Show rapid moves by default"
            dense
            @change="save"
          />
        </v-col>
      </v-row>
      <v-divider class="my-3" />
      <v-btn small text color="warning" @click="reset">
        <v-icon small class="mr-1">mdi-restore</v-icon>
        Reset to Defaults
      </v-btn>
    </v-card-text>
  </v-card>
</template>

<script>
// ABOUTME: Settings tab for the CNC Visualizer plugin.
// ABOUTME: Persists preferences to localStorage via the store module.

import { getSettings, updateSettings, resetSettings } from './store';

export default {
  name: 'CNCVisualizerSettings',
  data() {
    return {
      settings: getSettings(),
      viewOptions: [
        { text: 'Isometric', value: 'isometric' },
        { text: 'Top', value: 'top' },
        { text: 'Front', value: 'front' },
        { text: 'Right', value: 'right' },
      ],
      projectionOptions: [
        { text: 'Perspective', value: 'perspective' },
        { text: 'Orthographic', value: 'orthographic' },
      ],
    };
  },
  methods: {
    save() {
      this.settings = updateSettings(this.settings);
    },
    reset() {
      this.settings = resetSettings();
    },
  },
};
</script>
