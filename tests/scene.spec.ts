import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

declare global {
  interface Window {
    sceneCalls: number
    commitScene: () => void
  }
}

async function begin(page: Page) {
  await page.locator('#solo').press('Enter')
  await expect(page.locator('.casting')).toBeVisible()
  await page.locator('#begin').press('Enter')
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
}

test('scene fades keep save and exit, quick pause, and continue responsive', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('/')
  await begin(page)
  const pause = page.locator('#pause')
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#panel')).toBeHidden()
  const board = page.locator('.board')
  const repeating = () => board.evaluate(node => node.getAnimations({subtree:true})
    .filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
    .map(a => (a as CSSAnimation).animationName))
  await expect.poll(repeating).toEqual([])
  await expect(board.locator('.portrait[data-moving]')).toHaveCount(0)
  const frozen = await page.locator('#clock').innerText()
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#clock')).not.toHaveText(frozen)
  await expect.poll(repeating).toContain('prism')
  await expect(board.locator('.portrait[data-moving]')).toHaveCount(2)
  await page.keyboard.press('Escape')
  const panel = page.locator('#panel')
  await expect(panel.getByRole('heading', { name: 'Duel paused' })).toBeFocused()

  const stopped = await page.locator('#clock').innerText()
  await page.locator('#options').press('Enter')
  await page.locator('#settings-rules').press('Enter')
  await expect.poll(repeating).toEqual([])
  await expect(page.locator('#clock')).toHaveText(stopped)
  await page.locator('#close').press('Enter')
  await page.locator('#done').press('Enter')
  await page.locator('#save-exit').press('Enter')
  await expect(page.locator('.board')).toHaveCount(0)
  await expect(panel).not.toHaveAttribute('open', '')
  await expect(page.locator('#solo')).toHaveText('Resume duel')
  await page.locator('#solo').press('Enter')
  await expect(panel.getByRole('heading', { name: 'A duel awaits' })).toBeFocused()
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.casting')).toHaveCount(0)
  await expect(panel).toBeHidden()
})

test('dialog replacement keeps native focus and closing releases the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  const dialog = page.locator('#panel')
  await expect(dialog.getByRole('heading', { name: 'Settings' })).toBeFocused()
  await page.getByRole('button', { name: 'Music & credits' }).press('Enter')
  await expect(dialog.getByRole('heading', { name: 'The credits' })).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await page.locator('#return').press('Enter')
  await expect(dialog.locator('#credits')).toBeFocused()
  await page.locator('#done').press('Enter')
  await expect(dialog).not.toHaveAttribute('open', '')
  await page.locator('#learn').click()
  await expect(dialog.getByRole('heading', { name: 'How to win' })).toBeFocused()
})

test('a duplicate action during capture only mounts one scene', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    window.sceneCalls = 0
    Object.defineProperty(document, 'startViewTransition', {
      value: (draw: () => void) => {
        window.sceneCalls++
        const done = new Promise<void>((resolve) => {
          window.commitScene = () => {
            draw()
            resolve()
          }
        })
        return { ready: done, updateCallbackDone: done, finished: done, skipTransition() {} }
      },
    })
  })
  await page.goto('/')
  await page.locator('#solo').evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })
  expect(await page.evaluate(() => window.sceneCalls)).toBe(1)
  await page.evaluate(() => window.commitScene())
  await expect(page.locator('.casting')).toHaveCount(1)
  await expect(page.locator('.cover')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/scene-transitioning/)
})

for (const mode of ['unavailable', 'throws', 'reduced'] as const) {
  test(`scene navigation stays live with View Transitions ${mode}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference' })
    await page.addInitScript((mode) => {
      window.sceneCalls = 0
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        value:
          mode === 'unavailable'
            ? undefined
            : () => {
                window.sceneCalls++
                throw new DOMException('Cannot capture a scene', 'InvalidStateError')
              },
      })
    }, mode)
    await page.route('**/audio/**', (route) => route.abort())
    await page.goto('/')
    await page.locator('#art').press('Enter')
    await expect(page.getByRole('heading', { name: 'The Atelier' })).toBeFocused()
    await page.locator('.atelier-back').press('Enter')
    await expect(page.locator('.cover')).toHaveCount(1)
    await page.locator('#solo').press('Enter')
    await expect(page.locator('#cast-title')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('.cover')).toHaveCount(1)
    await expect(page.locator('html')).not.toHaveClass(/scene-transitioning/)
    expect(await page.evaluate(() => window.sceneCalls)).toBe(mode === 'throws' ? 4 : 0)
  })
}

for (const reduced of [false, true]) {
  test(`dialog entrance, replacement, return and dismissal obey motion preference (${reduced ? 'still' : 'animated'})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await page.route('**/audio/**', (route) => route.abort())
    await page.goto('/')
    await page.locator('#settings').waitFor()
    const result = await page.evaluate(async () => {
      const panel = document.querySelector<HTMLDialogElement>('#panel')!
      const snapshot = () => {
        const old = document.querySelector<HTMLElement>('[data-panel-curtain]')
        const opacityFrames = (element: HTMLElement | null) =>
          element?.getAnimations().some((animation) => {
            const effect = animation.effect as KeyframeEffect
            const frames = effect.getKeyframes()
            return frames.length > 1 && frames[0].opacity !== frames.at(-1)?.opacity
          }) ?? false
        return {
          focused: document.activeElement?.id,
          dialogs: document.querySelectorAll('dialog[open]').length,
          headings: document.querySelectorAll('#heading').length,
          entering: panel.open && opacityFrames(panel),
          outgoing:
            !!old &&
            old.inert &&
            old.ariaHidden === 'true' &&
            getComputedStyle(old).pointerEvents === 'none' &&
            opacityFrames(old),
          copies: document.querySelectorAll('[data-panel-curtain]').length,
        }
      }
      const show = (id: string) => {
        document.querySelector<HTMLButtonElement>('#' + id)!.click()
        return snapshot()
      }
      const enter = show('settings')
      const next = show('credits')
      const back = show('return')
      const close = show('done')
      return { enter, next, back, close }
    })
    for (const [step, state] of Object.entries(result)) {
      expect(state.dialogs, step).toBe(step === 'close' ? 0 : 1)
      expect(state.headings, step).toBe(1)
      expect(state.entering, step).toBe(!reduced && step !== 'close')
      expect(state.outgoing, step).toBe(!reduced && step !== 'enter')
      expect(state.copies, step).toBe(Number(state.outgoing))
      if (step !== 'close') expect(state.focused).toBe(step === 'back' ? 'credits' : 'heading')
    }
    await expect(page.locator('[data-panel-curtain]')).toHaveCount(0)
    await page.locator('#learn').click()
    await expect(page.getByRole('heading', { name: 'How to win' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('#panel')).toBeHidden()
    await expect(page.locator('[data-panel-curtain]')).toHaveCount(0)
  })
}
