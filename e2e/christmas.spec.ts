import { expect, test } from '@playwright/test'
import { card, controlClock, MIN, pass, recordSounds, seed, startTimer } from './helpers'

const snow = (page: import('@playwright/test').Page) => page.locator('.snow') // decoration, hidden from assistive tech

test('snow falls at Christmas, behind the cards, and Settings turns the theme off until next year', async ({
  page,
}) => {
  await controlClock(page, '2026-12-25T10:00:00')
  await page.goto('/')
  await expect(snow(page)).toBeVisible()
  await expect(snow(page)).toHaveAttribute('aria-hidden', 'true')

  await startTimer(page, 'Rice', 10)
  await page.getByRole('button', { name: 'Settings' }).click()
  const toggle = page.getByRole('switch', { name: 'Christmas theme' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('dialog')).toContainText('Off until next Christmas')
  await expect(snow(page)).toHaveCount(0)

  await page.reload()
  await expect(page.getByText('Rice')).toBeVisible()
  await expect(snow(page)).toHaveCount(0) // remembered
})

test('no snow, no Christmas sounds and no switch for them the rest of the year', async ({ page }) => {
  await controlClock(page, '2026-12-27T10:00:00')
  await page.goto('/')
  await startTimer(page, 'Rice', 10)
  await expect(snow(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('switch', { name: 'Alarms over music' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Christmas theme' })).toHaveCount(0)
})

test('the snow starts at midnight on Christmas Eve, mid-cook', async ({ page }) => {
  await controlClock(page, '2026-12-23T23:58:00')
  await page.goto('/')
  await expect(snow(page)).toHaveCount(0)
  await page.clock.runFor(3 * 60_000)
  await expect(snow(page)).toBeVisible()
})

test('reduced motion: no snow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await controlClock(page, '2026-12-24T10:00:00')
  await page.goto('/')
  await expect(snow(page)).toBeHidden()
})

test('at Christmas the sounds are the Christmas set; turning the theme off brings the usual ones back', async ({
  page,
}) => {
  const sounds = await recordSounds(page)
  await controlClock(page, '2026-12-25T10:00:00')
  await seed(page, { timers: [{ name: 'Eggs', minutes: 1 }] })
  await page.goto('/')
  await page.getByRole('button', { name: /Tap to turn sound on/ }).click() // browsers need one tap before audio
  await sounds()

  await pass(page, MIN + 1000)
  await expect(card(page, 'Eggs ready')).toBeVisible()
  expect(await sounds()).toEqual(['Christmas Timer Complete'])
  await pass(page, 16_000)
  expect(await sounds()).toEqual(['Christmas Notify'])

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('switch', { name: 'Christmas theme' }).click()
  await page.keyboard.press('Escape')
  await pass(page, 16_000)
  expect(await sounds()).toEqual(['Notify'])
})

test('the rest of the year the usual sounds play', async ({ page }) => {
  const sounds = await recordSounds(page)
  await controlClock(page, '2026-12-27T10:00:00')
  await seed(page, { timers: [{ name: 'Eggs', minutes: 1 }] })
  await page.goto('/')
  await page.getByRole('button', { name: /Tap to turn sound on/ }).click()
  await sounds()
  await pass(page, MIN + 1000)
  await expect(card(page, 'Eggs ready')).toBeVisible()
  expect(await sounds()).toEqual(['Timer Complete'])
})
