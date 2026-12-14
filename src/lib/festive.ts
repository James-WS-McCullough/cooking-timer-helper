// The Christmas theme: snow behind everything and the Christmas sounds (public/christmas/,
// see audio.ts). On by itself from Christmas Eve to Boxing Day (see christmas.ts), off for
// the rest of this Christmas if the cook says so in Settings: one switch for both. Only
// decoration: no state colour changes, nothing sits over a card, each sound keeps its meaning.

import { computed, ref } from 'vue'
import { festiveOn, isChristmas } from './christmas'

const KEY = 'sizzle:snow-off' // the year the cook turned it off (named before the sounds joined the snow)

function savedOff(): number | null {
  try {
    const year = Number(localStorage.getItem(KEY))
    return Number.isInteger(year) && year > 0 ? year : null
  } catch {
    return null
  }
}

const today = ref(new Date())
const offInYear = ref(savedOff())

/** It's Christmas: Settings offers the switch. */
export const christmas = computed(() => isChristmas(today.value))
/** Snow falls (unless reduced motion hides it: see ChristmasSnow.vue) and the Christmas sounds play. */
export const festive = computed(() => festiveOn(today.value, offInYear.value))

export function setFestive(on: boolean): void {
  offInYear.value = on ? null : today.value.getFullYear()
  try {
    if (offInYear.value) localStorage.setItem(KEY, String(offInYear.value))
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode: it just won't be remembered */
  }
}

/** Keeps "today" current, so the theme starts (and stops) at midnight even mid-cook. */
export function installFestive(): void {
  setInterval(() => {
    const now = new Date()
    if (now.toDateString() !== today.value.toDateString()) today.value = now
  }, 60_000)
}
