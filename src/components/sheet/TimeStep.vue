<script setup lang="ts">
import { computed } from 'vue'
import { formatDuration } from '../../lib/format'
import { recentTimes } from '../../lib/history'
import { state } from '../../store'
import FoodIcon from '../FoodIcon.vue'
import MinuteTiles from './MinuteTiles.vue'

// "How long?": tapping a number starts (or preps) the timer, so it's reported
// straight away. Anything else is typed on the next screen (KeypadStep.vue).
const props = defineProps<{ name: string }>()
const emit = defineEmits<{ start: [ms: number]; other: [] }>()

const keepAsPreset = defineModel<boolean>('keepAsPreset', { required: true })

// What this name was timed for last time(s): usually exactly what's wanted again.
const lastTimes = computed(() => recentTimes(state.history, props.name))
</script>

<template>
  <p class="recap"><FoodIcon :name="name" />{{ name.trim() || 'Timer' }}</p>

  <section v-if="lastTimes.length">
    <h3>Last time</h3>
    <div class="last-times">
      <button v-for="ms in lastTimes" :key="ms" type="button" class="chip last-time tabular" @click="emit('start', ms)">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 12a8 8 0 1 0 2.6-5.9" />
          <path d="M4 4.5v4h4" />
        </svg>
        {{ formatDuration(ms) }}
      </button>
    </div>
  </section>

  <MinuteTiles @pick="emit('start', $event)" @other="emit('other')" />
  <button type="button" class="switch-row" role="switch" :aria-checked="keepAsPreset" @click="keepAsPreset = !keepAsPreset">
    <span>
      <strong>Save as preset</strong>
      <small>Turn on before picking the time</small>
    </span>
    <span class="switch" aria-hidden="true" />
  </button>
</template>

<style scoped>
/* One tap to repeat last time: the widest, most obvious thing on the screen. */
.last-times {
  display: flex;
  gap: 8px;
}

.chip.last-time {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 60px;
  padding: 0 10px;
  background: color-mix(in srgb, var(--accent) 16%, var(--surface));
  border-color: color-mix(in srgb, var(--accent) 60%, var(--surface));
  color: var(--accent-text);
  font-size: 1.25rem;
  font-weight: 750;
  white-space: nowrap;
}

/* With two or three remembered times, the first is still "last time"; the rest step back. */
.chip.last-time:not(:first-child) {
  flex: 0 1 auto;
  padding: 0 16px;
  font-size: 1.05rem;
}

.chip.last-time:not(:first-child) svg {
  display: none;
}
</style>
