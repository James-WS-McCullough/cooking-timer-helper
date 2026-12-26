import { expect, test } from '@playwright/test'
import { around, card, clockNear, controlClock, MIN, pass, recordSounds, seed, sheet } from './helpers'

test.beforeEach(async ({ page }) => {
  await controlClock(page)
  await seed(page, { timers: [{ name: 'Potatoes', minutes: 20 }] })
  await page.goto('/')
})

test('the bell adds a halfway flip that holds the clock until confirmed', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await expect(sheet(page).getByRole('heading', { name: 'Alerts along the way?' })).toBeVisible()
  await sheet(page)
    .getByRole('button', { name: /^Halfway/ })
    .click()
  await expect(sheet(page).getByRole('switch', { name: /Hold timer/ })).toBeChecked() // the oven default
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await expect(card(page, 'Potatoes')).toContainText(new RegExp(`Flip in ${around('10:00')}`))

  await pass(page, 10 * MIN)
  const flip = card(page, 'Flip Potatoes')
  await expect(flip).toBeVisible()
  await pass(page, 2 * MIN)
  await expect(flip).toContainText('10:00 left') // held at exactly halfway, not draining

  // Done quietens the alarm but keeps the clock held; Continue sets it going again.
  await flip.getByRole('button', { name: 'Done, Potatoes' }).click()
  const held = card(page, 'Potatoes')
  await expect(held).toContainText('Held after the flip')
  await pass(page, 2 * MIN)
  await expect(held.getByRole('timer')).toHaveText('10:00') // still held, and no longer nagging
  await held.getByRole('button', { name: 'Continue Potatoes' }).click()
  await pass(page, MIN)
  await expect(card(page, 'Potatoes').getByRole('timer')).toHaveText(clockNear('9:00'))
})

test('a repeating alert keeps counting, and must fit inside the timer', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^Every/ })
    .click()
  await sheet(page).getByRole('button', { name: 'Other', exact: true }).click()
  await expect(sheet(page).getByRole('heading', { name: 'How often?' })).toBeVisible()
  await page.keyboard.type('25')
  await expect(sheet(page).getByRole('alert')).toContainText('Keep it under 20 min')
  await expect(sheet(page).getByRole('button', { name: /^Every/ })).toBeDisabled()

  // A typed interval lands back on the details, shown on the Other tile...
  await sheet(page).getByRole('button', { name: 'Delete' }).click()
  await sheet(page).getByRole('button', { name: 'Use seconds' }).click()
  await page.keyboard.type('30')
  await sheet(page).getByRole('button', { name: 'Every 2 min 30 s' }).click()
  await expect(sheet(page).getByRole('button', { name: '2 min 30 s' })).toHaveAttribute('aria-pressed', 'true')
  // ...until a tile is picked instead.
  await sheet(page).getByRole('button', { name: '5', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Stir', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await expect(card(page, 'Potatoes')).toContainText(new RegExp(`Stir in ${around('5:00')}`))

  await pass(page, 5 * MIN + 30_000)
  await expect(card(page, 'Stir Potatoes')).toContainText(new RegExp(`${around('14:30')} left`)) // not held
  await card(page, 'Stir Potatoes').getByRole('button', { name: 'Done, Potatoes', exact: true }).click()
  await expect(card(page, 'Potatoes')).toContainText(new RegExp(`Stir in ${around('4:30')}`))
})

test('None removes the alerts again', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^Halfway/ })
    .click()
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await page.getByRole('button', { name: 'Change alerts for Potatoes' }).click()
  await sheet(page).getByRole('button', { name: /^None/ }).click()
  await expect(card(page, 'Potatoes')).toContainText('of 20 min')
  await expect(page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' })).toBeVisible()
})

test('once a holding flip is seen, the 15-second reminders stop', async ({ page }) => {
  // (recordSounds has to be installed before the page loads: a fresh page here.)
  const sounds = await recordSounds(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Tap to turn sound on/ }).click()
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^Halfway/ })
    .click()
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await expect(card(page, 'Potatoes')).toContainText(/Flip in/)
  await pass(page, 1000)
  await sounds() // the taps' beeps, drained
  await pass(page, 10 * MIN + 1000)
  expect(await sounds()).toEqual(['Notify'])
  await pass(page, 16_000)
  expect(await sounds()).toEqual(['Notify']) // the reminder
  await card(page, 'Flip Potatoes').getByRole('button', { name: 'Done, Potatoes' }).click()
  await sounds()
  await pass(page, 40_000)
  expect(await sounds()).toEqual([]) // seen: quiet, though still held
  await card(page, 'Potatoes').getByRole('button', { name: 'Continue Potatoes' }).click()
  expect(await sounds()).toEqual(['Timer Start'])
})

test('an alert at a set time from the end: tiles that cannot apply are faded, and the clock runs on', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^At a set time/ })
    .click()
  await expect(sheet(page).getByRole('heading', { name: 'When?' })).toBeVisible()
  const tile = (n: string) => sheet(page).getByRole('button', { name: n, exact: true })
  await expect(tile('15')).toBeEnabled()
  await expect(tile('20')).toBeDisabled() // as long as the timer
  await expect(tile('25')).toBeDisabled()
  await expect(sheet(page).getByRole('button', { name: 'Pick a time' })).toBeDisabled()
  await tile('5').click()
  await expect(sheet(page).getByRole('button', { name: '5 min from the start' })).toBeEnabled()
  await tile('From end').click()
  await sheet(page).getByRole('button', { name: '5 min from the end' }).click()
  await tile('Check').click()
  await expect(sheet(page).getByRole('switch', { name: /Hold timer/ })).not.toBeChecked()
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await expect(card(page, 'Potatoes')).toContainText(new RegExp(`Check in ${around('15:00')}`))

  await page.getByRole('button', { name: '30 seconds more for Potatoes' }).click() // it stays 5 min from the end
  await expect(card(page, 'Potatoes')).toContainText(new RegExp(`Check in ${around('15:30')}`))
  await pass(page, 16 * MIN)
  const out = card(page, 'Check Potatoes')
  await expect(out).toContainText(new RegExp(`${around('4:30')} left`)) // running on past it
  await out.getByRole('button', { name: 'Done, Potatoes' }).click()
  await expect(card(page, 'Potatoes').getByRole('button', { name: 'Pause Potatoes' })).toBeVisible()
})

test('a set time can be typed, can hold the clock, and is there to change afterwards', async ({ page }) => {
  await pass(page, 5 * MIN)
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^At a set time/ })
    .click()
  await expect(sheet(page).getByRole('button', { name: '4', exact: true })).toBeDisabled() // already gone by
  await sheet(page).getByRole('button', { name: 'Other time' }).click()
  await expect(sheet(page).getByRole('group', { name: 'Keypad' })).toBeVisible()
  await page.keyboard.type('13')
  await page.keyboard.press('Enter')
  await expect(sheet(page).getByRole('button', { name: '13 min', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await sheet(page).getByRole('button', { name: '13 min from the start' }).click()
  await sheet(page).getByRole('button', { name: 'Check', exact: true }).click()
  await sheet(page)
    .getByRole('switch', { name: /Hold timer/ })
    .click()
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()

  await page.getByRole('button', { name: 'Change alerts for Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^At a set time/ })
    .click()
  await expect(sheet(page).getByRole('button', { name: '13 min from the start' })).toBeEnabled()
  await sheet(page).getByRole('button', { name: 'Close' }).click()

  await pass(page, 10 * MIN)
  await expect(card(page, 'Check Potatoes')).toContainText('7:00 left')
  await card(page, 'Check Potatoes').getByRole('button', { name: 'Done, Potatoes' }).click()
  await expect(card(page, 'Potatoes')).toContainText('Held after the check')
  await card(page, 'Potatoes').getByRole('button', { name: 'Continue Potatoes' }).click()
  await expect(card(page, 'Potatoes').getByRole('timer')).toHaveText(clockNear('7:00'))
})

test("an alert in the cook's own words is shown and said as written, for any kind of alert", async ({ page }) => {
  await page.getByRole('button', { name: 'Add a flip or stir alert to Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^Halfway/ })
    .click()
  await sheet(page).getByRole('button', { name: 'Your own' }).click()
  const box = sheet(page).getByRole('textbox', { name: 'Your reminder' })
  await expect(box).toBeFocused()
  await expect(sheet(page).getByRole('button', { name: 'Done' })).toBeDisabled()
  await page.keyboard.type('take them out to rest under foil')
  await page.keyboard.press('Enter')
  const mine = sheet(page).getByRole('button', { name: 'Your own: Take them out to rest under foil' })
  await expect(mine).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet(page).getByRole('button', { name: 'Flip', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await sheet(page).getByRole('button', { name: 'Set alert' }).click()
  await expect(card(page, 'Potatoes')).toContainText(
    new RegExp(`In ${around('10:00')} · Take them out to rest under foil`),
  )

  // The words are there to change, and carry over to another kind of alert.
  await page.getByRole('button', { name: 'Change alerts for Potatoes' }).click()
  await sheet(page)
    .getByRole('button', { name: /^Every/ })
    .click()
  await mine.click()
  await expect(box).toHaveValue('Take them out to rest under foil')
  await sheet(page).getByRole('button', { name: 'Close' }).click()

  await pass(page, 10 * MIN)
  const headline = page.getByRole('heading', { name: 'Potatoes Take them out to rest under foil' })
  await expect(headline).toBeVisible()
  expect(await headline.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1) // none of it cut off
  await expect(page.locator('.sr-only[role="alert"]')).toHaveText('Potatoes: Take them out to rest under foil')
  await page.getByRole('button', { name: 'Done, Potatoes' }).click()
  await expect(card(page, 'Potatoes')).toContainText('Clock held')
})
