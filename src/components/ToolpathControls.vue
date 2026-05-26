<template>
  <v-toolbar dense flat class="toolpath-controls">
    <v-btn-toggle v-model="cameraPreset" dense mandatory class="mr-2">
      <v-btn small value="isometric" @click="$emit('set-view', 'isometric')">
        <v-icon small>mdi-axis-arrow</v-icon>
        <span class="d-none d-sm-inline ml-1">Iso</span>
      </v-btn>
      <v-btn small value="top" @click="$emit('set-view', 'top')">
        <v-icon small>mdi-arrow-collapse-down</v-icon>
        <span class="d-none d-sm-inline ml-1">Top</span>
      </v-btn>
      <v-btn small value="front" @click="$emit('set-view', 'front')">
        <v-icon small>mdi-arrow-collapse-up</v-icon>
        <span class="d-none d-sm-inline ml-1">Front</span>
      </v-btn>
      <v-btn small value="right" @click="$emit('set-view', 'right')">
        <v-icon small>mdi-arrow-collapse-left</v-icon>
        <span class="d-none d-sm-inline ml-1">Right</span>
      </v-btn>
    </v-btn-toggle>

    <v-btn small text @click="$emit('reset-camera')">
      <v-icon small class="mr-1">mdi-camera-retake</v-icon>
      Reset
    </v-btn>

    <v-btn small text @click="$emit('zoom-fit')">
      <v-icon small class="mr-1">mdi-fit-to-screen</v-icon>
      Fit
    </v-btn>

    <v-spacer />

    <v-switch
      v-model="hideProcessed"
      dense
      hide-details
      label="Hide Cut"
      class="mt-0 mr-3"
      @change="$emit('toggle-hide-processed', $event)"
    />

    <v-switch
      v-model="showRapids"
      dense
      hide-details
      label="Rapids"
      class="mt-0 mr-3"
      @change="$emit('toggle-rapids', $event)"
    />

    <v-btn-toggle v-model="projectionMode" dense mandatory>
      <v-btn small value="perspective" @click="$emit('set-projection', 'perspective')">
        <v-icon small>mdi-cube-outline</v-icon>
      </v-btn>
      <v-btn small value="orthographic" @click="$emit('set-projection', 'orthographic')">
        <v-icon small>mdi-square-outline</v-icon>
      </v-btn>
    </v-btn-toggle>
  </v-toolbar>
</template>

<script>
// ABOUTME: Toolbar with camera presets, zoom-to-fit, hide-processed toggle, and projection switch.
// ABOUTME: Emits events — parent component forwards them to the ToolpathRenderer.

export default {
  name: 'ToolpathControls',
  data() {
    return {
      cameraPreset: 'isometric',
      hideProcessed: false,
      showRapids: true,
      projectionMode: 'perspective',
    };
  },
};
</script>

<style scoped>
.toolpath-controls {
  border-top: 1px solid rgba(128, 128, 128, 0.2);
}
</style>
