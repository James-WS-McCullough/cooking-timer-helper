<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDuration, formatWhen } from '../lib/format'
import { type AlertFrom, type AlertKind, type AlertPlan, elapsedMs, NO_ALERTS, type Timer } from '../lib/timer'
import { setTimerPlan, state, upsertPreset } from '../store'
import FoodIcon from './FoodIcon.vue'
import AlertDetailsStep from './sheet/AlertDetailsStep.vue'
import AlertKindStep from './sheet/AlertKindStep.vue'
import AlertWhenStep from './sheet/AlertWhenStep.vue'
import KeypadStep from './sheet/KeypadStep.vue'
import SheetShell from './sheet/SheetShell.vue'
import { useSteps } from './sheet/steps'
import { digitOf, useTimeEntry } from './sheet/timeEntry'

// Editing the mid-way alerts of a timer that already exists (the bell on its card):
// which kind → (when, for one at a set time) → its details, with the keypad for a time that isn't a tile. A prepped timer's sheet wears the prep colour, like its card.
const props = defineProps<{ timer: Timer }>()
const emit = defineEmits<{ close: [] }>()

const MIN = 60_000

// One decision per screen, and most taps move forward on their own.
const STEPS = ['alerts', 'when', 'details', 'keypad'] as const
const TITLES: Record<(typeof STEPS)[number], string> = {
  alerts: 'Alerts along the way?',
  when: 'When?',
  details: 'Alert details',
  keypad: 'How often?',
}
const { step, direction, go, back } = useSteps(STEPS)

const current = props.timer.plan ?? NO_ALERTS
const kind = ref<AlertKind>(current.kind)
const label = ref(current.label)

// The screens this kind of alert goes through. The keypad is a detour off the one that asks
// for a time, and its dot only shows once there.
const path = computed<(typeof STEPS)[number][]>(() => {
  const keypad = step.value === 'keypad' ? (['keypad'] as const) : []
  return kind.value === 'at' ? ['alerts', 'when', ...keypad, 'details'] : ['alerts', 'details', ...keypad]
})
const goBack = () => back(path.value[path.value.indexOf(step.value) - 1])

const LABELS = ['Flip', 'Stir', 'Check', 'Baste']
const labels = computed(() => (kind.value === 'at' ? [...LABELS, 'Take out', 'Rest'] : LABELS))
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
  if (k !== kind.value) {
    if (k === 'at') label.value = 'Take out'
    else if (!LABELS.includes(label.value)) label.value = 'Flip'
  }
  kind.value = k
  if (!pauseTouched) pause.value = k === 'half'
  if (k === 'none') applyAlerts()
  else go(k === 'at' ? 'when' : 'details')
}

/** An interval has to come round before the timer ends. */
function tooLong(ms: number) {
  const total = props.timer.durationMs
  return ms >= total ? `Keep it under ${formatDuration(total)}` : ''
}

// ---- At a set time ----
const atMs = ref<number | null>(current.kind === 'at' ? (current.atMs ?? null) : null)
const from = ref<AlertFrom>(current.from ?? 'start')

/** Its moment has to be inside the timer and still to come. */
function atProblem(ms: number) {
  const total = props.timer.durationMs
  const moment = from.value === 'end' ? total - ms : ms
  return tooLong(ms) || (moment <= elapsedMs(props.timer, state.now) ? 'That moment has passed' : '')
}
const whenProblem = computed(() => (atMs.value === null ? 'Pick a time' : atProblem(atMs.value)))

const { entry, ms: typedMs, problem, tap, clear, onKey } = useTimeEntry()
const typedProblem = computed(
  () => problem.value || (typedMs.value && (kind.value === 'at' ? atProblem : tooLong)(typedMs.value)) || '',
)

function openKeypad() {
  clear()
  go('keypad')
}

// The clock may run past the chosen moment while the cook is still on this screen.
const detailsProblem = computed(() =>
  kind.value === 'every' ? tooLong(everyMs.value) : kind.value === 'at' ? whenProblem.value : '',
)

const plan = computed<AlertPlan>(() => ({
  kind: kind.value,
  everyMs: kind.value === 'every' ? everyMs.value : 0,
  label: label.value,
  pause: kind.value !== 'none' && pause.value,
  ...(kind.value === 'at' && { atMs: atMs.value ?? 0, from: from.value }),
}))

function applyAlerts() {
  const t = props.timer
  setTimerPlan(t.id, plan.value)
  if (keepAsPreset.value) upsertPreset(t.name, t.durationMs, plan.value)
  emit('close')
}

const typedText = computed(() => {
  const ok = typedMs.value > 0 && !typedProblem.value
  if (kind.value === 'at') return ok ? formatWhen(typedMs.value, from.value) : `From the ${from.value}…`
  return ok ? `Every ${formatDuration(typedMs.value)}` : 'Every…'
})

const subject = computed(() => `${props.timer.name || 'Timer'} · ${formatDuration(props.timer.durationMs)}`)

function onSubmit() {
  if (step.value === 'details' && !detailsProblem.value) applyAlerts()
  if (step.value === 'when' && !whenProblem.value) go('details')
  if (step.value === 'keypad' && typedMs.value && !typedProblem.value) {
    if (kind.value === 'at') atMs.value = typedMs.value
    else everyMs.value = typedMs.value
    goBack()
  }
}

function onSheetKey(e: KeyboardEvent) {
  // As on "How long?": with a real keyboard, just type the time.
  if (step.value === 'when' && digitOf(e)) openKeypad()
  if (step.value === 'keypad') onKey(e, onSubmit)
}
</script>

<template>
  <SheetShell
    :title="step === 'keypad' && kind === 'at' ? TITLES.when : TITLES[step]"
    :steps="path"
    :step="step"
    :direction="direction"
    :can-go-back="step !== 'alerts'"
    :prep="timer.prepped"
    @back="goBack"
    @close="emit('close')"
    @submit="onSubmit"
    @key="onSheetKey"
  >
    <p class="recap"><FoodIcon :name="timer.name" />{{ subject }}</p>

    <AlertKindStep v-if="step === 'alerts'" :kind="kind" :has-alerts="current.kind !== 'none'" :past-halfway="pastHalfway" @pick="pickKind" />
    <AlertWhenStep v-else-if="step === 'when'" v-model:at-ms="atMs" v-model:from="from" :unavailable="(ms) => !!atProblem(ms)" @other="openKeypad" />
    <AlertDetailsStep
      v-else-if="step === 'details'"
      v-model:every-ms="everyMs"
      v-model:label="label"
      v-model:keep-as-preset="keepAsPreset"
      :kind="kind"
      :labels="labels"
      :pause="pause"
      @toggle-pause="togglePause"
      @other="openKeypad"
    />
    <KeypadStep v-else :entry="entry" :problem="typedProblem" @tap="tap" />

    <!-- The button says what's been chosen, or what's wrong with it: no extra line to push the tiles about -->
    <template v-if="step === 'when'" #foot>
      <button type="submit" class="next" :disabled="!!whenProblem">{{ whenProblem || formatWhen(atMs ?? 0, from) }}</button>
    </template>
    <template v-else-if="step === 'details'" #foot>
      <p v-if="detailsProblem" class="problem" role="alert">{{ detailsProblem }}</p>
      <button type="submit" class="next" :disabled="!!detailsProblem">Set alert</button>
    </template>
    <template v-else-if="step === 'keypad'" #foot>
      <button type="submit" class="next" :disabled="!typedMs || !!typedProblem">
        {{ typedText }}
      </button>
    </template>
  </SheetShell>
</template>
