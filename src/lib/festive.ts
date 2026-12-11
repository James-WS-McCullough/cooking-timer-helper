// Christmas snow: on by itself from Christmas Eve to Boxing Day (see christmas.ts), off
// for the rest of this Christmas if the cook says so in Settings. Only decoration: no
// state colour changes, nothing sits over a card.

import { computed, ref } from 'vue'
import { isChristmas, snowFalls } from './christmas'

const KEY = 'sizzle:snow-off' // the year the cook turned it off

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

/** It's Christmas: Settings offers the snow switch. */
export const christmas = computed(() => isChristmas(today.value))
/** Snow is falling (unless reduced motion hides it: see ChristmasSnow.vue). */
export const snowing = computed(() => snowFalls(today.value, offInYear.value))

export function setSnow(on: boolean): void {
  offInYear.value = on ? null : today.value.getFullYear()
  try {
    if (offInYear.value) localStorage.setItem(KEY, String(offInYear.value))
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode: it just won't be remembered */
  }
}

/** Keeps "today" current, so the snow starts (and stops) at midnight even mid-cook. */
export function installFestive(): void {
  setInterval(() => {
    const now = new Date()
    if (now.toDateString() !== today.value.toDateString()) today.value = now
  }, 60_000)
}
