<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { formatDuration } from '../../lib/format'
import { type Entry, entryMs, entryText, type Key } from '../../lib/keypad'

// Any time the tiles don't offer. Our own keypad, because the system keyboard takes half
// a tablet's screen to type three digits. (Real keyboards work too: useTimeEntry.)
defineProps<{ entry: Entry; problem?: string }>()
const emit = defineEmits<{ tap: [key: Key] }>()

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

// The button that led here has gone, and focus with it: keep it in the dialog, and off the
// keys, so Enter means "go" rather than another digit.
const display = ref<HTMLElement>()
onMounted(() => display.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="reading">
    <output ref="display" class="display tabular" :class="{ empty: !entryMs(entry), bad: problem }" tabindex="-1">
      <span aria-hidden="true"><span v-for="(part, i) in entryText(entry).match(/\d+|[hms]/g)" :key="i" :class="{ unit: /[hms]/.test(part) }">{{ part }}</span></span>
      <span class="sr-only">{{ formatDuration(entryMs(entry)) }}</span>
    </output>
    <!-- Always takes its line, so the keys don't shift under a finger when it has something to say -->
    <p class="problem" role="alert">{{ problem }}</p>
  </div>

  <!-- A pressed key doesn't take focus, for the same reason as above -->
  <div class="keys" role="group" aria-label="Keypad" @mousedown.prevent>
    <button v-for="d in DIGITS" :key="d" type="button" class="chip key" @click="emit('tap', d)">{{ d }}</button>
    <button
      type="button"
      class="chip key"
      :aria-label="entry.seconds === null ? 'Use seconds' : 'Use minutes'"
      @click="emit('tap', 'seconds')"
    >
      {{ entry.seconds === null ? '+s' : '−s' }}
    </button>
    <button type="button" class="chip key" @click="emit('tap', '0')">0</button>
    <button type="button" class="chip key" aria-label="Delete" @click="emit('tap', 'delete')">
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" />
        <path d="M12 9.5l5 5m0-5l-5 5" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.display {
  display: block;
  padding: 6px 16px;
  border: 2px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--bg);
  outline: none; /* the border already says the typing goes here */
  text-align: center;
  font-size: 2.8rem;
  font-weight: 800;
  line-height: 1.2;
}

/* The letters step back so the numbers read first. */
.unit {
  margin: 0 0.3em 0 0.08em;
  color: var(--text-dim);
  font-size: 0.5em;
  font-weight: 600;
}

.unit:last-child {
  margin-right: 0;
}

.display.empty {
  color: var(--text-dim);
}

.display.bad {
  border-color: var(--danger);
}

.reading .problem {
  min-height: 1.35em;
  margin: 4px 0 0;
}

/* Fill the sheet, up to a comfortable key size. */
.keys {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: minmax(var(--tap), 1fr);
  gap: 8px;
  max-height: 360px;
}

.key {
  display: grid;
  place-items: center;
  font-size: 1.6rem;
  font-weight: 700;
}
</style>
