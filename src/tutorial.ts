import { lastDiePractice } from './last-die'
import { guardTraySwipes, trayTrack } from './tray-touch'
import { pipFace, fleuron, icon, portrait, rewardName, tile } from './art'
import { act, advance, beats, createGame, potionHealing, scores } from './engine'
import { gemOwner } from './recap'
import { rulebook } from './rulebook'
import { motionReduced } from './preferences'
import { sound } from './sound'
import { defaultTray, elements, segmentDuration, standardRollDuration } from './types'
import type { Die, Element, Item, Reward, Side, State } from './types'
import { get, on, panel, popup, write } from './ui'
import './item-controls.css'
import './tutorial.css'

const titles = [
  'How to win',
  'Counter an element',
  'When to wait',
  'Claim a gem',
  'Play the wager',
  'Use an item',
]
const low = () => 0
const six = () => 0.9
const five = () => 0.7
const fresh = () => createGame([defaultTray, defaultTray], low)
const prizes: Record<Item, string> = {
  potion: 'Healing Potion',
  void: 'Void Die',
  charm: 'Lucky Charm',
  feather: 'Revive Feather',
}

const button = (id: string, label: string, primary = true, disabled = false) =>
  `<button id="tutorial-${id}" type="button" class="action${primary ? ' primary' : ''}"${disabled ? ' disabled' : ''}>${label}</button>`

function die(element: Element, value: number, emptyLabel = 'No active die') {
  const label = value ? `${element} die showing ${value}` : emptyLabel
  return `<span class="tutorial-die ${element}" role="img" aria-label="${label}">${value ? icon(element) : ''}${pipFace(value)}</span>`
}

const contactArrow = `<span class="lesson-contact" aria-hidden="true">
  <svg viewBox="0 0 32 14" fill="currentColor">
    <path d="M1 7 6 5.5 22 6Q20 4 20 1Q25 5 31 7Q25 9 20 13Q20 10 22 8L6 8.5Z"/>
  </svg>
</span>`

function duel(player: string, opponent: string, bridge = icon('swap')) {
  return `<div class="tutorial-duel">
    <div class="tutorial-duelist">${portrait(0)}<span>You</span><div class="tutorial-line">${player}</div></div>
    ${bridge}
    <div class="tutorial-duelist">${portrait(1)}<span>Raven</span><div class="tutorial-line">${opponent}</div></div>
  </div>`
}

function signalContact(arrow: HTMLElement, keep: boolean) {
  if (!motionReduced()) {
    arrow.getAnimations().forEach(animation => animation.cancel())
    arrow.animate([
      { transform: 'translateX(-3px)', opacity: .6 },
      { transform: 'translateX(3px)', opacity: 1, offset: .48 },
      { transform: 'translateX(0)', opacity: keep ? 1 : 0 },
    ], { duration: 420, easing: 'ease-in-out', id: 'lesson-strike' })
  }
}

function losePip(grass: HTMLElement, value: number) {
  grass.ariaLabel = 'grass die showing ' + value
  const pips = grass.querySelectorAll('i')
  // Two loses its upper left pip. Six loses the middle left pip.
  // In both cases its opposite moves into the vacant centre.
  const lost = pips[value === 1 ? 0 : 2]
  const kept = pips[value === 1 ? 1 : 3]
  kept.style.gridArea = '2 / 2'
  if (motionReduced()) lost.remove()
  else {
    const lift = lost.animate([
      { opacity: 1, transform: 'none' },
      { opacity: 1, transform: 'translateY(-25%) scale(1.15)', offset: .3 },
      { opacity: 0, transform: 'translateY(-180%) scale(.55)' },
    ], { id: 'lesson-pip-loss', delay: 120, duration: 360, easing: 'ease-in-out', fill: 'both' })
    lift.finished.then(() => lost.remove(), () => lost.remove())
    // Start in the original cell without measuring the layout.
    const cell = 'calc(100% / var(--pip-fraction))'
    kept.animate([{ transform: `translate(${cell}, ${value === 1 ? cell : '0px'})` }, { transform: 'none' }],
      { id: 'lesson-pip-center', delay: 165, duration: 340, easing: 'ease-in-out', fill: 'backwards' })
  }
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
  let cancelLesson: (() => void) | undefined
  let game: State = fresh()

  function stopTimer() {
    cancelLesson?.()
    cancelLesson = undefined
  }

  // A phone interruption should never skip a roll. On return, leave the
  // current pose visible for a full beat before the next change.
  function runLesson(anchor: HTMLElement, delay: number, step: () => void) {
    stopTimer()
    let timer: number | undefined
    const tick = () => {
      if (!panel.open || !anchor.isConnected) return stopTimer()
      if (!document.hidden) step()
    }
    const sync = () => {
      window.clearInterval(timer)
      if (!document.hidden) timer = window.setInterval(tick, delay)
    }
    cancelLesson = () => {
      document.removeEventListener('visibilitychange', sync)
      window.clearInterval(timer)
    }
    document.addEventListener('visibilitychange', sync)
    sync()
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

  function enableRules() {
    on('#rulebook', () => {
      // Preserve the actual tray, listeners and result while the rulebook is open.
      const current = get('.tutorial', panel)
      rulebook(() => {
        popup(titles[lesson], '<div class="tutorial"></div>', exit, `Tutorial · ${lesson + 1} of ${titles.length}`)
        get('.tutorial', panel).replaceWith(current)
        get('#rulebook', panel).focus()
      })
    }, panel)
  }

  function result(message: string, controls: string, focus: string) {
    const note = get('.tutorial-result', panel)
    write(note, message)
    if (!motionReduced()) {
      for (const effect of note.getAnimations()) if (effect.id === 'lesson-ink') effect.cancel()
      note.animate([{ opacity: .48, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
        { id: 'lesson-ink', duration: 410, easing: 'ease-out' })
    }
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
    render(`<p>Win by bringing your rival to zero HP. Control the zone longer to win gems and deal damage.</p>
      <div class="practice-field">
        <div class="practice-reserve" role="img" aria-label="CPU has eight dice left">
          <span>CPU · 8 left</span>${game.trays[1].map(tile).join('')}
        </div>
        <div class="practice-lane rival"><b>CPU</b><span>No dice in play</span></div>
        <div class="practice-lane local"><b>You</b><span class="practice-roll">No dice in play</span></div>
      </div>
      <div class="practice-hand"><div class="tutorial-tray" role="group" aria-label="Practice tray">
        ${defaultTray.map((element, slot) => `<button type="button" data-slot="${slot}" aria-label="Throw ${element} die ${slot + 1}">${tile(element)}</button>`).join('')}
      </div><div class="tray-track" hidden aria-hidden="true"><i></i></div></div>
      <p class="tutorial-result" role="status">The zone starts neutral. Compare the CPU’s dice above with yours below. <span class="practice-swipe">Swipe to see more. </span>Tap any die to throw.</p>
      <div class="tutorial-actions">${button('sort', 'Sort dice', false)}</div>`)
    const sort = get('#tutorial-sort', panel)
    const reserve = get('.practice-reserve', panel)
    const hand = get('.tutorial-tray', panel)
    guardTraySwipes(hand)
    const trace = trayTrack(hand, get('.tray-track', panel))
    const resize = new ResizeObserver(trace)
    resize.observe(hand)
    hand.addEventListener('scroll', trace, {passive:true})
    cancelLesson = () => {
      resize.disconnect()
      hand.removeEventListener('scroll', trace)
    }
    const theirs = [...reserve.querySelectorAll('.tile')]
    const mine = [...hand.querySelectorAll('button')]
    let sorted = false
    sort.setAttribute('aria-pressed', 'false')
    on('#tutorial-sort', () => {
      sorted = !sorted
      sort.setAttribute('aria-pressed', String(sorted))
      sort.textContent = sorted ? 'Original' : 'Sort dice'
      // Keep the original buttons and engine slots paired through every reorder.
      const order = defaultTray.map((_, slot) => slot)
      if (sorted) order.sort((a, b) => elements.indexOf(defaultTray[a]) - elements.indexOf(defaultTray[b]))
      hand.scrollLeft = 0
      reserve.append(...order.map(slot => theirs[slot]))
      hand.append(...order.map((slot, position) => {
        mine[slot].ariaLabel = `Throw ${defaultTray[slot]} die ${position + 1}`
        return mine[slot]
      }))
      write(get('.tutorial-result', panel), sorted
        ? 'Both hands now group matching elements. Tap any die below to take control.'
        : 'Back in the original order. Tap any die below to take control.')
      if (!motionReduced()) {
        for (const [index, slot] of order.entries()) {
          for (const face of [theirs[slot], get('.tile', mine[slot])]) {
            for (const effect of face.getAnimations()) if (effect.id === 'lesson-sort') effect.cancel()
            face.animate([{ translate: '0 2px', opacity: .68 }, { translate: '0 0', opacity: 1 }],
              { id: 'lesson-sort', duration: 230, delay: index * 16, easing: 'ease-out', fill: 'backwards' })
          }
        }
      }
    }, panel)
    for (const [slot, element] of defaultTray.entries()) {
      on(
        `button[data-slot="${slot}"]`,
        () => {
          if (!throwPractice(0, slot, low)) return
          sound.cue('throw')
          const selected = get<HTMLButtonElement>(`button[data-slot="${slot}"]`, panel)
          const roll = get('.practice-roll', panel)
          roll.innerHTML = die(element, scores(game)[0]) + '<strong>You control the zone</strong>'
          get('.practice-field', panel).classList.add('claimed')
          selected.setAttribute('aria-label', `${element} rolled ${scores(game)[0]}, slot spent`)
          selected.classList.add('spent')
          for (const option of panel.querySelectorAll<HTMLButtonElement>('button[data-slot]'))
            option.disabled = true
          result(
            'You rolled 1 and took control. Your die lasts 10 seconds. You have seven left for this round.',
            button('next', 'Next lesson'),
            'next',
          )
          if (!motionReduced()) {
            const from = selected.getBoundingClientRect()
            const landed = get('.tutorial-die', roll)
            const to = landed.getBoundingClientRect()
            const dx = from.left + from.width / 2 - to.left - to.width / 2
            const dy = from.top + from.height / 2 - to.top - to.height / 2
            landed.animate([
              { transform: `translate(${dx}px,${dy}px) rotate(-105deg) scale(.8)`, opacity: .35 },
              { transform: `translate(${dx * .24}px,-6px) rotate(-16deg) scale(1.09)`, offset: .7 },
              { transform: 'none', opacity: 1 },
            ], { id: 'practice-throw', duration: 540, easing: 'cubic-bezier(.22,.63,.36,1)' })
          }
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
      game.dice
        .filter((piece) => piece.side === side)
        .map((piece) => die(piece.element, piece.value))
        .join('')
    const key = elements.filter(element => element !== 'generic')
    render(`<p>Fire takes one pip from Grass even if you roll a 1. A silver Generic die blocks contact.</p>
      ${duel(die('generic', 0), active(1), contactArrow)}
      <div class="counter-key" role="group" aria-label="Find a counter">
        <span>Tap a rival die to find its counter</span>
        ${key.map(e => `<button type="button" aria-label="Counter ${e}">${tile(e)}<small>${e}</small></button>`).join('')}
        <strong aria-live="polite" aria-atomic="true"></strong>
      </div>
      <p class="tutorial-result" role="status">Your Fire targets the glowing Grass die. The silver 5 stays safe.</p>
      <div class="tutorial-actions">${button('fire', `${icon('fire')} Throw Fire`)}</div>`)
    const choices = [...panel.querySelectorAll<HTMLButtonElement>('.counter-key button')]
    const showPair = (target: typeof key[number]) => {
      const source = key.find(e => beats(e, target))!
      choices.forEach((choice, i) => {
        choice.setAttribute('aria-pressed', String(key[i] === target))
        choice.classList.toggle('answer', key[i] === source)
      })
      const title = (e: string) => e[0].toUpperCase() + e.slice(1)
      const response = get('.counter-key strong', panel)
      if (response.dataset.target === target) return
      response.dataset.target = target
      response.innerHTML = `<span aria-hidden="true">${tile(source)}</span>Your ${title(source)} counters their ${title(target)}<span aria-hidden="true">${tile(target)}</span>`
      if (!motionReduced()) {
        response.querySelectorAll('span > .tile').forEach((seal, i) => {
          seal.animate([{ opacity: .5, translate: i ? '3px 0' : '-3px 0' }, { opacity: 1, translate: '0 0' }],
            { duration: 300, delay: i * 90, easing: 'ease-out', fill: 'backwards' })
        })
      }
    }
    choices.forEach((choice, i) => choice.onclick = () => showPair(key[i]))
    showPair('grass')
    function throwFire(slot: number) {
      showPair('grass')
      if (!throwPractice(0, slot, low)) return
      sound.cue('throw', .7)
      sound.cue('counter', slot === 1 ? .65 : .8)
      // Keep the portraits and unaffected dice in place across both taps.
      const [mine, theirs] = panel.querySelectorAll<HTMLElement>('.tutorial-line')
      const grass = get('.grass', theirs)
      const arrow = get('.lesson-contact', panel)
      signalContact(arrow, slot === 1)
      if (slot !== 1) arrow.style.opacity = '0'
      if (slot === 1) mine.replaceChildren()
      mine.insertAdjacentHTML('beforeend', die('fire', game.dice.at(-1)!.value))
      const remaining = game.dice.find(piece => piece.element === 'grass')
      if (remaining) {
        losePip(grass, remaining.value)
      } else if (motionReduced()) grass.remove()
      else {
        // On a rapid second tap the pip motion continues under the die fade.
        grass.removeAttribute('role')
        grass.removeAttribute('aria-label')
        grass.setAttribute('aria-hidden', 'true')
        const fade = grass.animate([
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(.72) translateY(-4px)' },
        ], { delay: 120, duration: 310, easing: 'ease-in-out', fill: 'forwards' })
        // Recenter the survivor as its neighbour fades, without a layout jump.
        const survivor = get('.generic', theirs)
        const shift = (grass.offsetLeft - survivor.offsetLeft) / 2
        survivor.animate([{ transform: 'none' }, { transform: 'translateX('+shift+'px)' }],
          { delay: 120, duration: 310, easing: 'ease-in-out' })
        fade.finished.then(() => grass.remove(), () => grass.remove())
      }
      if (slot === 1) {
        result(
          'Grass fell from 2 to 1. A second Fire can reach past your first to take the last pip.',
          button('fire', `${icon('fire')} Throw Fire again`),
          'fire',
        )
        on('#tutorial-fire', () => throwFire(5), panel)
        return
      }
      const [you, raven] = scores(game)
      result(
        `Grass disappeared at 0. Fire cannot weaken the silver 5. Raven still leads ${raven} to ${you}.`,
        button('next', 'Next lesson') + button('swap', 'Swap order', false),
        'next',
      )
      next()
      on('#tutorial-swap', () => {
        showPair('grass')
        game = fresh()
        game.trays[1][0] = 'generic'
        throwPractice(1, 2, () => .2)
        throwPractice(1, 0, five)
        write(get('.tutorial > p', panel), 'Same dice, different order. Raven threw Grass first and the silver Generic die last.')
        mine.innerHTML = die('generic', 0)
        theirs.innerHTML = active(1)
        arrow.getAnimations().forEach(animation => animation.cancel())
        arrow.classList.add('shielded')
        arrow.style.opacity = '1'
        if (!motionReduced()) {
          theirs.animate([{ opacity: .4, translate: '4px 0' }, { opacity: 1, translate: '0 0' }],
            { duration: 360, easing: 'ease-out' })
        }
        result('The silver 5 now stands between Fire and Grass. Can Fire reach past it?',
          button('fire', icon('fire') + ' Throw Fire'), 'fire')
        on('#tutorial-fire', () => {
          showPair('grass')
          if (!throwPractice(0, 1, low)) return
          sound.cue('throw', .7)
          mine.innerHTML = active(0)
          const block = get('.generic', theirs)
          if (!motionReduced()) {
            arrow.animate([{ translate: '0 0' }, { translate: '3px 0', offset: .4 }, { translate: '0 0' }],
              { duration: 460, easing: 'ease-in-out' })
            block.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.45)' }, { filter: 'brightness(1)' }],
              { delay: 120, duration: 580, easing: 'ease-in-out' })
          }
          const [you, raven] = scores(game)
          result('The silver die blocked Fire. Grass kept both pips. Raven leads ' + raven + ' to ' + you + '.',
            button('next', 'Next lesson'), 'next')
          next()
        }, panel)
      }, panel)
    }
    on('#tutorial-fire', () => throwFire(1), panel)
  }

  function placeFirstGem(reward: Reward) {
    const index = game.gems.findIndex((gem) => gem.reward === reward)
    const first = game.gems[0]
    game.gems[0] = game.gems[index]
    game.gems[index] = first
  }

  // A real position at the start of gem two. The 5 was rolled first and
  // will expire before the next control sample. Replays always start here.
  function timingLesson() {
    stopTimer()
    game = fresh()
    placeFirstGem('damage')
    game.trays[1][0] = 'generic'
    act(game, 1, { type: 'throw', slot: 0 }, five)
    advance(game, 4000, five)
    throwPractice(0, 2, () => 0.2)
    advance(game, segmentDuration - game.elapsed, low)
    const remaining = () => game.trays[0].length - game.spent[0].length
    const life = (d: Die) => {
      const ms = d.expires - game.elapsed
      return `<span class="practice-life" data-die="${d.id}">
        ${die(d.element, d.value)}
        <span class="practice-fuse" aria-hidden="true"><i style="transform:scaleX(${ms / 10000})"></i></span>
        <small>${Math.ceil(ms / 1000)}s</small>
      </span>`
    }
    const lane = (side: Side) => game.dice.filter(d => d.side === side).map(life).join('')
    const clock = '<span class="practice-held"><small>Won</small><span>0s</span></span>'
    render(`<p>Raven leads 5 to 2. Check the seconds beneath each die. Can you take the next two seconds without spending another die?</p>
      ${duel(lane(0), lane(1), clock)}
      <div class="practice-count"><span>Dice left</span><strong>${remaining()}</strong></div>
      <p class="tutorial-result" role="status">A new gem has just begun. You can wait or throw Fire.</p>
      <div class="tutorial-actions">${button('wait', 'Wait')}${button('extra', 'Throw Fire', false)}</div>`)
    const field = get('.tutorial-duel', panel)
    const lines = field.querySelectorAll<HTMLElement>('.tutorial-line')
    function showSample() {
      // Preserve the portraits and surviving dice while the example advances.
      for (const piece of field.querySelectorAll<HTMLElement>('.practice-life')) {
        const d = game.dice.find(d => d.id === Number(piece.dataset.die))
        const ms = d ? d.expires - game.elapsed : 0
        get('.practice-fuse i', piece).style.transform = `scaleX(${ms / 10000})`
        write(get('small', piece), d ? Math.ceil(ms / 1000) + 's' : 'Expired')
        if (d || piece.classList.contains('expired')) continue
        piece.classList.add('expired')
        const face = get('.tutorial-die', piece)
        face.setAttribute('aria-hidden', 'true')
        if (!motionReduced()) face.animate([
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-4px) scale(.8)' },
        ], { duration: 360, easing: 'ease-out' })
      }
      for (const d of game.dice) {
        if (!field.querySelector(`[data-die="${d.id}"]`)) lines[d.side].insertAdjacentHTML('beforeend', life(d))
      }
      const held = get('.practice-held', field)
      const earned = game.gems[game.segment].control[0]
      write(get('span', held), earned + 's')
      if (!motionReduced()) held.animate([
        { filter: 'brightness(1)' }, { filter: 'brightness(1.6)' }, { filter: 'brightness(1)' },
      ], { duration: 450 })
    }
    function choose(throwExtra: boolean) {
      if (throwExtra) {
        act(game, 0, { type: 'throw', slot: 1 }, low)
        sound.cue('throw', 0.7)
      }
      const actions = get('.tutorial-actions', panel)
      for (const button of actions.querySelectorAll('button')) button.disabled = true
      const status = get('.tutorial-result', panel)
      write(get('.practice-count strong', panel), remaining())
      write(status, throwExtra ? 'Fire is rolling. Watch the silver 5.' : 'Watch the silver 5. Your Grass die will outlast it.')
      let seconds = 0
      runLesson(status, 540, () => {
        advance(game, 1000, low)
        showSample()
        if (++seconds === 1) {
          write(status, 'The 5 expired. Your 2 now controls the zone.')
          return
        }
        stopTimer()
        const earned = game.gems[game.segment].control[0]
        write(get('.tutorial > p', panel), throwExtra
          ? 'Your Grass die was enough. Fire arrived after the silver 5 expired.'
          : 'The silver 5 expired before the first second counted. Your Grass die took the lead.')
        result(
          `You won ${earned} seconds. ` +
            (throwExtra
              ? 'Waiting would have won the same time and saved your Fire die.'
              : 'You kept Fire. Check lifetimes before spending. Even on a lost gem, a counter can soften a lethal hit.'),
          button('retry', 'Replay', false) + button('next', 'Next lesson') + button('survive', 'Try a lost gem', false),
          'next',
        )
        on('#tutorial-survive', survivalLesson, panel)
        on('#tutorial-retry', timingLesson, panel)
        next()
      })
    }
    on('#tutorial-wait', () => choose(false), panel)
    on('#tutorial-extra', () => choose(true), panel)
  }

  function survivalLesson() {
    stopTimer()
    game = fresh()
    placeFirstGem('damage')
    game.hp[0] = 18
    act(game, 1, { type: 'throw', slot: 2 }, six)
    advance(game, 6200, six)
    const gem = game.gems[0]
    render(`<p>Raven has won six seconds. You cannot win this gem. Can you survive it? In this example Fire rolls a 5.</p>
      ${duel(die('fire', 0, 'Fire ready'), die('grass', 6), contactArrow)}
      <div class="practice-score"><span>Health <b>18 HP</b></span><span>Raven <b>6 s</b></span></div>
      <p class="tutorial-result" role="status">Every extra second Raven controls makes the hit stronger.</p>
      <div class="tutorial-actions">${button('hold', 'Wait', false)}${button('fire', 'Throw Fire')}</div>`)
    const [health, held] = panel.querySelectorAll<HTMLElement>('.practice-score b')
    const status = get('.tutorial-result', panel)
    const choose = (counter: boolean) => {
      for (const action of panel.querySelectorAll<HTMLButtonElement>('.tutorial-actions button')) action.disabled = true
      if (counter) {
        throwPractice(0, 1, five)
        const field = get('.tutorial-duel', panel)
        const mine = get('.tutorial-line', field)
        mine.innerHTML = die('fire', game.dice.find(d => d.side === 0)!.value)
        if (!motionReduced()) get('.fire', mine).animate([
          { opacity: 0, transform: 'translate(-8px, 3px) rotate(-16deg)' },
          { opacity: 1, transform: 'translate(1px, -2px) rotate(3deg)', offset: .64 },
          { opacity: 1, transform: 'none' },
        ], { duration: 310, easing: 'ease-out', id: 'lesson-fire' })
        signalContact(get('.lesson-contact', field), true)
        losePip(get('.grass', field), game.dice.find(d => d.side === 1)!.value)
        sound.cue('counter', .65)
        write(held, gem.control[1] + ' s')
        write(status, 'Fire takes one pip from Grass. At 5 against 5, neither side gains time.')
      } else {
        write(status, 'Grass stands alone. Raven keeps gaining time.')
      }
      runLesson(status, 1650, () => {
        stopTimer()
        advance(game, segmentDuration - game.elapsed, low)
        write(get('.tutorial > p', panel), counter
          ? 'Raven gained one more second while Fire was in flight. The tie stopped any further gain.'
          : 'You saved a die, but Raven kept control until the gem settled.')
        write(health, game.hp[0] + ' HP')
        write(held, gem.control[1] + ' s')
        result(game.hp[0] > 0
          ? `Raven won the gem. You took ${gem.damage} damage and survived.`
          : 'Raven held all ten seconds. A full hit knocked you out. Try Fire to deny Raven time.',
          button('retry', 'Replay', false) + button('next', 'Next lesson'), 'next')
        on('#tutorial-retry', survivalLesson, panel)
        next()
      })
    }
    on('#tutorial-hold', () => choose(false), panel)
    on('#tutorial-fire', () => choose(true), panel)
  }

  function lastDieLesson() {
    render(`<p>You have 65 HP and one Grass die. Three gems remain. In this example you roll a 5. Raven waits for the Generic grant and rolls a 2.</p>
      <div class="tutorial-gem">
        <div class="practice-timeline last-die" role="list" aria-label="Remaining gems">
          ${(['heal', 'grant-generic', 'wager'] as const).map((reward, i) =>
            `<span role="listitem"><i class="jewel ${reward}">${icon(reward)}</i>${['Heal','Generic','Wager'][i]}<b></b></span>`).join('')}
        </div>
        <div class="practice-score"><span>Health <b>65 HP</b></span><span>Ready <b>1 die</b></span></div>
      </div>
      <p class="tutorial-result" role="status">Spend your last die on healing or save it to compete for another die?</p>
      <div class="tutorial-actions">${button('now', 'Play now')}${button('save', 'Save die', false)}</div>`)
    const run = (save: boolean) => {
      const steps = lastDiePractice(save)
      const status = get('.tutorial-result', panel)
      const labels = panel.querySelectorAll<HTMLElement>('.last-die b')
      const [health, ready] = panel.querySelectorAll<HTMLElement>('.practice-score b')
      for (const control of panel.querySelectorAll<HTMLButtonElement>('.tutorial-actions button')) control.disabled = true
      let index = 0
      const reveal = () => {
        const { hp, ready: count, owner } = steps[index]
        write(health, hp + ' HP')
        write(ready, count === 1 ? '1 die' : '0 dice')
        write(labels[index], owner === null ? 'Neutral' : owner ? 'Raven' : 'You')
        if (!motionReduced()) labels[index].parentElement!.animate([
          { opacity: .6, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }
        ], {duration:420, easing:'ease-out'})
        if (index++ === 0) {
          write(status, save ? 'Neither side threw. Heal goes unclaimed.' : 'You claimed Heal. Your 5 has just over a second left.')
          return
        }
        stopTimer()
        sound.accent('grant', .5)
        write(labels[2], 'Next')
        result(save
          ? 'Your 5 beat Raven’s 2. You won a fresh Generic die to contest the Wager.'
          : 'Your 5 expired early. Raven won the grant and hit you for ' + steps[1].damage + ' HP. You have no dice left to throw.',
          button('retry', 'Replay', false) + button('next', 'Next lesson'), 'next')
        on('#tutorial-retry', lastDieLesson, panel)
        next()
      }
      reveal()
      runLesson(status, 2100, reveal)
    }
    on('#tutorial-now', () => run(false), panel)
    on('#tutorial-save', () => run(true), panel)
  }

  function gemLesson() {
    placeFirstGem('grant-generic')
    render(`<p>Each round has six gems. The last is always Damage, Heal or Wager. Lead for more seconds than your rival to claim one. Tied seconds count for neither side.</p>
      <div class="tutorial-gem">
        <div class="practice-timeline" role="list" aria-label="Round gems">
          ${game.gems.map((g,i) => `<span class="jewel ${g.reward} ${i ? 'pending' : 'current'}"
            role="listitem" aria-label="Gem ${i+1}, ${rewardName[g.reward]}, ${i ? 'pending' : 'current'}">${icon(g.reward)}</span>`).join('')}
        </div>
        <span class="practice-reward">Gem 1 · Generic die</span>
        ${jewelTrail('tutorial-control', 10, 'Time in control')}
        <div class="practice-score"><span>Time won <b>0s</b></span><span>Raven <b>${game.hp[1]} HP</b></span></div>
      </div>
      <p class="tutorial-result" role="status">Win all ten seconds. Watch the raven’s HP when the first gem settles.</p>
      <div class="tutorial-actions">${button('gem', 'Throw and start clock')}</div>`)
    on(
      '#tutorial-gem',
      () => {
        const start = get<HTMLButtonElement>('#tutorial-gem', panel)
        start.disabled = true
        act(game, 0, { type: 'throw', slot: 0 }, six)
        sound.cue('throw')
        const progress = get('#tutorial-control', panel)
        const [seconds, hp] = panel.querySelectorAll<HTMLElement>('.practice-score b')
        write(get('.tutorial-result', panel), 'Each light is one second won. Damage waits until the gem settles.')
        runLesson(progress, 240, () => {
          advance(game, 1000, six)
          const controlled = game.gems[0].control[0]
          write(seconds, controlled + 's')
          lightJewels(progress, controlled, `${controlled} of ten seconds in control`)
          if (game.segment !== 1) return
          stopTimer()
          sound.cue('gem')
          sound.accent('grant', 0.6)
          const gem = game.gems[0]
          const owner = gemOwner(gem, 0, false)
          const first = get('.practice-timeline .current', panel)
          first.classList.replace('current', 'mine')
          first.ariaLabel = `Gem 1, Generic die, claimed by ${owner}`
          first.insertAdjacentHTML('beforeend', `<strong class="claim" aria-hidden="true">${owner}</strong>`)
          write(hp, game.hp[1] + ' HP')
          write(get('.practice-reward', panel), `Generic die · ${Math.round(gem.purity * 100)}%`)
          if (!motionReduced()) {
            first.animate([{ scale: .94 }, { scale: 1.14, offset: .36 }, { scale: 1 }],
              { duration: 720, easing: 'ease-in-out' })
            hp.animate([{ color: '#ffc0a5' }, { color: '#ff816c' }, { color: '#ffc0a5' }],
              { delay: 190, duration: 720, easing: 'ease-in-out' })
          }
          const timing = controlled === 10 ? 'all 10 seconds' : `${controlled} of 10 seconds`
          result(
            `You controlled ${timing}, dealt ${game.gems[0].damage} damage and gained a Generic die. Six seconds would deal 11 HP.`,
            `<p class="tutorial-rewards">Look for “You” or “CPU” on each gem. A tie costs both sides 4 HP. A dash means nobody led.</p>
            <p class="tutorial-rewards">A lethal hit from winning the Heal gem gives the target a second wind at 2 HP if they have no Feather.</p>${button('next', 'Next lesson')}${button('last-die', 'Try one die left', false)}`,
            'next',
          )
          on('#tutorial-last-die', lastDieLesson, panel)
          next()
        })
      },
      panel,
    )
  }

  function wagerLesson() {
    function practiceOffer(owner: Side) {
      game = fresh()
      placeFirstGem('wager')
      act(game, owner, { type: 'throw', slot: 0 }, six)
      // Resolve the opening die before drawing the practice target and prize.
      advance(game, standardRollDuration, six)
      advance(game, segmentDuration - game.elapsed, () => 0.4)
      return game.wager!
    }
    const offer = practiceOffer(0)
    const target = offer.target
    const before = [...game.hp]
    render(`<p>Take the Safe Strike to deal ${offer.damage} damage without a prize. If you wager, use up to three rolls to reach exactly ${target}.</p>
      <div class="tutorial-wager">
        <div class="practice-score"><span id="practice-roller">You · 0</span><span>Target <b>${target}</b></span></div>
        ${jewelTrail('tutorial-target', target, 'Wager total')}
        <div class="tutorial-throw-wells" role="group" aria-label="Practice rolls">${throwWells()}</div>
      </div>
      <p class="tutorial-result" role="status">Win the wager to deal ${offer.damage} damage and claim a ${prizes[offer.prize]}.</p>
      <div class="tutorial-actions">${button('stake', 'Stake')}${button('cash', 'Safe Strike', false)}</div>`)

    function showRolls(rolls: number[], total: number, roller = 'You') {
      write(get('#practice-roller', panel), `${roller} · ${total}`)
      lightJewels(get('#tutorial-target', panel), total, `${total} rolled, target ${target}`)
      const wells = get('.tutorial-throw-wells', panel)
      wells.innerHTML = throwWells(rolls)
      if (rolls.length && !motionReduced()) wells.children[rolls.length - 1].animate([
        { opacity: .3, transform: 'translateY(-5px) rotate(-17deg)' },
        { opacity: 1, transform: 'translateY(1px) rotate(3deg)', offset: .74 },
        { transform: 'none' },
      ], { duration: 380, easing: 'ease-out' })
    }

    function finish(message: string, offerPractice = true) {
      result(message, button('next', 'Next lesson') +
        (offerPractice ? button('steal', 'Practice stealing', false) : button('failed', 'Failed steal', false)), 'next')
      if (offerPractice) on('#tutorial-steal', practiceSteal, panel)
      else on('#tutorial-failed', () => {
        practiceOffer(0)
        act(game, 0, { type: 'wager' }, low)
        act(game, 0, { type: 'roll' }, six)
        act(game, 0, { type: 'hold' }, low)
        showRolls([6], 6)
        ravenSteal(false)
      }, panel)
      next()
    }

    function ravenSteal(success = true, bustTotal = 0) {
      const wager = game.wager!
      const bank = wager.bank
      const why = bank ? `You banked your ${bank}.` : `You busted at ${bustTotal}.`
      const rule = bank ? `Beat ${bank} without going over ${target}.` : `Hit ${target} exactly.`
      const status = get('.tutorial-result', panel)
      write(get('.tutorial > p', panel), `${why} Raven has three fresh rolls to steal the item. ${rule}`)
      write(status, 'Raven’s turn to steal.')
      get('.tutorial-actions', panel).replaceChildren()
      const faces = success ? (bank ? [4, 3] : [4, 6]) : [2, 2, 2]
      let step = 0
      runLesson(status, 780, () => {
        const value = faces[step++]
        if (!act(game, 1, { type: 'roll' }, () => (value - .5) / 6)) return stopTimer()
        sound.cue('throw', .65)
        const total = wager.rolls.reduce((sum, roll) => sum + roll, 0)
        showRolls(wager.rolls, total, 'Raven')
        if (game.wager) {
          const left = 3 - step
          write(status, `Raven rolled ${value}. ${left} ${left === 1 ? 'roll' : 'rolls'} left.`)
          return
        }
        stopTimer()
        if (!game.inventory[1].includes(wager.prize)) {
          sound.accent('draw', .58)
          result(`Raven only matched your ${bank}. The steal failed. Neither duelist won the item or lost HP.`,
            button('next', 'Next lesson'), 'next')
          next()
          return
        }
        sound.accent('stolen', .72)
        const outcome = bank ? `rolled ${total}` : `hit ${total} exactly`
        finish(`${why} Raven ${outcome} and stole the ${prizes[wager.prize]}. Neither duelist lost HP.`)
      })
    }

    function practiceSteal() {
      const offer = practiceOffer(1)
      act(game, 1, { type: 'wager' }, low)
      act(game, 1, { type: 'roll' }, six)
      act(game, 1, { type: 'roll' }, five)
      write(get('.tutorial > p', panel), `Raven busted. You have three fresh rolls to hit ${target} exactly. A steal wins the item alone.`)
      showRolls([], 0)
      result(`Raven busted at 11. Roll to hit ${target} exactly and take the item.`,
        button('roll', 'Roll'), 'roll')
      on('#tutorial-roll', () => {
        const first = game.wager?.rolls.length === 0
        if (!act(game, 0, { type: 'roll' }, first ? () => 0.6 : six)) return
        sound.cue('throw', 0.7)
        if (first) {
          showRolls([4], 4)
          write(get('.tutorial-result', panel), `You rolled 4. Roll again to try for ${target}.`)
        } else {
          showRolls([4, 6], target)
          sound.accent('stolen', 0.72)
          finish(`You hit ${target} exactly and stole the ${prizes[offer.prize]}. Neither duelist lost HP.`, false)
        }
      }, panel)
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
          'Hold below the target and Raven must beat your total without going over. Bust and Raven must hit the target exactly.',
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
            showRolls(rolls, total)
            if (total > target) {
              sound.accent('bust', 0.74)
              ravenSteal(true, total)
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
            ravenSteal()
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
    const startHP = game.hp[0]
    const token = '<i class="token" aria-hidden="true"></i>'
    render(`<p>Your items are at bottom left. Look top right for your rival’s. A prize needs a free slot.</p>
      <dl class="tutorial-items practice-kit">
        <div><dt data-item="potion">${token}Potion</dt><dd>Restore up to 20 HP.</dd></div>
        <div><dt data-item="void">${token}Void</dt><dd>Spend Void on landing to clear both sides’ dice.</dd></div>
        <div><dt data-item="charm">${token}Charm</dt><dd>Raise the next three ordinary rolls to at least 3.</dd></div>
        <div><dt data-item="feather">${token}Feather</dt><dd>Auto-revive with 10 HP.</dd></div>
      </dl>
      <div class="practice-kit practice-heal">
        <button id="tutorial-potion" type="button" aria-label="Use Potion" data-item="potion">${token}<span><strong>Potion</strong><small>Tap +${potionHealing(startHP)} HP</small></span></button>
        <div role="meter" aria-label="Your health" aria-valuenow="${startHP}" aria-valuemin="0" aria-valuemax="100">
          <strong>${startHP} HP</strong><i style="--health:${startHP}%"></i>
        </div>
      </div>
      <p class="tutorial-result" role="status">Tap the Potion. Its label shows how much HP you’ll recover.</p>
      <div class="tutorial-actions"></div>`)
    on(
      '#tutorial-potion',
      () => {
        if (!act(game, 0, { type: 'use', slot: 0 }, low)) return
        const hp = game.hp[0]
        const meter = get('.practice-heal [role="meter"]', panel)
        meter.setAttribute('aria-valuenow', String(hp))
        write(get('strong', meter), `${hp} HP`)
        get('i', meter).style.setProperty('--health', `${hp}%`)
        get('#tutorial-potion', panel).outerHTML = `<strong>+${hp - startHP} HP</strong>`
        sound.cue('heal')
        result(
          `You have ${hp} HP and a free item slot.`,
          button('play', 'Set up a match') + button('menu', 'Main menu', false),
          'play',
        )
        get('.tutorial > .fleuron', panel).outerHTML = `<button type="button" id="rulebook" class="action minor-enamel">${icon('book')} Read the rules</button>`
        enableRules()
        on('#tutorial-play', play, panel)
        on('#tutorial-menu', exit, panel)
      },
      panel,
    )
  }

  function renderLesson() {
    stopTimer()
    const lessons = [throwLesson, counterLesson, timingLesson, gemLesson, wagerLesson, itemLesson]
    lessons[lesson]()
  }

  renderLesson()
}
