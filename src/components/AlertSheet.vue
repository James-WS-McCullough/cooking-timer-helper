<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDuration } from '../lib/format'
import { type AlertKind, type AlertPlan, elapsedMs, NO_ALERTS, type Timer } from '../lib/timer'
import { setTimerPlan, state, upsertPreset } from '../store'
import FoodIcon from './FoodIcon.vue'
import AlertDetailsStep from './sheet/AlertDetailsStep.vue'
import AlertKindStep from './sheet/AlertKindStep.vue'
import KeypadStep from './sheet/KeypadStep.vue'
import SheetShell from './sheet/SheetShell.vue'
import { useSteps } from './sheet/steps'
import { useTimeEntry } from './sheet/timeEntry'

// Editing the mid-way alerts of a timer that already exists (the bell on its card):
// which kind → its details (→ the keypad, for an interval that isn't a tile). A prepped timer's sheet wears the prep colour, like its card.
const props = defineProps<{ timer: Timer }>()
const emit = defineEmits<{ close: [] }>()

const MIN = 60_000

// One decision per screen, and most taps move forward on their own.
const STEPS = ['alerts', 'details', 'keypad'] as const
const TITLES: Record<(typeof STEPS)[number], string> = {
  alerts: 'Alerts along the way?',
  details: 'Alert details',
  keypad: 'How often?',
}
const { step, direction, go, back } = useSteps(STEPS)
// The keypad is a detour: its dot only shows once there.
const dots = computed(() => (step.value === 'keypad' ? STEPS : STEPS.slice(0, 2)))

const current = props.timer.plan ?? NO_ALERTS
const kind = ref<AlertKind>(current.kind)
const label = ref(current.label)
const everyMs = ref(current.kind === 'every' ? current.everyMs : 2 * MIN)
const keepAsPreset = ref(false)

// A single flip usually means the tray is out of the oven (hold the clock);
// repeated flips happen in a pan that's still on the heat (keep counting).
// Follow that default until the cook sets it by hand.
const pause = ref(current.pause)
let pauseTouched = current.kind !== 'none'
function togglePause() {
  pauseTouched = true
  pause.value = !pause.value
}

// A halfway alert on a timer that's already past halfway could never fire.
const pastHalfway = computed(() => elapsedMs(props.timer, state.now) >= props.timer.durationMs / 2)

function pickKind(k: AlertKind) {
  if (k === 'half' && pastHalfway.value) return
  kind.value = k
  if (!pauseTouched) pause.value = k === 'half'
  if (k === 'none') applyAlerts()
  else go('details')
}

/** An interval has to come round before the timer ends. */
function tooLong(ms: number) {
  const total = props.timer.durationMs
  return ms >= total ? `Keep it under ${formatDuration(total)}` : ''
}
const detailsProblem = computed(() => (kind.value === 'every' ? tooLong(everyMs.value) : ''))

const { entry, ms: typedMs, problem, tap, clear, onKey } = useTimeEntry()
const typedProblem = computed(() => problem.value || tooLong(typedMs.value))

function openKeypad() {
  clear()
  go('keypad')
}

const plan = computed<AlertPlan>(() => ({
  kind: kind.value,
  everyMs: kind.value === 'every' ? everyMs.value : 0,
  label: label.value,
  pause: kind.value !== 'none' && pause.value,
}))

function applyAlerts() {
  const t = props.timer
  setTimerPlan(t.id, plan.value)
  if (keepAsPreset.value) upsertPreset(t.name, t.durationMs, plan.value)
  emit('close')
}

const subject = computed(() => `${props.timer.name || 'Timer'} · ${formatDuration(props.timer.durationMs)}`)

function onSubmit() {
  if (step.value === 'details' && !detailsProblem.value) applyAlerts()
  if (step.value === 'keypad' && typedMs.value && !typedProblem.value) {
    everyMs.value = typedMs.value
    back()
  }
}

function onSheetKey(e: KeyboardEvent) {
  if (step.value === 'keypad') onKey(e, onSubmit)
}
</script>

<template>
  <SheetShell
    :title="TITLES[step]"
    :steps="dots"
    :step="step"
    :direction="direction"
    :can-go-back="step !== 'alerts'"
    :prep="timer.prepped"
    @back="back"
    @close="emit('close')"
    @submit="onSubmit"
    @key="onSheetKey"
  >
    <p class="recap"><FoodIcon :name="timer.name" />{{ subject }}</p>

    <AlertKindStep v-if="step === 'alerts'" :kind="kind" :has-alerts="current.kind !== 'none'" :past-halfway="pastHalfway" @pick="pickKind" />
    <AlertDetailsStep
      v-else-if="step === 'details'"
      v-model:every-ms="everyMs"
      v-model:label="label"
      v-model:keep-as-preset="keepAsPreset"
      :kind="kind"
      :pause="pause"
      @toggle-pause="togglePause"
      @other="openKeypad"
    />
    <KeypadStep v-else :entry="entry" :problem="typedProblem" @tap="tap" />

    <template v-if="step === 'details'" #foot>
      <p v-if="detailsProblem" class="problem" role="alert">{{ detailsProblem }}</p>
      <button type="submit" class="next" :disabled="!!detailsProblem">Set alert</button>
    </template>
    <template v-else-if="step === 'keypad'" #foot>
      <button type="submit" class="next" :disabled="!typedMs || !!typedProblem">
        {{ typedMs && !typedProblem ? `Every ${formatDuration(typedMs)}` : 'Every…' }}
      </button>
    </template>
  </SheetShell>
</template>
