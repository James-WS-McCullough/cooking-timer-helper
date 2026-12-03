import { expect, test } from '@playwright/test'
import { seed, startTimer } from './helpers'

// Something to watch while cooking. The embed itself is stubbed: no network, no video.
test.beforeEach(async ({ page }) => {
  await page
    .context()
    .route(/youtube\.com\/embed|player\.twitch\.tv/, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>stub</title><p>video</p>' }),
    )
})

test('a YouTube link from Settings puts the video on screen, with the cards still usable; ✕ takes it away', async ({
  page,
}) => {
  await page.goto('/')
  await startTimer(page, 'Rice', 10)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Watch while you cook/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Watch while you cook' })
  const link = sheet.getByRole('textbox', { name: 'Link' })
  await link.fill('https://vimeo.com/1')
  await expect(sheet.getByRole('alert')).toContainText('Only YouTube and Twitch')
  await link.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1s')
  await sheet.getByRole('button', { name: 'Watch · YouTube · from 0:01' }).click()
  await expect(sheet).toBeHidden()

  const video = page.getByRole('region', { name: 'Watching: YouTube · from 0:01' })
  await expect(video).toBeVisible()
  await expect(video.locator('iframe')).toHaveAttribute(
    'src',
    'https://www.youtube.com/embed/dQw4w9WgXcQ?playsinline=1&rel=0&start=1', // the link's t=1s
  )
  await page.getByRole('button', { name: '30 seconds more for Rice' }).click() // the cards are still there to use
  await video.getByRole('button', { name: 'Stop watching' }).click()
  await expect(video).toBeHidden()

  // The link is remembered, and offered back next time.
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Watch while you cook/ }).click()
  await sheet.getByRole('button', { name: 'Last time: YouTube · from 0:01' }).click()
  await expect(page.getByRole('region', { name: 'Watching: YouTube · from 0:01' })).toBeVisible()
})

test('a Twitch channel from the start screen, and the site tells Twitch who is embedding', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Watch while you cook' }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: 'Link' }).fill('twitch.tv/somestreamer')
  await page.getByRole('button', { name: 'Watch · Twitch · somestreamer' }).click()
  const video = page.getByRole('region', { name: 'Watching: Twitch · somestreamer' })
  await expect(video.locator('iframe')).toHaveAttribute(
    'src',
    /player\.twitch\.tv\/\?channel=somestreamer&parent=localhost&autoplay=false/,
  )
  await expect(page.getByRole('button', { name: 'New timer' })).toBeVisible() // the start screen carries on beneath
})

test('on a wide screen the video sits beside the cards, not over them', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 })
  await seed(page, { timers: [{ name: 'Rice', minutes: 10 }] })
  await page.addInitScript(() => localStorage.setItem('sizzle:watch', 'https://youtu.be/dQw4w9WgXcQ'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Watch while you cook/ }).click()
  await page.getByRole('button', { name: 'Last time: YouTube' }).click()
  const video = await page.getByRole('region', { name: /Watching/ }).boundingBox()
  const card = await page.locator('.card').first().boundingBox()
  expect(video && card && card.x >= video.x + video.width).toBe(true)
})

/** Where something is on screen; fails the test if it isn't. */
async function box(l: import('@playwright/test').Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('not on screen')
  return b
}

test('on a phone the video sits in the lower third above the dock, and stays (still playing) on a recipe page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await seed(page, {
    timers: [
      { name: 'Rice', minutes: 10 },
      { name: 'Peas', minutes: 4 },
    ],
  })
  await page.addInitScript(() => localStorage.setItem('sizzle:watch', 'https://youtu.be/dQw4w9WgXcQ'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Watch while you cook/ }).click()
  await page.getByRole('button', { name: 'Last time: YouTube' }).click()
  const video = page.getByRole('region', { name: /Watching/ })
  await video.locator('iframe').evaluate((f) => f.setAttribute('data-same', 'yes')) // a reload would lose this

  const v = await box(video)
  expect(v.y).toBeGreaterThan(667 / 3) // the lower part of the screen
  const newTimer = await box(page.getByRole('button', { name: 'New timer' }))
  expect(newTimer.y).toBeGreaterThanOrEqual(v.y + v.height) // the dock is below it…
  const pauseAll = await box(page.getByRole('button', { name: 'Pause all' }))
  expect(pauseAll.y + pauseAll.height).toBeLessThanOrEqual(v.y) // …Pause all above it
  await page.getByRole('button', { name: '30 seconds more for Rice' }).click() // the cards are still there to use

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Recipes/ }).click()
  await expect(page.getByRole('heading', { name: 'Recipes', level: 1 })).toBeVisible()
  await expect(video.locator('iframe[data-same]')).toBeVisible() // the very same player, not a new one
  const onPage = await box(video)
  expect(onPage.y + onPage.height).toBeGreaterThan(600) // at the bottom: no dock under a page
  await page.getByRole('button', { name: '+ New recipe' }).click() // the page is still there to use around it
  await expect(page.getByRole('textbox', { name: 'Recipe name' })).toBeVisible()

  await page.getByRole('button', { name: 'Back' }).click()
  await expect(video.locator('iframe[data-same]')).toBeVisible()
  await expect(page.getByRole('button', { name: '30 seconds more for Rice' })).toBeVisible()
})

test('on a wide screen a recipe page sits beside the video, which stays in the lower left', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 })
  await page.addInitScript(() => localStorage.setItem('sizzle:watch', 'https://youtu.be/dQw4w9WgXcQ'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Watch while you cook' }).click()
  await page.getByRole('button', { name: 'Last time: YouTube' }).click()
  const video = page.getByRole('region', { name: /Watching/ })
  await video.locator('iframe').evaluate((f) => f.setAttribute('data-same', 'yes'))
  await page.getByRole('button', { name: 'Recipes' }).click()
  await expect(video.locator('iframe[data-same]')).toBeVisible()
  const v = await box(video)
  expect(v.x).toBeLessThan(100)
  expect(v.y + v.height).toBeGreaterThan(650)
  const heading = await box(page.getByRole('heading', { name: 'Recipes', level: 1 }))
  expect(heading.x).toBeGreaterThanOrEqual(v.x + v.width)
})
