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

  it('with nothing typed, seconds fill first, then minutes, then hours', () => {
    expect(entryText(typed('seconds'))).toBe('0m00s')
    expect(entryMs(typed('seconds'))).toBe(0)
    expect(typed('seconds', '0')).toEqual(typed('seconds'))
    expect(entryText(typed('seconds', '4', '5'))).toBe('0m45s')
    expect(entryMs(typed('seconds', '4', '5'))).toBe(45_000)
    expect(entryText(typed('seconds', '1', '3', '0'))).toBe('1m30s')
    expect(entryMs(typed('seconds', '1', '3', '0'))).toBe(90_000)
    expect(entryText(typed('seconds', '1', '2', '3', '4', '5', '6', '7'))).toBe('12h34m56s')
  })

  it('switching seconds on keeps what is typed and fills only the seconds', () => {
    expect(entryText(typed('1', '2', 'seconds'))).toBe('12m00s')
    expect(entryText(typed('1', '2', 'seconds', '3'))).toBe('12m03s')
    expect(entryText(typed('1', '2', 'seconds', '3', '0', '9'))).toBe('12m30s')
    expect(entryText(typed('1', '2', 'seconds', '0', '5'))).toBe('12m05s')
    expect(entryText(typed('1', '2', '5', 'seconds', '3', '0'))).toBe('1h25m30s')
    expect(entryMs(typed('1', '2', '5', 'seconds', '3', '0'))).toBe(85 * MIN + 30_000)
  })

  it('switching back to minutes drops the seconds and keeps the rest', () => {
    expect(typed('1', '2', 'seconds', '3', '0', 'seconds')).toEqual(typed('1', '2'))
    expect(typed('1', '2', 'seconds', 'seconds')).toEqual(typed('1', '2'))
    expect(typed('seconds', '1', '3', '0', 'seconds')).toEqual(typed('1'))
    expect(typed('seconds', '4', '5', 'seconds')).toEqual(EMPTY)
  })

  it('deletes digit by digit, seconds before minutes, and stops at nothing', () => {
    expect(entryText(typed('1', '2', '5', 'delete'))).toBe('12m')
    expect(entryText(typed('1', '2', 'seconds', '3', 'delete'))).toBe('12m00s')
    expect(entryText(typed('1', '2', 'seconds', '3', 'delete', 'delete'))).toBe('1m00s')
    expect(typed('1', 'delete', 'delete')).toEqual(EMPTY)
  })
})
