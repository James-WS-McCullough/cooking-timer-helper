<script setup lang="ts">
import type { AlertFrom } from '../../lib/timer'
import MinuteTiles from './MinuteTiles.vue'

// Bell, "At a set time" · When: a time, and which end of the cook it's counted from.
defineProps<{ unavailable: (ms: number) => boolean }>()
const emit = defineEmits<{ other: [] }>()

const atMs = defineModel<number | null>('atMs', { required: true })
const from = defineModel<AlertFrom>('from', { required: true })
</script>

<template>
  <MinuteTiles :picked="atMs" :unavailable="unavailable" @pick="atMs = $event" @other="emit('other')" />
  <div class="from" role="group" aria-label="Counted from">
    <button type="button" class="chip" :aria-pressed="from === 'start'" @click="from = 'start'">From start</button>
    <button type="button" class="chip" :aria-pressed="from === 'end'" @click="from = 'end'">From end</button>
  </div>
</template>

<style scoped>
/* One control with two halves, so it doesn't read as two more times. */
.from {
  display: grid;
  grid-template-columns: 1fr 1fr;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
</style>
