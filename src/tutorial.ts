import { cycle, fleuron, icon, portrait, tile } from './art'
import { act, advance, createGame, scores } from './engine'
import { sound } from './sound'
import { defaultTray, segmentDuration, standardRollDuration } from './types'
import type { Element, Item, Reward, Side, State } from './types'
import { get, on, panel, popup, write } from './ui'
import './tutorial.css'

const titles = ['Throw a die', 'Counter an element', 'Claim a gem', 'Play the wager', 'Use an item']
const low = () => 0
const six = () => 0.9
const five = () => 0.7
const fresh = () => createGame([defaultTray, defaultTray], low)
const prizes: Record<Item, string> = {
  potion: 'Potion',
  void: 'Void Die',
  charm: 'Charm',
  feather: 'Feather',
}

const button = (id: string, label: string, primary = true, disabled = false) =>
  `<button id="tutorial-${id}" type="button" class="action${primary ? ' primary' : ''}"${disabled ? ' disabled' : ''}>${label}</button>`

const pipPositions = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]

function die(element: Element, value: number, emptyLabel = 'No active die') {
  const shape = pipPositions[value]
    .map((position) => `<i style="grid-area:${Math.ceil(position / 3)} / ${((position - 1) % 3) + 1}"></i>`)
    .join('')
  const label = value ? `${element} die showing ${value}` : emptyLabel
  return `<span class="tutorial-die ${element}" role="img" aria-label="${label}">${value ? icon(element) : ''}${shape}</span>`
}

function duel(player: string, opponent: string) {
  return `<div class="tutorial-duel">
    <div class="tutorial-duelist">${portrait(0)}<span>You</span><div class="tutorial-line">${player}</div></div>
    ${icon('swap')}
    <div class="tutorial-duelist">${portrait(1)}<span>Raven</span><div class="tutorial-line">${opponent}</div></div>
  </div>`
}

function jewelTrail(id: string, size: number, label: string) {
  return `<div id="${id}" class="tutorial-jewels" role="progressbar"
    aria-label="${label}" aria-valuemin="0" aria-valuemax="${size}" aria-valuenow="0">
    ${'<i aria-hidden="true"></i>'.repeat(size)}</div>`
}

function lightJewels(track: HTMLElement, value: number, description: string) {
  const max = Number(track.getAttribute('aria-valuemax'))
  track.setAttribute('aria-valuenow', String(Math.min(value, max)))
  track.setAttribute('aria-valuetext', description)
  track.toggleAttribute('data-over', value > max)
  for (const [index, jewel] of [...track.children].entries()) jewel.toggleAttribute('data-lit', index < value)
}

function throwWells(rolls: number[] = []) {
  return Array.from({ length: 3 }, (_, slot) => die('generic', rolls[slot] ?? 0, 'Unused roll')).join('')
}

export function tutorial(back: () => void, play: () => void): void {
  let lesson = 0
  let timer: number | undefined
  let game: State = fresh()

  function stopTimer() {
    window.clearInterval(timer)
    timer = undefined
  }

  function exit() {
    stopTimer()
    back()
  }

  function render(html: string) {
    popup(
      titles[lesson],
      `<div class="tutorial">${html}${fleuron}</div>`,
      exit,
      `Tutorial · ${lesson + 1} of ${titles.length}`,
    )
  }

  function result(message: string, controls: string, focus: string) {
    const note = get('.tutorial-result', panel)
    write(note, message)
    note.classList.add('settled')
    const actions = get('.tutorial-actions', panel)
    actions.innerHTML = controls
    get(`#tutorial-${focus}`, actions).focus()
  }

  function next() {
    on(
      '#tutorial-next',
      () => {
        lesson++
        game = fresh()
        renderLesson()
      },
      panel,
    )
  }

  function throwPractice(side: Side, slot: number, rng: () => number): boolean {
    if (!act(game, side, { type: 'throw', slot }, rng)) return false
    // Let the real queue and contact rules settle before showing the worked example.
    advance(game, standardRollDuration, rng)
    return true
  }

  function throwLesson() {
    render(`<p>You start each round with eight dice. Choose one to roll. Throws wait their turn, and each slot can be used once per round.</p>
      <div class="tutorial-tray" role="group" aria-label="Practice tray">
        ${defaultTray.map((element, slot) => `<button type="button" data-slot="${slot}" aria-label="Throw ${element} die ${slot + 1}">${tile(element)}</button>`).join('')}
      </div>
      <p class="tutorial-result" role="status">The zone starts neutral. Choose a die.</p>
      <div class="tutorial-actions"></div>`)
    for (const [slot, element] of defaultTray.entries()) {
      on(
        `button[data-slot="${slot}"]`,
        () => {
          if (!throwPractice(0, slot, low)) return
          sound.cue('throw')
          const selected = get<HTMLButtonElement>(`button[data-slot="${slot}"]`, panel)
          selected.innerHTML = die(element, scores(game)[0])
          selected.setAttribute('aria-label', `${element} rolled ${scores(game)[0]}, slot spent`)
          selected.classList.add('spent')
          for (const option of panel.querySelectorAll<HTMLButtonElement>('button[data-slot]'))
            option.disabled = true
          result(
            'You rolled 1 and took control. The die stays active for 10 seconds. Your slot returns next round.',
            button('next', 'Next lesson'),
            'next',
          )
          next()
        },
        panel,
      )
    }
  }

  function counterLesson() {
    game.trays[1][0] = 'generic'
    throwPractice(1, 0, five)
    throwPractice(1, 2, () => 0.2)
    const active = (side: Side) =>
      game.dice.filter((piece) => piece.side === side).map((piece) => die(piece.element, piece.value)).join('')
    render(`<p>Fire takes one pip from Grass on contact, even if Fire rolls a 1. Generic adds to your total, but it can’t counter or be countered.</p>
      ${duel(die('generic', 0), active(1))}
      <div class="tutorial-cycle">${cycle()}</div>
      <p class="tutorial-result" role="status">Raven has a Grass die showing 2.</p>
      <div class="tutorial-actions">${button('fire', `${icon('fire')} Throw Fire`)}</div>`)
    function throwFire(slot: number) {
      if (!throwPractice(0, slot, low)) return
      sound.cue('throw')
      sound.cue('counter')
      get('.tutorial-duel', panel).outerHTML = duel(active(0), active(1))
      if (slot === 1) {
        result(
          'Fire rolled 1. Grass fell from 2 to 1. Matching Fire dice can reach through the chain.',
          button('fire', `${icon('fire')} Throw Fire again`),
          'fire',
        )
        on('#tutorial-fire', () => throwFire(5), panel)
        return
      }
      result(
        'The Fire chain took the last pip. Grass disappeared at 0. Generic stayed at 5.',
        button('next', 'Next lesson'),
        'next',
      )
      next()
    }
    on('#tutorial-fire', () => throwFire(1), panel)
  }

  function placeFirstGem(reward: Reward) {
    const index = game.gems.findIndex((gem) => gem.reward === reward)
    const first = game.gems[0]
    game.gems[0] = game.gems[index]
    game.gems[index] = first
  }

  function gemLesson() {
    placeFirstGem('grant-generic')
    render(`<p>Each second, the higher active total earns a control point. Ties earn none. The leader after 10 seconds claims the gem. Six gems make a round.</p>
      <div class="tutorial-gem">
        <span class="tutorial-sigil">${icon('grant-generic')}</span>
        <span>Generic die</span>
        ${jewelTrail('tutorial-control', 10, 'Time in control')}
      </div>
      <p class="tutorial-result" role="status">The clock starts neutral. Throw to take the lead.</p>
      <div class="tutorial-actions">${button('gem', 'Throw and start clock')}</div>`)
    on(
      '#tutorial-gem',
      () => {
        const start = get<HTMLButtonElement>('#tutorial-gem', panel)
        start.disabled = true
        act(game, 0, { type: 'throw', slot: 0 }, six)
        sound.cue('throw')
        const progress = get('#tutorial-control', panel)
        write(get('.tutorial-result', panel), 'A jewel lights each second your dice lead.')
        timer = window.setInterval(() => {
          if (!panel.open || !progress.isConnected) return stopTimer()
          advance(game, 1000, six)
          const controlled = game.gems[0].control[0]
          lightJewels(progress, controlled, `${controlled} of ten seconds in control`)
          if (game.segment !== 1) return
          stopTimer()
          sound.cue('gem')
          sound.accent('grant', 0.6)
          const timing = controlled === 10 ? 'all 10 seconds' : `${controlled} of 10 seconds`
          result(
            `You controlled ${timing}, dealt ${game.gems[0].damage} damage and gained a Generic die.`,
            `<p class="tutorial-rewards">More control earns a higher grade. A tie with control on both sides damages both. Other gems grant healing, a random die, a counter die, or a wager.</p>${button('next', 'Next lesson')}`,
            'next',
          )
          next()
        }, 240)
      },
      panel,
    )
  }

  function wagerLesson() {
    placeFirstGem('wager')
    act(game, 0, { type: 'throw', slot: 0 }, six)
    // Resolve the opening roll with a six, then set the offer target to ten.
    advance(game, standardRollDuration, six)
    advance(game, segmentDuration - game.elapsed, () => 0.4)
    const offer = game.wager!
    const target = offer.target
    const before = [...game.hp]
    render(`<p>Take the Safe Strike to deal ${offer.damage} damage without a prize. If you wager, use up to three rolls to reach exactly ${target}.</p>
      <div class="tutorial-wager">
        ${jewelTrail('tutorial-target', target, 'Wager total')}
        <div class="tutorial-throw-wells" role="group" aria-label="Practice rolls">${throwWells()}</div>
      </div>
      <p class="tutorial-result" role="status">Win the wager to deal ${offer.damage} damage and claim a ${prizes[offer.prize]}.</p>
      <div class="tutorial-actions">${button('stake', 'Stake')}${button('cash', 'Safe Strike', false)}</div>`)

    function finish(message: string) {
      result(message, button('next', 'Next lesson'), 'next')
      next()
    }

    on(
      '#tutorial-cash',
      () => {
        if (!act(game, 0, { type: 'cash-out' }, low)) return
        sound.accent('pass', 0.68)
        finish(`Your safe strike dealt ${before[1] - game.hp[1]} damage. No prize.`)
      },
      panel,
    )
    on(
      '#tutorial-stake',
      () => {
        if (!act(game, 0, { type: 'wager' }, low)) return
        result(
          'Roll to start. If you hold below the target, Raven can try to beat your total without going over.',
          button('roll', 'Roll') + button('hold', 'Hold', false, true),
          'roll',
        )
        on(
          '#tutorial-roll',
          () => {
            const count = game.wager!.rolls.length
            const value = count === 0 ? 6 : 5
            const rolls = [...game.wager!.rolls, value]
            const total = rolls.reduce((sum, roll) => sum + roll, 0)
            if (!act(game, 0, { type: 'roll' }, count === 0 ? six : five)) return
            sound.cue('throw', 0.7)
            lightJewels(get('#tutorial-target', panel), total, `${total} rolled, target ${target}`)
            get('.tutorial-throw-wells', panel).innerHTML = throwWells(rolls)
            if (total > target) {
              sound.accent('bust', 0.74)
              finish(
                `Your second roll went over the target. You busted and lost ${before[0] - game.hp[0]} HP.`,
              )
              return
            }
            write(
              get('.tutorial-result', panel),
              `You rolled ${value}. Hold to bank it, or try another roll.`,
            )
            get<HTMLButtonElement>('#tutorial-hold', panel).disabled = false
          },
          panel,
        )
        on(
          '#tutorial-hold',
          () => {
            if (!act(game, 0, { type: 'hold' }, low)) return
            const bank = game.wager!.bank
            act(game, 1, { type: 'roll' }, () => 0.5)
            act(game, 1, { type: 'roll' }, () => 0.35)
            sound.accent('stolen', 0.72)
            finish(`You banked your ${bank}. Raven rolled 7 and stole the stake. No prize changed hands.`)
          },
          panel,
        )
      },
      panel,
    )
  }

  function itemLesson() {
    game = createGame([defaultTray, defaultTray], low, [['potion'], []])
    game.hp[0] = 70
    render(`<p>Some wagers award an item. Use your items during combat. A Feather revives you automatically.</p>
      <dl class="tutorial-items">
        <div><dt>Potion</dt><dd>Restore up to 20 HP.</dd></div>
      <div><dt>Void</dt><dd>Queue a die that clears both sides of the board.</dd></div>
        <div><dt>Charm</dt><dd>Your next three throws roll at least 3.</dd></div>
        <div><dt>Feather</dt><dd>Revive at 10 HP after a knockout.</dd></div>
      </dl>
      <p class="tutorial-result" role="status">You have 70 HP. Try a Potion.</p>
      <div class="tutorial-actions">${button('potion', `${icon('heal')} Use Potion`)}</div>`)
    on(
      '#tutorial-potion',
      () => {
        act(game, 0, { type: 'use', slot: 0 }, low)
        sound.cue('heal')
        result(
          `You restored 20 HP. You now have ${game.hp[0]} HP.`,
          button('play', 'Set up a match') + button('menu', 'Main menu', false),
          'play',
        )
        on('#tutorial-play', play, panel)
        on('#tutorial-menu', exit, panel)
      },
      panel,
    )
  }

  function renderLesson() {
    const lessons = [throwLesson, counterLesson, gemLesson, wagerLesson, itemLesson]
    lessons[lesson]()
  }

  renderLesson()
}
