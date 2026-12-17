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

function die(element: Element, value: number) {
  return `<span class="tutorial-die">${tile(element)}<b>${value}</b></span>`
}

function duel(player: string, opponent: string) {
  return `<div class="tutorial-duel">
    <div class="tutorial-duelist">${portrait(0)}<span>You</span>${player}</div>
    <div class="tutorial-duelist">${portrait(1)}<span>Raven</span>${opponent}</div>
  </div>`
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
      `<div class="tutorial">
      ${html}${fleuron}
    </div>`,
      exit,
      `Tutorial · ${lesson + 1} of ${titles.length}`,
    )
  }

  function result(message: string, controls: string, focus: string) {
    write(get('.tutorial-result', panel), message)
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
    render(`<p>Start each round with eight dice. A throw spends its slot and queues a roll of 1–6. Only one die rolls at a time.</p>
      <div class="tutorial-tray" role="group" aria-label="Practice tray">
        ${defaultTray.map((element, slot) => `<button type="button" data-slot="${slot}" aria-label="Throw ${element} die ${slot + 1}">${tile(element)}</button>`).join('')}
      </div>
      <p class="tutorial-result" role="status">Pick a die to throw.</p>
      <div class="tutorial-actions"></div>`)
    for (const [slot, element] of defaultTray.entries()) {
      on(
        `button[data-slot="${slot}"]`,
        () => {
          if (!throwPractice(0, slot, five)) return
          sound.cue('throw')
          const selected = get<HTMLButtonElement>(`button[data-slot="${slot}"]`, panel)
          selected.innerHTML = die(element, scores(game)[0])
          selected.setAttribute('aria-label', `${element} rolled ${scores(game)[0]}, slot spent`)
          selected.classList.add('spent')
          for (const option of panel.querySelectorAll<HTMLButtonElement>('button[data-slot]'))
            option.disabled = true
          result(
            `You rolled ${scores(game)[0]}. The die counts for ten seconds. Its slot stays spent when the die expires.`,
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
    throwPractice(1, 1, five)
    render(`<p>Elemental attacks happen at the contact edge. Water beats Fire. A chain of matching dice can reach the rival at its far end.</p>
      ${duel('<b>0</b>', die('fire', scores(game)[1]))}
      <div class="tutorial-cycle">${cycle()}</div>
      <p class="tutorial-result" role="status">A Generic die is immune to counters and breaks chains.</p>
      <div class="tutorial-actions">${button('water', `${icon('water')} Throw Water`)}</div>`)
    on(
      '#tutorial-water',
      () => {
        const before = scores(game)[1]
        if (!throwPractice(0, 0, five)) return
        sound.cue('throw')
        sound.cue('counter')
        get('.tutorial-duel', panel).outerHTML = duel(
          die('water', scores(game)[0]),
          die('fire', scores(game)[1]),
        )
        result(
          `Raven’s Fire drops from ${before} to ${scores(game)[1]}. A favorable contact removes one pip.`,
          button('next', 'Next lesson'),
          'next',
        )
        next()
      },
      panel,
    )
  }

  function placeFirstGem(reward: Reward) {
    const index = game.gems.findIndex((gem) => gem.reward === reward)
    const first = game.gems[0]
    game.gems[0] = game.gems[index]
    game.gems[index] = first
  }

  function gemLesson() {
    placeFirstGem('grant-generic')
    render(`<p>Each second, the higher active total earns one point of control. The player ahead after ten seconds claims the gem. After six gems, a new round clears the board and refills both trays.</p>
      <div class="tutorial-gem">
        <span class="tutorial-sigil">${icon('grant-generic')}</span>
        <span>Generic die</span>
      </div>
      <div class="tutorial-time"><progress aria-label="Time in control" max="10" value="0"></progress><span>0 / 10 s</span></div>
      <p class="tutorial-result" role="status">Throw before the practice clock starts.</p>
      <div class="tutorial-actions">${button('gem', 'Throw and start clock')}</div>`)
    on(
      '#tutorial-gem',
      () => {
        const start = get<HTMLButtonElement>('#tutorial-gem', panel)
        start.disabled = true
        act(game, 0, { type: 'throw', slot: 0 }, six)
        sound.cue('throw')
        const progress = get<HTMLProgressElement>('.tutorial-time progress', panel)
        write(
          get('.tutorial-result', panel),
          'Watch how often your dice lead when the clock samples the board.',
        )
        timer = window.setInterval(() => {
          if (!panel.open || !progress.isConnected) return stopTimer()
          advance(game, 1000, six)
          const controlled = game.gems[0].control[0]
          progress.value = controlled
          write(get('.tutorial-time span', panel), `${controlled} / 10 s`)
          if (game.segment !== 1) return
          stopTimer()
          sound.cue('gem')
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
    render(`<p>Cash out to continue safely, or stake the gem’s damage and an item. Roll up to three dice to hit the target exactly.</p>
      <div class="tutorial-wager">
        <span>Target <b>${target}</b></span>
        <span>Total <b class="tutorial-total">0</b></span>
        <span>Rolls <b class="tutorial-roll-count">0 / 3</b></span>
      </div>
      <p class="tutorial-result" role="status">On the table: ${offer.damage} damage and a ${prizes[offer.prize]}.</p>
      <div class="tutorial-actions">${button('stake', 'Stake')}${button('cash', 'Cash out', false)}</div>`)

    function finish(message: string) {
      result(message, button('next', 'Next lesson'), 'next')
      next()
    }

    on(
      '#tutorial-cash',
      () => {
        if (act(game, 0, { type: 'cash-out' }, low))
          finish('You cashed out. No damage or item changes hands.')
      },
      panel,
    )
    on(
      '#tutorial-stake',
      () => {
        if (!act(game, 0, { type: 'wager' }, low)) return
        result(
          'Roll to start. Holding below the target lets Raven try to beat your bank without going over.',
          button('roll', 'Roll') + button('hold', 'Hold', false, true),
          'roll',
        )
        on(
          '#tutorial-roll',
          () => {
            const count = game.wager!.rolls.length
            const value = count === 0 ? 6 : 5
            const total = game.wager!.rolls.reduce((sum, roll) => sum + roll, value)
            if (!act(game, 0, { type: 'roll' }, count === 0 ? six : five)) return
            sound.cue('wager')
            write(get('.tutorial-roll-count', panel), `${count + 1} / 3`)
            write(get('.tutorial-total', panel), String(total))
            if (total > target) {
              finish(`You rolled 6 + 5 and busted. You lost ${before[0] - game.hp[0]} HP and the stake.`)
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
            sound.cue('wager')
            finish(
              `You banked your ${bank}. Raven rolled 7 and stole the stake. No damage or item was awarded.`,
            )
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
