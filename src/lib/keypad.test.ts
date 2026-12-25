import { describe, expect, it } from 'vitest'
import { EMPTY, entryMs, entryText, type Key, press } from './keypad'

const MIN = 60_000
const typed = (...keys: Key[]) => keys.reduce(press, EMPTY)

describe('the time keypad', () => {
  it('fills minutes, then hours', () => {
    expect(entryText(EMPTY)).toBe('0m')
    expect(entryText(typed('1'))).toBe('1m')
    expect(entryText(typed('1', '2'))).toBe('12m')
    expect(entryText(typed('1', '2', '5'))).toBe('1h25m')
    expect(entryText(typed('1', '2', '5', '0'))).toBe('12h50m')
    expect(entryMs(typed('1', '2', '5'))).toBe(85 * MIN)
    expect(entryText(typed('1', '0', '5'))).toBe('1h05m')
    expect(entryMs(typed('1', '0', '5'))).toBe(65 * MIN)
  })

  it('takes more than 59 minutes at its word', () => {
    expect(entryText(typed('9', '0'))).toBe('90m')
    expect(entryMs(typed('9', '0'))).toBe(90 * MIN)
    expect(entryMs(typed('1', '7', '5'))).toBe(135 * MIN)
  })

  it('ignores a leading zero and a fifth digit', () => {
    expect(typed('0')).toEqual(EMPTY)
    expect(entryMs(EMPTY)).toBe(0)
    expect(typed('1', '2', '3', '0', '9').digits).toBe('1230')
  })

  it('adds and removes half a minute', () => {
    expect(entryText(typed('half'))).toBe('30s')
    expect(entryMs(typed('half'))).toBe(30_000)
    expect(entryText(typed('1', 'half'))).toBe('1m30s')
    expect(entryMs(typed('1', 'half'))).toBe(90_000)
    expect(typed('1', 'half', 'half')).toEqual(typed('1'))
  })

  it('deletes the half minute first, then digit by digit, and stops at nothing', () => {
    expect(entryText(typed('1', '2', '5', 'half', 'delete'))).toBe('1h25m')
    expect(entryText(typed('1', '2', '5', 'delete'))).toBe('12m')
    expect(typed('1', 'delete', 'delete')).toEqual(EMPTY)
  })
})
