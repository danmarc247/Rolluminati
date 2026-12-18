import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { leaderboardKey } from '../src/campaign'
import { createGame } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const dialog = '#panel[open]'
const reverseCast = [3, 0] as const
const defaultCast = [0, 3] as const

async function seedDuel(page: Page, day: boolean, cast: typeof reverseCast | typeof defaultCast) {
  const state = createGame([defaultTray, defaultTray], () => 0.99)
  await page.addInitScript(
    ({ preferences, key, saved, ranks }) => {
      localStorage.setItem('rolluminati.1', JSON.stringify(preferences))
      localStorage.setItem(key, JSON.stringify(saved))
      localStorage.setItem(
        ranks,
        JSON.stringify([
          { id: 'alice', name: 'Alice', score: 1240, date: '2026-01-03T11:00:00Z' },
          { id: 'leon', name: 'Léon', score: 980, date: '2026-01-03T10:00:00Z' },
        ]),
      )
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        this.muted = true
        return play.call(this)
      }
      const connect = AudioNode.prototype.connect
      Object.defineProperty(AudioNode.prototype, 'connect', {
        value(this: AudioNode, destination: AudioNode | AudioParam, ...args: number[]) {
          if (destination === this.context.destination) {
            const silence = this.context.createGain()
            silence.gain.value = 0
            Reflect.apply(connect, silence, [destination])
            return Reflect.apply(connect, this, [silence, ...args])
          }
          return Reflect.apply(connect, this, [destination, ...args])
        },
      })
    },
    {
      preferences: {
        tray: defaultTray,
        difficulty: 'easy',
        animal: cast[0],
        opponent: cast[1],
        music: false,
        ambience: false,
        effects: false,
        reduce: false,
        cover: day ? 'vitrail' : 'nocturne',
        field: day ? 'glass' : 'eclipse',
        wins: 0,
        losses: 0,
        inventory: [],
      },
      key: soloSaveKey,
      saved: { state, cast, level: 'easy' },
      ranks: leaderboardKey,
    },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toHaveText('Resume duel')
  if (day) {
    await page.locator('#eclipse').click()
    await expect(page.locator('.cover')).toHaveAttribute('data-resting-plate', 'day')
  }
  await page.evaluate(() => document.fonts.ready)
}

async function capture(page: Page, name: string) {
  if (!process.env.ROLLUMINATI_FINISH_CAPTURES) return
  const directory = (page.viewportSize()?.width ?? 0) < 500 ? 'details' : 'finish-desktop'
  await page.evaluate(async () => {
    const active = document.querySelector('#panel[open] article')?.getAnimations({ subtree: true }) ?? []
    await Promise.allSettled(
      active
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map((animation) => animation.finished),
    )
  })
  await page.screenshot({ path: `.cache/${directory}/${name}.png`, animations: 'allow' })
}

async function checkPortraits(actors: Locator, cast: typeof reverseCast | typeof defaultCast) {
  for (const [side, animal] of cast.entries()) {
    const portraits = actors.nth(side).locator('.portrait')
    const visibleId = portraits.first()
    await expect(visibleId).toHaveAttribute('data-animal', String(animal))
    const expected = cast === reverseCast ? '-1 1' : 'none'
    for (const portrait of await portraits.all()) await expect(portrait).toHaveCSS('scale', expected)
  }
}

async function plaque(button: Locator, name: string) {
  await expect(button).toHaveAccessibleName(name)
  await expect(button).toHaveClass(/minor-enamel/)
  const geometry = await button.evaluate((element) => {
    const text = document.createRange()
    text.selectNodeContents(element)
    const ink = text.getBoundingClientRect()
    const frame = element.getBoundingClientRect()
    return {
      left: ink.left - frame.left,
      right: frame.right - ink.right,
      height: frame.height,
      image: getComputedStyle(element, '::before').backgroundImage,
    }
  })
  expect(geometry.image).toContain('/art/gauge.webp')
  expect(geometry.height).toBeGreaterThanOrEqual(44)
  expect(Math.min(geometry.left, geometry.right)).toBeGreaterThanOrEqual(5)
}

for (const day of [false, true]) {
  const theme = day ? 'day' : 'night'
  const cast = day ? defaultCast : reverseCast
  test(`${theme} saved portraits face inward and secondary controls retain brass plaques`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await seedDuel(page, day, cast)
    await page.locator('#solo').click()
    await expect(page.locator(`${dialog} #heading`)).toHaveText('A duel awaits')
    await checkPortraits(page.locator('.saved-actor'), cast)
    await plaque(page.locator('#new'), 'New duel')
    await capture(page, `${theme}-saved`)

    await page.locator('#continue').click()
    await expect(page.locator('.board')).toBeVisible()
    await checkPortraits(page.locator('.board .fighter'), cast)
    if (process.env.ROLLUMINATI_FINISH_CAPTURES) await expect(page.locator('#curtain')).toBeHidden()
    await capture(page, `${theme}-table`)
    await page.keyboard.press('Escape')
    await expect(page.locator(`${dialog} #heading`)).toHaveText('Duel paused')
    await plaque(page.locator('#save-exit'), 'Save & exit')
    await capture(page, `${theme}-pause`)
    await page.locator('#save-exit').click()

    await page.locator('#solo').click()
    await page.locator('#new').click()
    await page.locator('#mode').click()
    await page.locator('#exhibition').click()
    await page.locator('#edit-dice').click()
    await plaque(page.locator('#reset'), 'Reset tray')
    await plaque(page.locator('#shuffle'), 'Shuffle')
    await capture(page, `${theme}-tray`)
    await page.locator('#close').click()
    await page.locator('#edit-items').click()
    await plaque(page.locator('#random-items'), 'Random items')
    await capture(page, `${theme}-items`)
    await page.locator('#close').click()
    await page.locator('#mode').click()
    await plaque(page.locator('#leaderboard'), 'Leaderboard')
    await capture(page, `${theme}-mode`)
    await page.locator('#leaderboard').click()
    await expect(page.locator(`${dialog} #heading`)).toHaveText('Leaderboard')
    await expect(page.locator('.score-book .scores li').first()).toHaveText(/Alice\s*1240/)
    await capture(page, `${theme}-leaderboard`)
  })

  test(`${theme} cover retains the frame and opaque fox lid through a blink`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await seedDuel(page, day, cast)
    await expect(page.locator('#sound')).toHaveAccessibleName('Play music')
    const cover = page.locator('.cover')
    const eye = cover
      .locator(
        day ? '.day-print .muzzle .living-eye:visible' : '.muzzle .living-eye:not(.day-print *):visible',
      )
      .first()
    await expect(eye).toBeVisible()
    const ink = await page.locator('#sound .stroke').evaluate((element) => getComputedStyle(element).clipPath)
    expect(ink).toContain('179%')
    const frame = await cover.evaluate((element) => {
      const border = getComputedStyle(element, '::after')
      const box = element.getBoundingClientRect()
      return {
        content: border.content,
        bottom: box.bottom,
        edge: border.bottom,
        width: border.borderBottomWidth,
        fill: border.borderImageSource,
      }
    })
    expect(frame.bottom).toBeCloseTo(page.viewportSize()!.height, 0)
    const { width, height } = page.viewportSize()!
    if (width > height && width / height <= 1.62) {
      expect(frame.content).toBe('none')
    } else {
      expect(frame.content).not.toBe('none')
      expect(frame.edge).toBe(width > height ? '2px' : '1px')
      expect(frame.width).toBe('2px')
      expect(frame.fill).toContain('linear-gradient')
    }

    const lid = (phase: number) =>
      eye.evaluate((element, phase) => {
        const animations = element.getAnimations({ subtree: true })
        const blink = animations.find(
          (animation) => animation instanceof CSSAnimation && animation.animationName === 'blink',
        )
        if (!blink || !blink.effect) throw new Error('fox lid animation unavailable')
        blink.pause()
        blink.currentTime = Number(blink.effect.getTiming().duration) * phase
        return getComputedStyle(element, '::before').translate
      }, phase)
    expect(await lid(0.2)).toContain('-81%')
    await capture(page, `${theme}-cover-open`)
    expect(await lid(0.273)).toContain('7%')
    await capture(page, `${theme}-cover-blink`)
    await page.locator('#sound').click()
    await expect(page.locator('#sound')).toHaveAccessibleName('Mute music')
    await expect(page.locator('#sound .stroke')).toHaveCSS('clip-path', 'polygon(0px 0px, 29% 0px, 0px 29%)')
  })
}

test('Blaireau fits both role plaques and every selected name stays on a single line', async ({
  page,
}) => {
  test.setTimeout(75_000)
  await page.addInitScript(
    (tray) =>
      localStorage.setItem(
        'rolluminati.1',
        JSON.stringify({
          tray,
          difficulty: 'easy',
          animal: 3,
          opponent: 3,
          music: false,
          ambience: false,
          effects: false,
          reduce: true,
          cover: 'nocturne',
          field: 'eclipse',
          wins: 0,
          losses: 0,
          inventory: [],
        }),
      ),
    defaultTray,
  )
  await page.goto('/')
  await page.locator('#solo').click()
  await page.locator('#mode').click()
  await page.locator('#exhibition').click()
  await expect(page.locator('#opponent')).toContainText('Blaireau')
  await expect(page.locator('#animal')).toContainText('Blaireau')
  await page.evaluate(() => document.fonts.ready)
  for (const theme of ['night', 'day']) {
    if (theme === 'day') await page.locator('#cast-sky').click()
    for (const [width, height] of [
      [320, 568],
      [350, 640],
      [351, 640],
      [360, 740],
      [375, 667],
      [393, 852],
      [390, 844],
      [430, 932],
      [568, 320],
      [600, 500],
      [840, 555],
      [1024, 768],
      [1366, 850],
    ]) {
      await page.setViewportSize({ width, height })
      for (const side of ['animal', 'opponent']) {
        await page.locator('#' + side).click()
        const labels = page.locator('.cast .animal strong, .roles button')
        await expect(labels).toHaveCount(6)
        const bad = await labels.evaluateAll((elements) =>
          elements.flatMap((element) => {
            const label = document.createRange()
            label.selectNodeContents(element.lastChild!)
            const ink = label.getBoundingClientRect()
            const button = element.closest('button')!.getBoundingClientRect()
            const role = element.querySelector('span')?.getBoundingClientRect()
            const style = getComputedStyle(element)
            const inset = role && (role.left < button.left + parseFloat(style.paddingLeft) - 1 ||
              ink.right > button.right - parseFloat(style.paddingRight) + 1 ||
              role.right + 2 > ink.left || role.top < button.top || role.bottom > button.bottom)
            const lines = [...label.getClientRects()].filter((rect) => rect.width > 0)
            if (
              inset || lines.length !== 1 ||
              ink.left < button.left - 1 ||
              ink.right > button.right + 1 ||
              ink.top < button.top - 1 ||
              ink.bottom > button.bottom + 1
            ) {
              return [
                {
                  name: element.textContent,
                  lines: lines.length,
                  role: role?.toJSON(),
                  ink: ink.toJSON(),
                  button: button.toJSON(),
                },
              ]
            }
            return []
          }),
        )
        expect.soft(bad, `${theme} ${width}×${height} choosing ${side}`).toEqual([])
      }
    }
  }
})

test('cast names settle independently and respect reduced motion', async ({page}) => {
  await page.setViewportSize({width: 375, height: 667})
  await seedDuel(page, false, defaultCast)
  await page.locator('#solo').click()
  await page.locator('#new').click()
  await expect(page.locator('.casting')).toBeVisible()
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await expect(page.locator('html')).not.toHaveClass(/still/)
  const result = await page.evaluate(() => {
    const mine = document.querySelector('#animal b')!
    const rival = document.querySelector('#opponent b')!
    const cards = document.querySelectorAll<HTMLButtonElement>('.cast .animal')
    const motions = () => mine.getAnimations().filter(animation => animation.id === 'cast-name')
    cards[2].click()
    const first = motions()[0]
    cards[2].click()
    const stayed = first && first === motions()[0]
    cards[3].click()
    return {
      stayed, name: mine.textContent, count: motions().length, previous: first?.playState,
      opponent: rival === document.querySelector('#opponent b') && !rival.getAnimations().length,
    }
  })
  expect(result).toEqual({stayed:true, name:'Blaireau', count:1, previous:'idle', opponent:true})
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('html')).toHaveClass(/still/)
  await page.locator('.cast .animal').first().click()
  await expect(page.locator('#animal b')).toHaveText('Renard')
  expect(await page.locator('#animal b').evaluate(node => node.getAnimations().length)).toBe(0)
})
