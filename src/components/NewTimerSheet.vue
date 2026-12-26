<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatClock, tidyName } from '../lib/format'
import { NO_ALERTS } from '../lib/timer'
import { addStep, type Preset, type StepTarget, savePreset, startPreset, startTimer } from '../store'
import KeypadStep from './sheet/KeypadStep.vue'
import NameStep from './sheet/NameStep.vue'
import SheetShell from './sheet/SheetShell.vue'
import { useSteps } from './sheet/steps'
import TimeStep from './sheet/TimeStep.vue'
import { digitOf, useTimeEntry } from './sheet/timeEntry'

// Making a timer (name → time, with a keypad behind "Other time"). With `prep`, it's built now and started later, in its own colour.
// Alerts are deliberately not part of making a timer: starting one should take two taps.
// (They're added from the bell on a timer's card: AlertSheet.vue.)
// `heard`: a name that came from the mic without a time; the wizard opens at "How long?" for it.
// `after`: the timer is the next step of that card's recipe, not a timer of its own.
const props = defineProps<{ prep?: boolean; heard?: string; after?: StepTarget }>()
const emit = defineEmits<{ close: [] }>()

// One decision per screen, and most taps move forward on their own.
const STEPS = ['name', 'time', 'keypad'] as const
const TITLES: Record<(typeof STEPS)[number], string> = {
  name: "What's cooking?",
  time: 'How long?',
  keypad: 'How long?',
}
const { step, direction, go, back } = useSteps(STEPS)
if (props.heard) step.value = 'time'
// The keypad is a detour, not a step every timer goes through: its dot only shows once there.
const dots = computed(() => (step.value === 'keypad' ? STEPS : STEPS.slice(0, 2)))

// ---- Name ----
const name = ref(props.heard ?? '')
const searching = ref(false)
// The search box can still be focused while the name step slides away (a quick tap
// on it just after picking a chip). Search mode belongs to that step only, so drop
// it on arrival anywhere else; otherwise the next screen loses its header and title.
watch(step, (now) => {
  if (now !== 'name') searching.value = false
})
const editingPresets = ref(false)

function pickName(n: string) {
  name.value = n
  searching.value = false
  go('time')
}

function onPreset(p: Preset) {
  if (props.after) addStep(props.after, { kind: 'timer', name: p.name, durationMs: p.durationMs, plans: p.plans })
  else startPreset(p, props.prep)
  emit('close')
}

// ---- Time ----
const keepAsPreset = ref(false)
const { entry, ms: typedMs, problem, tap, clear, onKey } = useTimeEntry()

function start(ms: number) {
  if (keepAsPreset.value) savePreset(name.value, ms, NO_ALERTS)
  if (props.after) addStep(props.after, { kind: 'timer', name: name.value, durationMs: ms, plans: NO_ALERTS })
  else startTimer(name.value, ms, NO_ALERTS, props.prep)
  emit('close')
}

function onSubmit() {
  if (step.value === 'name') {
    searching.value = false
    name.value = tidyName(name.value) // so the next screen already shows it as it will appear
    go('time')
  } else if (step.value === 'keypad' && typedMs.value && !problem.value) start(typedMs.value)
}

// With a real keyboard, just type the time: the first digit opens the keypad.
function onSheetKey(e: KeyboardEvent) {
  if (step.value === 'name') return
  if (step.value === 'time') {
    if (!digitOf(e)) return
    clear()
    go('keypad')
  }
  onKey(e, onSubmit)
}
</script>

<template>
  <SheetShell
    :title="TITLES[step]"
    :steps="dots"
    :step="step"
    :direction="direction"
    :can-go-back="step !== 'name'"
    :badge="after ? (after.kind === 'edit' ? 'Change step' : after.name ? `After ${after.name}` : 'New step') : prep ? 'Prep for later' : undefined"
    :prep="prep"
    :immersive="step === 'name' && searching"
    @back="back"
    @close="emit('close')"
    @submit="onSubmit"
    @key="onSheetKey"
  >
    <NameStep
      v-if="step === 'name'"
      v-model:name="name"
      v-model:searching="searching"
      v-model:editing-presets="editingPresets"
      :prep="prep"
      @pick="pickName"
      @preset="onPreset"
    />
    <TimeStep v-else-if="step === 'time'" v-model:keep-as-preset="keepAsPreset" :name="name" @start="start" @other="go('keypad')" />
    <KeypadStep v-else :entry="entry" :problem="problem" @tap="tap" />

    <template v-if="step === 'name' && !searching" #foot>
      <button type="submit" class="next">{{ name.trim() ? 'Next' : 'Skip name' }}</button>
    </template>
    <template v-else-if="step === 'keypad'" #foot>
      <button type="submit" class="next tabular" :disabled="!typedMs || !!problem">
        {{ after ? (after.kind === 'edit' ? 'Save' : 'Add step') : prep ? 'Prep' : 'Start' }}{{ typedMs && !problem ? ` ${formatClock(typedMs)}` : '' }}
      </button>
    </template>
  </SheetShell>
</template>
