<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { planText } from '../../lib/format'
import type { AlertPlan, Timer } from '../../lib/timer'

// The bell on a timer that already has alerts: what they are, and a way to add another.
const props = defineProps<{ timer: Timer }>()
const emit = defineEmits<{ add: []; edit: [plan: AlertPlan]; remove: [id: string] }>()

/** Nothing left to fire: it has been and gone. */
function isOver(plan: AlertPlan): boolean {
  const mine = props.timer.alerts.filter((a) => a.planId === plan.id)
  return !props.timer.prepped && mine.every((a) => a.state === 'done')
}

// Removing takes two taps, the second in the middle of the row rather than under the first,
// and backs out by itself, as on a timer's card.
const confirming = ref<string | null>(null)
const list = ref<HTMLElement>()
const addButton = ref<HTMLElement>()
let backOut: ReturnType<typeof setTimeout> | undefined

async function ask(id: string) {
  confirming.value = id
  clearTimeout(backOut)
  backOut = setTimeout(() => (confirming.value = null), 5000)
  await nextTick()
  list.value?.querySelector<HTMLElement>('.sure')?.focus()
}

function remove(id: string) {
  confirming.value = null
  emit('remove', id)
  addButton.value?.focus()
}

onBeforeUnmount(() => clearTimeout(backOut))
</script>

<template>
  <ul v-if="timer.plans.length" ref="list" class="list">
    <li v-for="p in timer.plans" :key="p.id" class="item" :class="{ over: isOver(p) }">
      <template v-if="confirming !== p.id">
        <button type="button" class="edit" @click="emit('edit', p)">
          <strong>{{ p.label }}</strong>
          <span>{{ planText(p) }}{{ isOver(p) ? ' · done' : '' }}</span>
        </button>
        <button type="button" class="nav" :aria-label="`Remove ${p.label}, ${planText(p)}`" @click="ask(p.id)">✕</button>
      </template>
      <!-- A tap beside the button backs out -->
      <div v-else class="confirm" @click.self="confirming = null">
        <button type="button" class="sure" @click="remove(p.id)">Remove</button>
      </div>
    </li>
  </ul>
  <button ref="addButton" type="button" class="chip add" @click="emit('add')">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
    </svg>
    Add alert
  </button>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: flex;
  align-items: center;
  height: 72px;
  padding-right: 8px;
  border-radius: var(--radius);
  background: var(--surface-2);
}

.item.over .edit {
  opacity: 0.55;
}

.edit {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 4px 0 18px;
  border-radius: inherit;
  text-align: left;
}

.edit strong,
.edit span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edit strong {
  font-size: 1.2rem;
}

.edit span {
  color: var(--text-dim);
}

.item .nav {
  flex: none;
  width: var(--tap);
  height: var(--tap);
}

.confirm {
  display: grid;
  flex: 1;
  height: 100%;
  place-items: center;
}

.sure {
  min-height: var(--tap);
  padding: 0 28px;
  border-radius: var(--radius-sm);
  background: var(--danger);
  color: var(--on-danger);
  font-weight: 800;
}

.chip.add {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 60px;
  color: var(--accent-text);
  font-size: 1.1rem;
}
</style>
