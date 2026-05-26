<template>
  <div ref="container" class="toolpath-scene" />
</template>

<script>
// ABOUTME: Vue wrapper around the Three.js toolpath renderer canvas.
// ABOUTME: Manages renderer lifecycle, resize observation, and prop-driven updates.

import { ToolpathRenderer } from '../three/ToolpathRenderer';

export default {
  name: 'ToolpathScene',
  props: {
    toolpathData: { type: Object, default: null },
    darkMode: { type: Boolean, default: true },
  },
  data() {
    return {
      renderer: null,
    };
  },
  watch: {
    toolpathData(data) {
      if (this.renderer && data) {
        this.renderer.loadToolpath(data);
        this.$nextTick(() => this.renderer.zoomToFit());
      }
    },
    darkMode(dark) {
      if (this.renderer) {
        this.renderer.setTheme(dark);
      }
    },
  },
  mounted() {
    this.renderer = new ToolpathRenderer(this.$refs.container, this.darkMode);

    this._resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0 && this.renderer) {
          this.renderer.resize(width, height);
        }
      }
    });
    this._resizeObserver.observe(this.$refs.container);

    if (this.toolpathData) {
      this.renderer.loadToolpath(this.toolpathData);
    }
  },
  beforeDestroy() {
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  },
  methods: {
    getRenderer() {
      return this.renderer;
    },
  },
};
</script>

<style scoped>
.toolpath-scene {
  width: 100%;
  height: 100%;
  min-height: 400px;
  overflow: hidden;
}
</style>
