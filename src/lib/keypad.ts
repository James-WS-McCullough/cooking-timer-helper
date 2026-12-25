// The time keypad's arithmetic: digits fill minutes first (two of them), then hours, so
// 1, 2, 5 reads 1m, 12m, 1h25m. Seconds are left out until the cook asks for them. Then what's
// typed already stays put and the next digits are its seconds (12m → 12m30s); with nothing
// typed yet they fill seconds, then minutes, then hours (1, 3, 0 reads 1m30s).

export interface Entry {
  /** Hours and minutes as typed, no leading zeros: "125". */
  digits: string
  /** What's been typed since seconds were switched on; null while they're off. */
  seconds: string | null
}

export type Key = 'seconds' | 'delete' | `${number}`

export const EMPTY: Entry = { digits: '', seconds: null }

export const MAX_MS = 24 * 3_600_000

/** Hours, minutes and seconds as one run of digits, the last two being the seconds. */
const run = (digits: string, seconds: string) => (digits ? digits + seconds.padStart(2, '0') : seconds)

/** The entry after one key. A key that can't apply (a leading zero, a digit too many) changes nothing. */
export function press({ digits, seconds }: Entry, key: Key): Entry {
  if (key === 'seconds') {
    return seconds === null ? { digits, seconds: '' } : { digits: run(digits, seconds).slice(0, -2), seconds: null }
  }
  if (key === 'delete')
    return seconds ? { digits, seconds: seconds.slice(0, -1) } : { digits: digits.slice(0, -1), seconds }
  if (key === '0' && !digits && !seconds) return { digits, seconds }
  if (seconds === null) return { digits: digits.length < 4 ? digits + key : digits, seconds }
  return { digits, seconds: seconds.length < (digits ? 2 : 6) ? seconds + key : seconds }
}

function parts({ digits, seconds }: Entry) {
  const all = seconds === null ? `${digits}00` : run(digits, seconds)
  return { h: all.slice(0, -4), m: all.slice(-4, -2), s: all.slice(-2) }
}

/** How long it comes to. 90 is ninety minutes and 1h75m is 2 h 15: the cook meant what they typed. */
export function entryMs(entry: Entry): number {
  const { h, m, s } = parts(entry)
  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000
}

/** As typed, not tidied up, so every key visibly does something: "1h05m", "90m", "0m45s". */
export function entryText(entry: Entry): string {
  const { h, m, s } = parts(entry)
  return `${h ? `${h}h` : ''}${m || '0'}m${entry.seconds === null ? '' : `${s.padStart(2, '0')}s`}`
}
