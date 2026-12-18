import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { soloSaveKey } from '../src/snapshot'

const panel = (page: Page) => page.locator('#panel')
const heading = (page: Page) => panel(page).getByRole('heading')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('home music can be muted by keyboard and settings expose credits and a track skip', async ({ page }) => {
  const music = page.locator('#sound')
  await expect(music).toHaveAccessibleName('Mute music')
  await music.press('Space')
  await expect(music).toHaveAccessibleName('Play music')
  await page.locator('#settings').press('Enter')
  await expect(heading(page)).toHaveText('Settings')
  const musicSetting = panel(page).getByRole('switch', { name: 'Music', exact: true })
  await expect(musicSetting).toHaveAttribute('aria-checked', 'false')
  await musicSetting.click()
  await expect(musicSetting).toHaveAttribute('aria-checked', 'true')

  const reduced = panel(page).getByRole('switch', { name: 'Reduced motion' })
  await expect(reduced).toHaveAttribute('aria-checked', 'true')
  await reduced.click()
  await expect(reduced).toHaveAttribute('aria-checked', 'false')
  await reduced.click()
  await expect(reduced).toHaveAttribute('aria-checked', 'true')

  await Promise.all([
    page.waitForRequest((request) => /\/audio\/nocturne\.(ogg|mp3)(?:$|\?)/.test(request.url())),
    page.locator('#next-track').click(),
  ])
  await page.locator('#credits').click()
  await expect(heading(page)).toHaveText('The credits')
  await expect(panel(page).locator('dl')).toContainText(/Original idea\s*Dillon/)
  const credit = panel(page).locator('dl > div').filter({ hasText: 'Yelling at the machines' })
  await expect(credit.locator('dd')).toHaveText('Coalbucket')
  await expect(panel(page).locator('dd')).toHaveText(['Dillon', 'Dillon', 'Dillon', 'Dillon', 'Coalbucket', 'Dillon'])
  await expect(panel(page).getByText('The fox has requested a recount.', { exact: true })).toBeVisible()
  await expect(panel(page).getByRole('link', { name: 'All music, sources and licences' })).toHaveAttribute(
    'href',
    '/credits.txt',
  )
  await expect(panel(page)).toContainText('Kenney')
  await expect(panel(page)).toContainText('CC0')
  await expect(panel(page).getByRole('link', { name: /Salamander Grand Piano/ })).toHaveAttribute(
    'href',
    /github/,
  )
  await expect(panel(page).getByRole('link', { name: 'CC BY 3.0', exact: true })).toHaveAttribute(
    'href',
    /creativecommons/,
  )
  await page.locator('#return').click()
  await expect(heading(page)).toHaveText('Settings')
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(music).toHaveAccessibleName('Mute music')
})

test('the Atelier navigates five covers with arrow keys and exposes portrait expressions', async ({
  page,
}) => {
  await page.locator('#art').press('Enter')
  await expect(page.getByRole('heading', { name: 'The Atelier' })).toBeFocused()
  const plate = page.locator('.atelier-plate')
  const counter = page.locator('.atelier-page')
  const next = page.getByRole('button', { name: 'Next cover' })
  await expect(plate).toHaveText('The Raven’s Nocturne')
  await expect(counter).toHaveText(/\d+\s*\/\s*5/)
  const firstPosition = await counter.innerText()
  const visited = new Set([await plate.innerText()])
  for (let i = 0; i < 4; i++) {
    const previous = await plate.innerText()
    await next.press('ArrowRight')
    // The title belongs to the displayed print until its replacement decodes.
    await expect(plate).not.toHaveText(previous)
    const title = await plate.innerText()
    expect(visited.has(title)).toBe(false)
    visited.add(title)
  }
  await next.click()
  await expect(counter).toHaveText(firstPosition)
  await expect(plate).toHaveText('The Raven’s Nocturne')

  const portrait = page.locator('.atelier-portrait').first()
  await expect(portrait).toHaveAccessibleName(/idle/i)
  for (const pose of ['thoughtful', 'smug', 'maniacal', 'startled', 'frustrated']) {
    await portrait.press('Enter')
    await expect(portrait).toHaveAccessibleName(new RegExp(pose, 'i'))
  }
  await portrait.press('Space')
  await expect(portrait).toHaveAccessibleName(/hurt/i)
  await page.keyboard.press('Escape')
  await expect(page.locator('.cover')).toBeVisible()
})

test('keyboard casting switches roles and allows an independent Exhibition mirror choice', async ({
  page,
}) => {
  const cast = page.locator('.casting')
  await page.locator('#solo').press('Enter')
  await expect(cast).toBeVisible()
  await expect(page.locator('#cast-title')).toBeFocused()
  await expect(panel(page)).toBeHidden()

  await page.locator('#mode').press('Enter')
  await page.locator('#exhibition').press('Enter')
  const duelist = cast.locator('#animal')
  const rival = cast.locator('#opponent')
  const cards = cast.locator('.animal')
  const playerCard = cards.nth(0)
  const rivalCard = cards.nth(1)
  const playerName = await playerCard.locator('strong').innerText()
  await expect(duelist).toHaveAttribute('aria-pressed', 'true')
  await expect(playerCard).toHaveAttribute('aria-pressed', 'true')

  await rival.press('Space')
  await expect(page.locator('#cast-title')).toHaveText('Choose your rival')
  await expect(rival).toHaveAttribute('aria-pressed', 'true')
  await expect(rivalCard).toHaveAttribute('aria-pressed', 'true')
  await playerCard.press('Enter')
  await expect(rival).toContainText(playerName)
  await expect(duelist).toContainText(playerName)
  await expect(playerCard).toHaveAttribute('aria-pressed', 'true')

  await duelist.press('Space')
  await rivalCard.press('Enter')
  const rivalName = await rivalCard.locator('strong').innerText()
  await expect(duelist).toContainText(rivalName)
  await expect(rival).toContainText(playerName)
  await playerCard.press('Enter')

  await cast.locator('#back-home').press('Enter')
  await expect(page.locator('.cover')).toBeVisible()
  await page.reload()
  await page.locator('#solo').press('Enter')
  await page.locator('#mode').press('Enter')
  await page.locator('#exhibition').press('Enter')
  await expect(duelist).toContainText(playerName)
  await expect(rival).toContainText(playerName)
  await page.keyboard.press('Escape')
  await expect(cast).toHaveCount(0)
  await expect(page.locator('#solo')).toBeVisible()
})

test('the settings difficulty slider exposes all three levels and persists Hard into casting', async ({
  page,
}) => {
  await page.locator('#settings').press('Enter')
  const difficulty = panel(page).locator('#cpu-difficulty')
  await expect(difficulty).toHaveRole('slider')
  await expect(difficulty).toHaveAttribute('min', '0')
  await expect(difficulty).toHaveAttribute('max', '2')
  await expect(difficulty).toHaveValue('1')
  await difficulty.press('End')
  await expect(difficulty).toHaveValue('2')
  await page.locator('#done').press('Enter')
  await page.reload()
  await page.locator('#settings').press('Enter')
  await expect(difficulty).toHaveValue('2')
  await page.locator('#done').press('Enter')
  await page.locator('#solo').press('Enter')
  const selected = page.locator('.casting [data-level="hard"]')
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
})

test('ambience can be switched independently of music and effects and survives reload', async ({ page }) => {
  await page.locator('#settings').press('Enter')
  const ambience = panel(page).getByRole('switch', { name: 'Ambience', exact: true })
  const music = panel(page).getByRole('switch', { name: 'Music', exact: true })
  const effects = panel(page).getByRole('switch', { name: 'Sound effects' })
  await expect(ambience).toHaveAttribute('aria-checked', 'true')
  await ambience.press('Space')
  await expect(ambience).toHaveAttribute('aria-checked', 'false')
  await expect(music).toHaveAttribute('aria-checked', 'true')
  await expect(effects).toHaveAttribute('aria-checked', 'true')
  await page.locator('#done').press('Enter')
  await page.reload()
  await page.locator('#settings').press('Enter')
  await expect(ambience).toHaveAttribute('aria-checked', 'false')
  await ambience.press('Enter')
  await expect(ambience).toHaveAttribute('aria-checked', 'true')
})

test('dice drafts can be canceled and reset, and deselecting an item frees a slot', async ({ page }) => {
  await page.locator('#solo').click()
  await page.locator('#mode').click()
  await page.locator('#exhibition').click()
  const dice = page.locator('#edit-dice')
  const slots = page.locator('.edit-grid button')
  await dice.click()
  const defaults = await slots.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
  await slots.last().press('Enter')
  await expect(slots.last()).toBeFocused()
  await expect(page.locator('#slot-label')).toContainText('Slot 8')
  await page.locator('[data-pick="electric"]').click()
  await expect(slots.last()).toHaveAccessibleName('Slot 8, electric')
  await expect(slots.first()).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await dice.click()
  expect(await slots.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))).toEqual(
    defaults,
  )
  await page.locator('[data-pick="fire"]').click()
  await expect(slots.first()).toHaveAccessibleName('Slot 1, fire')
  await page.locator('#reset').click()
  expect(await slots.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))).toEqual(
    defaults,
  )
  await page.locator('#save').click()

  await page.locator('#edit-items').click()
  const potion = page.locator('[data-item="potion"]')
  const charm = page.locator('[data-item="charm"]')
  const voidDie = page.locator('[data-item="void"]')
  const feather = page.locator('[data-item="feather"]')
  await expect(feather).toContainText(/revive.*10 HP/i)
  await expect(voidDie).toContainText(/clear.*dice/i)
  await expect(charm).toHaveAttribute('aria-pressed', 'true')
  await charm.click()
  await expect(potion).toHaveAttribute('aria-pressed', 'true')
  await potion.click()
  await voidDie.click()
  await charm.click()
  await expect(feather).toBeDisabled()
  await voidDie.click()
  await expect(voidDie).toHaveAttribute('aria-pressed', 'false')
  await expect(feather).toBeEnabled()
  await feather.click()
  await page.locator('#save').click()
  await expect(page.locator('#edit-items')).toContainText(/charm.*feather/)
})

test('tutorial resets on dismissal and a practice bust can lead directly to setup', async ({ page }) => {
  const learn = page.locator('#learn')
  const next = page.locator('#tutorial-next')
  await learn.click()
  await page.locator('.tutorial-tray button').last().click()
  await expect(next).toBeFocused()
  await next.press('Enter')
  await expect(heading(page)).toHaveText('Counter an element')
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await learn.click()
  await expect(heading(page)).toHaveText('How to win')
  await expect(page.locator('.tutorial-tray button:enabled')).toHaveCount(8)

  await page.locator('.tutorial-tray button').first().click()
  await next.click()
  await page.locator('#tutorial-fire').press('Enter')
  await expect(page.getByRole('button', { name: 'Throw Fire again' })).toBeFocused()
  await page.locator('#tutorial-fire').press('Enter')
  await next.click()
  await page.locator('#tutorial-wait').click()
  await next.click()
  await page.locator('#tutorial-gem').click()
  await next.click()
  await page.locator('#tutorial-stake').click()
  await page.locator('#tutorial-roll').click()
  await page.locator('#tutorial-roll').click()
  await expect(panel(page).locator('#practice-roller')).toHaveText('Raven · 10')
  await expect(panel(page).getByRole('status')).toContainText(/busted.*hit 10 exactly.*stole.*neither duelist lost HP/i)
  await next.click()
  await page.locator('#tutorial-potion').click()
  await page.locator('#tutorial-play').click()
  await expect(page.locator('#cast-title')).toHaveText('Choose your duelist')
  await expect(panel(page)).toBeHidden()
  await expect(page.locator('#begin')).toBeEnabled()
})

test('room join validates the form, reports a missing room, and offers a retry', async ({ page }) => {
  await page.locator('#duel').click()
  const code = panel(page).getByRole('textbox', { name: 'Room code' })
  const join = panel(page).getByRole('button', { name: 'Join room' })
  await code.fill('A!')
  await expect(code).toHaveJSProperty('value', 'A!')
  await join.click()
  expect(await code.evaluate((input) => (input as HTMLInputElement).validity.valid)).toBe(false)
  await expect(heading(page)).toHaveText('Private duel')

  // O passes form validation but is excluded from all generated room codes.
  await code.fill('oooooo')
  await code.press('Enter')
  await expect(heading(page)).toHaveText('Room closed')
  await expect(page.locator('#reason')).toHaveText('Room code was not found.')
  await page.locator('#retry').click()
  await expect(code).toBeEmpty()
  await expect(page.locator('#create')).toBeEnabled()
})

test('a waiting room can copy its code and closing the room invalidates it', async ({ page, context }) => {
  await page.locator('#duel').click()
  await page.locator('#create').click()
  const code = await page.locator('#room-code').innerText()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(value: string) {
          document.body.dataset.clipboard = value
        },
      },
    })
  })
  await page.locator('#copy').click()
  await expect(page.locator('#copy')).toHaveText('Copied')
  await expect(page.locator('body')).toHaveAttribute('data-clipboard', code)
  await page.locator('#close').click()
  await expect(heading(page)).toHaveText('Private duel')

  const guest = await context.newPage()
  await guest.goto('/')
  await guest.locator('#duel').click()
  const roomCode = panel(guest).getByRole('textbox', { name: 'Room code' })
  await roomCode.fill(code)
  await roomCode.press('Enter')
  await expect(panel(guest).getByRole('heading')).toHaveText('Room closed')
  await expect(guest.locator('#reason')).toContainText(/not found|host left/i)
})

test('a solo duel keeps advancing through theme changes', async ({ page }) => {
  await page.locator('#solo').click()
  await page.locator('#begin').click()
  const clock = page.locator('#clock')
  const light = page.locator('#light')
  await expect(page.locator('.board button.slot').first()).toBeEnabled({ timeout: 8000 })
  const oldClock = await clock.innerText()
  const oldLightLabel = await light.getAttribute('aria-label')
  await light.click()
  await expect(page.locator('html')).toHaveClass(/\bdaylight\b/)
  await expect(clock).not.toHaveText(oldClock)
  await light.click()
  await expect(page.locator('html')).not.toHaveClass(/\bdaylight\b/)
  await expect(light).toHaveAttribute('aria-label', oldLightLabel ?? 'Switch to day')
})

test('solo settings keep the duel paused and cancellation preserves it until abandonment', async ({
  page,
}) => {
  await page.locator('#solo').click()
  await page.locator('#begin').click()
  const clock = page.locator('#clock')
  await expect(page.locator('.board button.slot').first()).toBeEnabled({ timeout: 8000 })
  await page.keyboard.press('Escape')
  await expect(heading(page)).toHaveText('Duel paused')
  const pausedTime = await clock.innerText()
  await page.locator('#options').click()
  await expect(heading(page)).toHaveText('Settings')
  await panel(page).getByRole('switch', { name: 'Sound effects' }).click()
  await page.locator('#done').click()
  await expect(heading(page)).toHaveText('Duel paused')
  await expect(clock).toHaveText(pausedTime)
  await page.locator('#discard').click()
  await expect(heading(page)).toHaveText('Abandon duel?')
  await page.locator('#cancel').click()
  await expect(heading(page)).toHaveText('Duel paused')
  await expect(clock).toHaveText(pausedTime)

  await page.locator('#save-exit').click()
  await page.locator('#solo').click()
  await page.locator('#new').click()
  await expect(page.locator('#begin')).toContainText('Replace saved duel')
  await page.keyboard.press('Escape')
  await expect(page.locator('#solo')).toHaveText('Resume duel')
  await page.locator('#solo').click()
  await page.locator('#continue').click()
  await page.locator('#table-menu').click()
  await page.locator('#discard').click()
  await page.locator('#abandon').click()
  await expect(page.locator('.board')).toHaveCount(0)
  await expect(page.locator('#solo')).toHaveText('Play vs CPU')
  await page.reload()
  await expect(page.locator('#solo')).toHaveText('Play vs CPU')
})

test('an incomplete saved duel falls back to normal casting', async ({ page }) => {
  await page.evaluate((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        level: 'hard',
        cast: [0, 1],
        state: { phase: 'play', round: 1, elapsed: 0 },
      }),
    )
  }, soloSaveKey)
  await page.reload()
  const solo = page.getByRole('button', { name: 'Play vs CPU' })
  await expect(solo).toBeVisible()
  await solo.press('Enter')
  await expect(page.locator('.casting')).toBeVisible()
  await expect(panel(page)).toBeHidden()
  await expect(page.locator('#begin')).toBeEnabled()
})
