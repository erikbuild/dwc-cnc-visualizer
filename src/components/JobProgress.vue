<template>
  <v-card class="job-progress" outlined>
    <v-card-subtitle class="pb-0">Job</v-card-subtitle>
    <v-card-text class="pt-1">
      <template v-if="isJobRunning">
        <v-progress-linear
          :value="progressPercent"
          color="primary"
          height="20"
          class="mb-1"
        >
          <template #default>
            <span class="progress-label">{{ progressPercent }}%</span>
          </template>
        </v-progress-linear>
        <div class="time-info">
          <span v-if="fileName" class="file-name text-truncate">{{ fileName }}</span>
          <span v-if="estimatedRemaining" class="time-remaining">
            {{ estimatedRemaining }} remaining
          </span>
        </div>
      </template>
      <template v-else>
        <span class="text--secondary">No job running</span>
      </template>
    </v-card-text>
  </v-card>
</template>

<script>
// ABOUTME: Job progress display showing percentage, file name, and estimated time remaining.
// ABOUTME: Reads job state from the RRF object model via Vuex.

export default {
  name: 'JobProgress',
  computed: {
    jobFile() {
      return this.$store.state.machine.model.job.file || {};
    },
    fileName() {
      const name = this.jobFile.fileName;
      if (!name) return null;
      return name.split('/').pop();
    },
    filePosition() {
      return this.$store.state.machine.model.job.filePosition || 0;
    },
    fileSize() {
      return this.jobFile.size || 0;
    },
    isJobRunning() {
      return this.fileSize > 0 && this.filePosition > 0;
    },
    progressPercent() {
      if (this.fileSize === 0) return 0;
      return Math.min(100, Math.round((this.filePosition / this.fileSize) * 100));
    },
    estimatedRemaining() {
      const timesLeft = this.$store.state.machine.model.job.timesLeft;
      if (!timesLeft) return null;
      const seconds = timesLeft.file ?? timesLeft.filament ?? timesLeft.slicer;
      if (seconds == null || seconds <= 0) return null;
      return this.formatDuration(seconds);
    },
  },
  methods: {
    formatDuration(totalSeconds) {
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = Math.floor(totalSeconds % 60);
      if (hours > 0) return `${hours}h ${minutes}m`;
      if (minutes > 0) return `${minutes}m ${seconds}s`;
      return `${seconds}s`;
    },
  },
};
</script>

<style scoped>
.job-progress {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}
.progress-label {
  font-size: 0.85em;
  font-weight: bold;
}
.time-info {
  display: flex;
  flex-direction: column;
  font-size: 0.85em;
  margin-top: 4px;
}
.file-name {
  max-width: 200px;
}
</style>
