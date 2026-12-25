import { computed, ref } from 'vue'
import { EMPTY, type Entry, entryMs, type Key, MAX_MS, press } from '../../lib/keypad'

/**
 * A time being typed, on the keypad (KeypadStep.vue) or a real keyboard. Lives in the
 * wizard rather than the step, so it survives a trip back to the screen before.
 */
export function useTimeEntry() {
  const entry = ref<Entry>(EMPTY)
  const ms = computed(() => entryMs(entry.value))
  const problem = computed(() => (ms.value > MAX_MS ? '24 hours at most' : ''))

  function tap(key: Key) {
    entry.value = press(entry.value, key)
  }

  function clear() {
    entry.value = EMPTY
  }

  /** A real keyboard's keys while the keypad is up. Enter on a focused button is that button's own. */
  function onKey(e: KeyboardEvent, submit: () => void) {
    const digit = digitOf(e)
    if (digit) tap(digit)
    else if (e.key === 'Backspace') tap('delete')
    else if (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button'))) submit()
    else return
    e.preventDefault()
  }

  return { entry, ms, problem, tap, clear, onKey }
}

/** The digit a key press types, if it does (not Ctrl+1 and the like). */
export function digitOf(e: KeyboardEvent): `${number}` | null {
  return !e.ctrlKey && !e.metaKey && !e.altKey && /^\d$/.test(e.key) ? (e.key as `${number}`) : null
}
