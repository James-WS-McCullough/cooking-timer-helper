// When Sizzle goes festive: Christmas Eve to Boxing Day, by the device's own date.
// Pure; the state (today, the cook's opt-out) lives in festive.ts.

/** 24, 25 or 26 December, local time. */
export function isChristmas(at: Date): boolean {
  return at.getMonth() === 11 && at.getDate() >= 24 && at.getDate() <= 26
}

/**
 * Whether Sizzle is festive (snow, Christmas sounds): at Christmas, unless the cook turned it off this year. The opt-out
 * is the year it was made, so it lasts one Christmas and it's all back the next.
 */
export function festiveOn(at: Date, offInYear: number | null): boolean {
  return isChristmas(at) && offInYear !== at.getFullYear()
}
