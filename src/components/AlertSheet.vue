<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDuration, formatWhen, tidyName } from '../lib/format'
import { type AlertFrom, type AlertKind, type AlertPlan, elapsedMs, type Timer, uid } from '../lib/timer'
import { setTimerPlans, state, upsertPreset } from '../store'
import FoodIcon from './FoodIcon.vue'
import AlertDetailsStep from './sheet/AlertDetailsStep.vue'
import AlertKindStep from './sheet/AlertKindStep.vue'
import AlertListStep from './sheet/AlertListStep.vue'
import AlertWhenStep from './sheet/AlertWhenStep.vue'
import KeypadStep from './sheet/KeypadStep.vue'
import OwnWordsStep from './sheet/OwnWordsStep.vue'
import SheetShell from './sheet/SheetShell.vue'
import { useSteps } from './sheet/steps'
import { digitOf, useTimeEntry } from './sheet/timeEntry'

// The mid-way alerts of a timer that already exists (the bell on its card). The first one is
// made straight away; after that the bell opens the list of them, to add to, change or remove.
// Making or changing one:
// which kind → (when, for one at a set time) → its details, with the keypad for a time that isn't a tile and a text box for the cook's own words. A prepped timer's sheet wears the prep colour, like its card.
const props = defineProps<{ timer: Timer }>()
const emit = defineEmits<{ close: [] }>()

const MIN = 60_000

// One decision per screen, and most taps move forward on their own.
const STEPS = ['list', 'alerts', 'when', 'details', 'keypad', 'words'] as const
const TITLES: Record<(typeof STEPS)[number], string> = {
  list: 'Alerts',
  alerts: 'Alerts along the way?',
  when: 'When?',
  details: 'Alert details',
  keypad: 'How often?',
  words: 'Remind me to…',
}
const { step, direction, go, back } = useSteps(STEPS)

/** The timer came with alerts: the sheet is about the list, and comes back to it. */
const listed = props.timer.plans.length > 0
step.value = listed ? 'list' : 'alerts'

// ---- The alert being made or changed ----
const editing = ref<string | null>(null)
const kind = ref<AlertKind | null>(null)
const label = ref('Flip')
const own = ref(false)
const everyMs = ref(2 * MIN)
const atMs = ref<number | null>(null)
const from = ref<AlertFrom>('start')
const pause = ref(false)
let pauseTouched = false
const keepAsPreset = ref(false)

function begin(p?: AlertPlan) {
  editing.value = p?.id ?? null
  kind.value = p?.kind ?? null
  label.value = p?.label ?? 'Flip'
  own.value = p?.own ?? false
  everyMs.value = p?.kind === 'every' ? p.everyMs : 2 * MIN
  atMs.value = p?.atMs ?? null
  from.value = p?.from ?? 'start'
  pause.value = p?.pause ?? false
  pauseTouched = !!p
  keepAsPreset.value = false
  go('alerts')
}

// The screens this kind of alert goes through. The keypad (off the one that asks for a time)
// and the text box (off the details) are detours, whose dots only show once there.
const path = computed<(typeof STEPS)[number][]>(() => {
  const keypad = step.value === 'keypad' ? (['keypad'] as const) : []
  const words = step.value === 'words' ? (['words'] as const) : []
  const list = listed ? (['list'] as const) : []
  return kind.value === 'at'
    ? [...list, 'alerts', 'when', ...keypad, 'details', ...words]
    : [...list, 'alerts', 'details', ...keypad, ...words]
})
const goBack = () => back(path.value[path.value.indexOf(step.value) - 1])

const draft = ref('')
function write() {
  draft.value = own.value ? label.value : ''
  go('words')
}
// A single flip usually means the tray is out of the oven (hold the clock);
// repeated flips happen in a pan that's still on the heat (keep counting).
// Follow that default until the cook sets it by hand.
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
  go(k === 'at' ? 'when' : 'details')
}

/** An interval has to come round before the timer ends. */
function tooLong(ms: number) {
  const total = props.timer.durationMs
  return ms >= total ? `Keep it under ${formatDuration(total)}` : ''
}

// ---- At a set time ----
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

function applyAlert() {
  if (!kind.value) return
  const t = props.timer
  const plan: AlertPlan = {
    id: uid(),
    kind: kind.value,
    everyMs: kind.value === 'every' ? everyMs.value : 0,
    label: label.value,
    pause: pause.value,
    ...(own.value && { own: true }),
    ...(kind.value === 'at' && { atMs: atMs.value ?? 0, from: from.value }),
  }
  const changing = t.plans.some((p) => p.id === editing.value)
  setTimerPlans(t.id, changing ? t.plans.map((p) => (p.id === editing.value ? plan : p)) : [...t.plans, plan])
  if (keepAsPreset.value) upsertPreset(t.name, t.durationMs, t.plans)
  if (listed) back('list')
  else emit('close')
}

const removePlan = (id: string) =>
  setTimerPlans(
    props.timer.id,
    props.timer.plans.filter((p) => p.id !== id),
  )

const typedText = computed(() => {
  const ok = typedMs.value > 0 && !typedProblem.value
  if (kind.value === 'at') return ok ? formatWhen(typedMs.value, from.value) : `From the ${from.value}…`
  return ok ? `Every ${formatDuration(typedMs.value)}` : 'Every…'
})

const subject = computed(() => `${props.timer.name || 'Timer'} · ${formatDuration(props.timer.durationMs)}`)

function onSubmit() {
  if (step.value === 'list') return emit('close')
  if (step.value === 'details' && !detailsProblem.value) applyAlert()
  if (step.value === 'words' && draft.value.trim()) {
    label.value = tidyName(draft.value)
    own.value = true
    goBack()
  }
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
    :can-go-back="step !== path[0]"
    :prep="timer.prepped"
    @back="goBack"
    @close="emit('close')"
    @submit="onSubmit"
    @key="onSheetKey"
  >
    <p class="recap"><FoodIcon :name="timer.name" />{{ subject }}</p>

    <AlertListStep v-if="step === 'list'" :timer="timer" @add="begin()" @edit="begin" @remove="removePlan" />
    <AlertKindStep v-else-if="step === 'alerts'" :kind="kind" :past-halfway="pastHalfway" @pick="pickKind" />
    <AlertWhenStep v-else-if="step === 'when'" v-model:at-ms="atMs" v-model:from="from" :unavailable="(ms) => !!atProblem(ms)" @other="openKeypad" />
    <AlertDetailsStep
      v-else-if="step === 'details' && kind"
      v-model:every-ms="everyMs"
      v-model:label="label"
      v-model:own="own"
      v-model:keep-as-preset="keepAsPreset"
      :kind="kind"
      :pause="pause"
      @toggle-pause="togglePause"
      @other="openKeypad"
      @write="write"
    />
    <OwnWordsStep v-else-if="step === 'words'" v-model="draft" />
    <KeypadStep v-else :entry="entry" :problem="typedProblem" @tap="tap" />

    <template v-if="step === 'list'" #foot>
      <button type="submit" class="next">Done</button>
    </template>
    <!-- The button says what's been chosen, or what's wrong with it: no extra line to push the tiles about -->
    <template v-else-if="step === 'when'" #foot>
      <button type="submit" class="next" :disabled="!!whenProblem">{{ whenProblem || formatWhen(atMs ?? 0, from) }}</button>
    </template>
    <template v-else-if="step === 'details'" #foot>
      <p v-if="detailsProblem" class="problem" role="alert">{{ detailsProblem }}</p>
      <button type="submit" class="next" :disabled="!!detailsProblem">Set alert</button>
    </template>
    <template v-else-if="step === 'words'" #foot>
      <button type="submit" class="next" :disabled="!draft.trim()">Done</button>
    </template>
    <template v-else-if="step === 'keypad'" #foot>
      <button type="submit" class="next" :disabled="!typedMs || !!typedProblem">
        {{ typedText }}
      </button>
    </template>
  </SheetShell>
</template>
