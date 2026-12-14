import { describe, expect, it } from 'vitest'
import { festiveOn, isChristmas } from './christmas'

const at = (iso: string) => new Date(iso) // no offset: local time, as the cook's clock reads it

describe('isChristmas', () => {
  it('is Christmas Eve, Christmas Day and Boxing Day, midnight to midnight', () => {
    expect(isChristmas(at('2026-12-24T00:00:00'))).toBe(true)
    expect(isChristmas(at('2026-12-25T12:00:00'))).toBe(true)
    expect(isChristmas(at('2026-12-26T23:59:59'))).toBe(true)
  })

  it('is not the days either side, nor the 24th of another month', () => {
    expect(isChristmas(at('2026-12-23T23:59:59'))).toBe(false)
    expect(isChristmas(at('2026-12-27T00:00:00'))).toBe(false)
    expect(isChristmas(at('2026-11-25T12:00:00'))).toBe(false)
    expect(isChristmas(at('2026-01-25T12:00:00'))).toBe(false)
  })
})

describe('festiveOn', () => {
  it('is festive at Christmas unless the cook turned it off this year', () => {
    expect(festiveOn(at('2026-12-25T10:00:00'), null)).toBe(true)
    expect(festiveOn(at('2026-12-25T10:00:00'), 2026)).toBe(false)
  })

  it('comes back the next Christmas after an opt-out', () => {
    expect(festiveOn(at('2027-12-24T10:00:00'), 2026)).toBe(true)
  })

  it('is never festive outside Christmas', () => {
    expect(festiveOn(at('2026-07-04T10:00:00'), null)).toBe(false)
  })
})
