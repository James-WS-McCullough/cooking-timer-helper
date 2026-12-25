<script setup lang="ts">
import { formatDuration } from '../../lib/format'

// The times most often wanted, one tap each, and a way to the keypad for the rest.
// For "How long?" a tap is the answer; for an alert it's a choice, so it shows as `picked`.
const props = defineProps<{
  picked?: number | null
  /** Times that can't be chosen: faded, not gone, so the grid stays where the hand expects it. */
  unavailable?: (ms: number) => boolean
}>()
const emit = defineEmits<{ pick: [ms: number]; other: [] }>()

const MIN = 60_000
// Two groups rather than one wall of tiles: every minute up to ten (a complete run
// is quicker to scan than one with gaps), then the usual longer cooks on their own row.
const GROUPS = [
  { title: 'Shorter', minutes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { title: 'Longer', minutes: [12, 15, 20, 25, 30] },
]
const isOther = () => props.picked != null && !GROUPS.some((g) => g.minutes.some((m) => m * MIN === props.picked))
</script>

<template>
  <section v-for="g in GROUPS" :key="g.title">
    <h3>{{ g.title }}</h3>
    <div class="times">
      <button
        v-for="m in g.minutes"
        :key="m"
        type="button"
        class="chip big-num"
        :aria-pressed="picked === undefined ? undefined : picked === m * MIN"
        :disabled="unavailable?.(m * MIN)"
        @click="emit('pick', m * MIN)"
      >
        {{ m }}
      </button>
    </div>
  </section>
  <button type="button" class="chip other" :aria-pressed="picked === undefined ? undefined : isOther()" @click="emit('other')">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <template v-for="y in [5, 12, 19]" :key="y"><circle v-for="x in [5, 12, 19]" :key="x" :cx="x" :cy="y" r="2.2" /></template>
    </svg>
    {{ picked && isOther() ? formatDuration(picked) : 'Other time' }}
  </button>
</template>

<style scoped>
.times {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
}

.chip.other {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
</style>
