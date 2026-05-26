<template>
  <v-card class="position-readout" outlined>
    <v-card-subtitle class="pb-0">Position</v-card-subtitle>
    <v-card-text class="pt-1">
      <div v-for="axis in visibleAxes" :key="axis.letter" class="axis-row">
        <span class="axis-label" :class="'axis-' + axis.letter.toLowerCase()">
          {{ axis.letter }}
        </span>
        <span class="axis-value">{{ formatPosition(axis.machinePosition) }}</span>
      </div>
    </v-card-text>
  </v-card>
</template>

<script>
// ABOUTME: Digital readout (DRO) showing machine axis positions.
// ABOUTME: Reads live position from the RRF object model via Vuex.

export default {
  name: 'PositionReadout',
  computed: {
    axes() {
      return this.$store.state.machine.model.move.axes || [];
    },
    visibleAxes() {
      return this.axes.filter((a) => a.visible);
    },
  },
  methods: {
    formatPosition(value) {
      if (value == null) return '-.---';
      return value.toFixed(3);
    },
  },
};
</script>

<style scoped>
.position-readout {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}
.axis-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 0;
  font-size: 1.1em;
}
.axis-label {
  font-weight: bold;
  width: 24px;
  text-align: center;
}
.axis-value {
  text-align: right;
  flex: 1;
  margin-left: 8px;
}
.axis-x { color: #df3b3b; }
.axis-y { color: #06b881; }
.axis-z { color: #5191cc; }
.axis-a { color: #c9883d; }
</style>
