<script setup lang="ts">
import { computed } from 'vue'
import { formatDuration } from '../../lib/format'
import type { AlertKind } from '../../lib/timer'

// Bell 2 · Alert details (skipped for None)
const props = defineProps<{ kind: AlertKind; pause: boolean; labels: readonly string[] }>()
// The hold switch reports a toggle rather than a value: the editor needs to know the cook set it by hand.
const emit = defineEmits<{ togglePause: []; other: [] }>()

// How often: one of the tiles, or a time from the keypad, which Other then shows.
const everyMs = defineModel<number>('everyMs', { required: true })
const label = defineModel<string>('label', { required: true })
const keepAsPreset = defineModel<boolean>('keepAsPreset', { required: true })

const MIN = 60_000
const INTERVALS = [1, 2, 3, 5]

const holdNote = computed(() => {
  // At a set time the food may be coming off the heat for good: don't guess where it is.
  if (props.kind === 'at') return props.pause ? 'Clock stops until you press Continue' : 'Clock keeps running'
  return props.pause ? 'Clock stops while the food is out' : 'Clock keeps running — food stays on the heat'
})

const isOther = computed(() => !INTERVALS.some((m) => m * MIN === everyMs.value))
</script>

<template>
  <section v-if="kind === 'every'">
    <h3>Every how many minutes</h3>
    <div class="every">
      <button
        v-for="m in INTERVALS"
        :key="m"
        type="button"
        class="chip big-num"
        :aria-pressed="everyMs === m * MIN"
        @click="everyMs = m * MIN"
      >
        {{ m }}
      </button>
      <button type="button" class="chip other" :aria-pressed="isOther" @click="emit('other')">
        {{ isOther ? formatDuration(everyMs) : 'Other' }}
      </button>
    </div>
  </section>

  <section>
    <h3>Remind me to</h3>
    <div class="labels" :class="{ six: labels.length > 4 }">
      <button v-for="l in labels" :key="l" type="button" class="chip" :aria-pressed="label === l" @click="label = l">
        {{ l }}
      </button>
    </div>
  </section>

  <button type="button" class="switch-row" role="switch" :aria-checked="pause" @click="emit('togglePause')">
    <span>
      <strong>Hold timer until I confirm</strong>
      <small>{{ holdNote }}</small>
    </span>
    <span class="switch" aria-hidden="true" />
  </button>

  <button type="button" class="switch-row" role="switch" :aria-checked="keepAsPreset" @click="keepAsPreset = !keepAsPreset">
    <span>
      <strong>Save as preset</strong>
      <small>Keeps this name, time and alert for a one-tap start</small>
    </span>
    <span class="switch" aria-hidden="true" />
  </button>
</template>

<style scoped>
.every {
  display: grid;
  grid-template-columns: repeat(4, 1fr) 1.4fr;
  gap: 8px;
}

.chip.other {
  min-height: 60px;
  padding: 0 4px;
}

.labels {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.labels.six {
  grid-template-columns: repeat(3, 1fr);
}

.labels .chip {
  padding: 0 4px;
}
</style>
