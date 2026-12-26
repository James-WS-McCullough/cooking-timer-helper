<script setup lang="ts">
import { computed } from 'vue'
import { formatDuration } from '../../lib/format'
import type { AlertKind } from '../../lib/timer'

// Bell 2 · Alert details (what to say, and whether to hold the clock)
const props = defineProps<{ kind: AlertKind; pause: boolean }>()
// The hold switch reports a toggle rather than a value: the editor needs to know the cook set it by hand.
const emit = defineEmits<{ togglePause: []; other: []; write: [] }>()

// How often: one of the tiles, or a time from the keypad, which Other then shows.
const everyMs = defineModel<number>('everyMs', { required: true })
const label = defineModel<string>('label', { required: true })
/** The label is the cook's own sentence, from the pencil. */
const own = defineModel<boolean>('own', { required: true })
const keepAsPreset = defineModel<boolean>('keepAsPreset', { required: true })

const MIN = 60_000
const INTERVALS = [1, 2, 3, 5]
const LABELS = ['Flip', 'Stir', 'Check', 'Baste']

function pickLabel(l: string) {
  label.value = l
  own.value = false
}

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
    <div class="labels">
      <button v-for="l in LABELS" :key="l" type="button" class="chip" :aria-pressed="!own && label === l" @click="pickLabel(l)">
        {{ l }}
      </button>
    </div>
    <button type="button" class="chip own" :aria-pressed="own" :aria-label="own ? `Your own: ${label}` : undefined" @click="emit('write')">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8.5 19 4 20Z" />
        <path d="M14.5 6l3.5 3.5" />
      </svg>
      <span>{{ own ? label : 'Your own' }}</span>
    </button>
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
      <small>Keeps this name, time and alerts for a one-tap start</small>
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

.chip.own {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.chip.own svg {
  flex: none;
}

.chip.own span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.labels .chip {
  padding: 0 4px;
}
</style>
