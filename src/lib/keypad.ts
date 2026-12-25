// The time keypad's arithmetic: digits fill minutes first (two of them), then hours, so
// 1, 2, 5 reads 1m, 12m, 1h25m. Half a minute is a separate key, since the digits never mean seconds.

export interface Entry {
  /** What's been typed, no leading zeros: "125". */
  digits: string
  /** The +30s key is on. */
  half: boolean
}

export type Key = 'half' | 'delete' | `${number}`

export const EMPTY: Entry = { digits: '', half: false }

const MAX_DIGITS = 4
export const MAX_MS = 24 * 3_600_000

/** The entry after one key. A key that can't apply (a leading zero, a fifth digit) changes nothing. */
export function press(entry: Entry, key: Key): Entry {
  if (key === 'half') return { ...entry, half: !entry.half }
  if (key === 'delete') return entry.half ? { ...entry, half: false } : { ...entry, digits: entry.digits.slice(0, -1) }
  if (entry.digits.length >= MAX_DIGITS || (key === '0' && !entry.digits)) return entry
  return { ...entry, digits: entry.digits + key }
}

/** How long it comes to. 90 is ninety minutes and 1h75m is 2 h 15: the cook meant what they typed. */
export function entryMs({ digits, half }: Entry): number {
  const hours = Number(digits.slice(0, -2))
  const minutes = Number(digits.slice(-2))
  return (hours * 60 + minutes) * 60_000 + (half ? 30_000 : 0)
}

/** As typed, not tidied up, so every key visibly does something: "1h05m", "90m", "1m30s". */
export function entryText({ digits, half }: Entry): string {
  const hours = digits.slice(0, -2)
  const minutes = digits.slice(-2) || (half ? '' : '0')
  return `${hours ? `${hours}h` : ''}${minutes ? `${minutes}m` : ''}${half ? '30s' : ''}`
}
