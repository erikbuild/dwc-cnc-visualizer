<template>
  <v-container fluid class="cnc-visualizer pa-2">
    <v-row no-gutters class="fill-height">
      <v-col cols="12" md="9" class="scene-col">
        <toolpath-scene
          ref="scene"
          :toolpath-data="toolpathData"
          :dark-mode="darkMode"
        />
        <toolpath-controls
          @set-view="onSetView"
          @reset-camera="onResetCamera"
          @zoom-fit="onZoomFit"
          @toggle-hide-processed="onToggleHideProcessed"
          @toggle-rapids="onToggleRapids"
          @set-projection="onSetProjection"
        />
      </v-col>
      <v-col cols="12" md="3" class="side-panel pl-2">
        <position-readout class="mb-2" />
        <job-progress class="mb-2" />
        <v-card v-if="spindleState" outlined class="mb-2">
          <v-card-subtitle class="pb-0">Spindle</v-card-subtitle>
          <v-card-text class="pt-1">
            <span :class="spindleActive ? 'green--text' : 'grey--text'">
              {{ spindleActive ? '●' : '○' }}
            </span>
            {{ spindleRPM }} RPM
            <span class="text--secondary ml-1">{{ spindleDirection }}</span>
          </v-card-text>
        </v-card>
        <v-card outlined>
          <v-card-subtitle class="pb-0">File</v-card-subtitle>
          <v-card-text class="pt-1">
            <v-btn
              v-if="!toolpathData"
              small
              color="primary"
              :loading="loading"
              @click="promptLoadFile"
            >
              <v-icon small class="mr-1">mdi-file-upload</v-icon>
              Load Toolpath
            </v-btn>
            <template v-else>
              <div class="text-truncate">{{ loadedFileName }}</div>
              <div class="text--secondary text-caption">
                {{ fileStats }}
              </div>
              <v-btn small text class="mt-1" @click="unloadFile">
                <v-icon small class="mr-1">mdi-close</v-icon>
                Clear
              </v-btn>
            </template>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<script>
// ABOUTME: Main route component — the CNC operator view with 70/30 split layout.
// ABOUTME: Orchestrates file loading, machine state bridge, and user controls.

import ToolpathScene from './components/ToolpathScene.vue';
import ToolpathControls from './components/ToolpathControls.vue';
import PositionReadout from './components/PositionReadout.vue';
import JobProgress from './components/JobProgress.vue';
import { loadGCodeFile } from './bridge/file-loader';
import { createMachineStateBridge } from './bridge/machine-state';

export default {
  name: 'CNCVisualizer',
  components: {
    ToolpathScene,
    ToolpathControls,
    PositionReadout,
    JobProgress,
  },
  data() {
    return {
      toolpathData: null,
      loadedFileName: null,
      loadedInfo: null,
      loading: false,
      bridge: null,
    };
  },
  computed: {
    darkMode() {
      return this.$store.state.settings?.darkTheme !== false;
    },
    spindleState() {
      const spindles = this.$store.state.machine?.model?.spindles;
      return spindles && spindles.length > 0 ? spindles[0] : null;
    },
    spindleActive() {
      return this.spindleState?.state === 'forward' || this.spindleState?.state === 'reverse';
    },
    spindleRPM() {
      return this.spindleState?.current ?? 0;
    },
    spindleDirection() {
      const state = this.spindleState?.state;
      if (state === 'forward') return 'CW';
      if (state === 'reverse') return 'CCW';
      return 'Off';
    },
    fileStats() {
      if (!this.loadedInfo) return '';
      const bbox = this.loadedInfo.bbox;
      const dx = (bbox.max.x - bbox.min.x).toFixed(1);
      const dy = (bbox.max.y - bbox.min.y).toFixed(1);
      const dz = (bbox.max.z - bbox.min.z).toFixed(1);
      return `${dx} × ${dy} × ${dz} mm`;
    },
  },
  mounted() {
    this.setupBridge();
  },
  beforeDestroy() {
    this.teardownBridge();
  },
  methods: {
    setupBridge() {
      this.$nextTick(() => {
        const renderer = this.$refs.scene?.getRenderer();
        if (renderer) {
          this.bridge = createMachineStateBridge(this.$store, renderer);
        }
      });
    },
    teardownBridge() {
      if (this.bridge) {
        this.bridge.unsubscribe();
        this.bridge = null;
      }
    },
    async promptLoadFile() {
      const jobFile = this.$store.state.machine?.model?.job?.file;
      const currentFile = jobFile?.fileName;
      if (currentFile) {
        await this.loadFile(currentFile);
      }
    },
    async loadFile(filePath) {
      this.loading = true;
      try {
        const result = await loadGCodeFile(filePath, this.$store, {
          darkMode: this.darkMode,
          onProgress: () => {},
        });
        this.toolpathData = {
          vertices: result.vertices,
          frames: result.frames,
          colors: result.colors,
          isRotaryFile: result.info.fileType === 'ROTARY',
        };
        this.loadedFileName = filePath.split('/').pop();
        this.loadedInfo = result.info;
        if (this.bridge) {
          this.bridge.setByteOffsets(result.byteOffsets);
        }
      } catch (err) {
        console.error('Failed to load toolpath:', err);
      } finally {
        this.loading = false;
      }
    },
    unloadFile() {
      this.toolpathData = null;
      this.loadedFileName = null;
      this.loadedInfo = null;
    },
    onSetView(preset) {
      this.$refs.scene?.getRenderer()?.setView(preset);
    },
    onResetCamera() {
      this.$refs.scene?.getRenderer()?.resetCamera();
    },
    onZoomFit() {
      this.$refs.scene?.getRenderer()?.zoomToFit();
    },
    onToggleHideProcessed(hide) {
      this.$refs.scene?.getRenderer()?.setHideProcessedLines(hide);
    },
    onToggleRapids() {
      // Phase 6: toggle G0 vertex alpha
    },
    onSetProjection(mode) {
      const renderer = this.$refs.scene?.getRenderer();
      if (!renderer) return;
      if (mode === 'orthographic') {
        renderer.toOrthographic();
      } else {
        renderer.toPerspective();
      }
    },
  },
};
</script>

<style scoped>
.cnc-visualizer {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.fill-height {
  flex: 1;
  min-height: 0;
}
.scene-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.side-panel {
  overflow-y: auto;
}
</style>
