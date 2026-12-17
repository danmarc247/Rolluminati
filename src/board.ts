import type { Action, Die, GameEvent, Pair, Side, State } from './types'
import { counterTarget, queueFull, scores } from './engine'
import { icon, names, muteStroke, portrait, rewardName, tile } from './art'
import { get, many, on, stage, write } from './ui'
import { inscribe, scatter } from './lettering'
import { sound } from './sound'
import { prefs, save } from './preferences'
import type { mountDice } from './dice'

const fieldImage = (field: string) => `var(--felt-${field})`
const seconds = (ms: number) => (ms / 1000).toFixed(1)
const team = (mine: boolean) => (mine ? 'mine' : 'theirs')
const player = (id: number, mine: boolean) => `<div class="fighter ${team(mine)}">
  <div class="faces">${portrait(id)}${portrait(id)}<em></em></div>
  <div class="caption">${mine ? 'You' : names[id]}</div><div class="hp"><i></i></div><b>100 HP</b>
</div>`

type Spot = {
  node: HTMLDivElement
  die: HTMLElement
  pips: HTMLElement
  tag: HTMLElement
  life: HTMLElement
  value: number
}
type Total = { node: HTMLElement; pips: HTMLElement; control: HTMLElement }

export class Board {
  private root: HTMLElement
  private surface: HTMLElement
  private tray: HTMLElement
  private clock: HTMLElement
  private round: HTMLElement
  private lead: HTMLElement
  private dialNumbers: HTMLElement
  private dialArc: SVGCircleElement
  private ownership: HTMLElement[]
  private flashes: HTMLElement
  private curtain: HTMLElement
  private countdownDigit: HTMLElement
  private items: HTMLElement
  private kitKey = ''
  private hand: HTMLElement
  private wagerBox: HTMLElement
  private queueStrip: HTMLElement
  private queueKey = ''
  private traySlots: number[] = []
  private flashTimer = 0
  private leadTimer = 0
  private leadSign = 0
  private quietUntil = 0
  private silentRoll = false
  private flashAnimation?: Animation
  private renderer?: ReturnType<typeof mountDice>
  private slots: HTMLButtonElement[] = []
  private cooldowns: HTMLElement[] = []
  private spots = new Map<number, Spot>()

  private lanes: HTMLElement[]
  private portraitNodes: HTMLElement[]
  private timeline: HTMLElement
  private control: Total[]
  private enemy: Side
  private signature = ''
  private gemKey = ''
  private trayKey = ''
  private itemKey = ''
  private wagerKey = ''
  private lastEvent?: number
  private faces: Pair<number> = [0, 0]
  private reaction: Pair<number> = [0, 0]
  private live = false
  private strength = 0
  private localName: string
  private remoteName: string

  constructor(
    private me: Side,
    cast: Pair<number>,
    private online: boolean,
    private act: (a: Action) => void,
    pause: () => void,
  ) {
    this.enemy = me === 0 ? 1 : 0
    this.localName = names[cast[me]]
    this.remoteName = names[cast[this.enemy]]
    stage.innerHTML = `<section class="board" data-field="${prefs.field}" data-light="${prefs.cover === 'vitrail' ? 'day' : 'night'}">
      <div class="felt" style="background-image:${fieldImage(prefs.field)}"></div><div class="table">
        <header class="rail">
         <button id="pause" aria-label="${online ? 'Leave room' : 'Pause duel'}">${icon(online ? 'exit' : 'pause')}</button>
         <span class="eyebrow" id="round"></span>
         <time id="clock">1:00</time>
         <button id="light" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button><button id="music" aria-label="${prefs.music ? 'Mute' : 'Play'} music">${muteStroke}</button>
        </header>
        <div class="rivals">
          ${player(cast[me], true)}
          <div class="jewels">
            <div class="gem-heading"><div class="carry mine"></div><div class="eyebrow" id="gem-label"></div><div class="carry theirs"></div></div>
            <div id="timeline" role="list" aria-label="Round gems"></div>
            <div class="reward-place"><strong id="reward"></strong></div>
          </div>
          ${player(cast[this.enemy], false)}
        </div>
        <div class="zone">
          <div class="lane theirs"></div>
          <div class="round-dial">
            <div class="total mine"><small>You</small><b>0</b><span>0.0 s</span></div>
            <div class="beat"><div class="dial">
              <svg class="dial-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="dial-arc" cx="50" cy="50" r="46" pathLength="100"/></svg>
              <b>10.0</b></div></div>
            <div class="total theirs"><small>${this.remoteName}</small><b>0</b><span>0.0 s</span></div>
            <div class="ownership"><i></i><i></i></div>
            <div class="commentary"><div id="lead" role="status"></div><div id="flash" role="status"></div></div>
          </div>
          <div class="lane mine"></div>
        </div>
        <div class="hand">
          <div class="item-band"><div class="eyebrow" id="lineup" aria-live="polite">Dice tray</div><div id="items"></div></div>
          <div class="tray"></div>
        </div>
      </div>
      <div id="curtain"><div id="count" role="status" aria-atomic="true">
        <span class="eyebrow">${this.localName} &amp; ${this.remoteName}</span>
        <b></b><span>${online ? 'Lead for longer to win the gem' : 'Queue up to three dice'}</span>
      </div></div>
      <div id="wager" hidden></div>
    </section>`
    this.root = get('.board', stage)
    this.surface = get('.zone', this.root)
    this.tray = get('.tray', this.root)
    this.lanes = [get('.lane.mine', this.root), get('.lane.theirs', this.root)]
    this.portraitNodes = many('.fighter', this.root)
    this.timeline = get('#timeline', this.root)
    this.clock = get('#clock', this.root)
    this.round = get('#round', this.root)
    this.lead = get('#lead', this.root)
    this.dialNumbers = get('.dial b', this.root)
    this.dialArc = this.root.querySelector<SVGCircleElement>('.dial-arc')!
    this.ownership = many('.ownership i', this.root)
    this.flashes = get('#flash', this.root)
    this.curtain = get('#curtain', this.root)
    this.countdownDigit = get('#count b', this.curtain)
    this.items = get('#items', this.root)
    this.hand = get('.hand', this.root)
    this.wagerBox = get('#wager', this.root)
    this.queueStrip = get('#lineup', this.root)
    this.control = many('.total', this.root).map((node) => ({
      node,
      pips: get('b', node),
      control: get('span', node),
    }))
    on('#pause', pause)
    const toggle = get<HTMLButtonElement>('#light')
    toggle.onclick = () => {
      const day = this.root.dataset.light !== 'day'
      const field = day ? 'glass' : 'eclipse'
      const previous = get('.felt', this.root)
      const next = document.createElement('div')
      next.className = 'felt'
      next.style.backgroundImage = fieldImage(field)
      previous.after(next)
      const fade = next.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: prefs.reduce ? 1 : 3600,
        easing: 'cubic-bezier(.44,.01,.46,.99)',
      })
      toggle.disabled = true
      fade.onfinish = () => {
        previous.remove()
        toggle.disabled = false
      }
      toggle.ariaLabel = day ? 'Switch to night' : 'Switch to day'
      this.root.dataset.light = day ? 'day' : 'night'
      this.root.dataset.field = field
      prefs.cover = day ? 'vitrail' : 'nocturne'
      prefs.field = field
      sound.cue(day ? 'daybreak' : 'eclipse')
      save()
    }
    on('#music', () => {
      prefs.music = !prefs.music
      save()
    })
    import('./dice')
      .then(({ mountDice }) => {
        if (!this.surface.isConnected) return
        this.renderer = mountDice(this.surface)
        this.signature = ''
      })
      .catch(() => {
        /* Native dice remain visible when WebGL is unavailable. */
      })
  }
  countdown(n: number) {
    this.curtain.hidden = n === 0
    if (!n) return
    write(this.countdownDigit, n)
    if (!prefs.reduce)
      this.countdownDigit.animate(
        [
          { opacity: 0, transform: 'scale(.84)' },
          { opacity: 1, transform: 'scale(1)', offset: 0.28 },
          { opacity: 0.85, transform: 'scale(1.025)' },
        ],
        { duration: 890, easing: 'ease-out' },
      )
  }
  destroy() {
    this.renderer?.destroy()
    this.flashAnimation?.cancel()
    clearTimeout(this.flashTimer)
    clearTimeout(this.leadTimer)
  }
  private event(e: GameEvent) {
    const local = e.side === this.me
    const name = local ? 'You' : this.remoteName
    const say = (text: string) => {
      const flash = this.flashes
      write(flash, text)
      this.flashAnimation?.cancel()
      clearTimeout(this.flashTimer)
      flash.style.removeProperty('opacity')
      this.lead.style.opacity = '0'
      this.flashTimer = window.setTimeout(
        () => {
          this.lead.style.opacity = ''
          if (prefs.reduce) flash.style.opacity = '0'
        },
        prefs.reduce ? 1300 : 1370,
      )
      if (!prefs.reduce) {
        scatter(flash, 5)
        this.flashAnimation = flash.animate(
          [
            { opacity: 0, translate: '0 5px', textShadow: '0 0 12px #fff0b5' },
            { opacity: 1, translate: '0 0', textShadow: '0 0 4px #d28856aa', offset: 0.23 },
            { opacity: 1, offset: 0.77 },
            { opacity: 0, translate: '0 -6px' },
          ],
          { duration: 1480, easing: 'ease-in-out' },
        )
      } else {
        flash.style.opacity = '1'
      }
    }
    switch (e.kind) {
      case 'throw':
        if (!this.silentRoll) sound.cue('throw')
        this.silentRoll = false
        break
      case 'grant':
        sound.accent('grant')
        say(name + ' gained a die')
        break
      case 'pass':
        sound.accent('pass')
        say(name + ' passed')
        break
      case 'stolen':
        sound.accent('stolen')
        say(name + ' stole the wager')
        break
      case 'roll':
        sound.cue('throw')
        break
      case 'bust':
        sound.accent('bust')
        say(name + ' bust!')
        break
      case 'wager':
        sound.cue('wager')
        break
      case 'heal':
        if (e.amount) {
          sound.cue('heal')
          say(name + ' +' + e.amount + ' HP')
        }
        break
      case 'counter':
        sound.cue('counter', e.amount === 0 ? 1 : 0.8)
        if (e.amount === 0) sound.accent('drain')
        say((local ? 'Counter' : 'Countered') + ' · −1 pip')
        break
      case 'item':
      case 'prize':
        if (e.kind === 'prize') sound.accent('prize')
        else if (e.item) sound.accent(e.item)
        say(name + (e.kind === 'item' ? ' used ' : ' won ') + e.item)
        break
      case 'round':
        sound.accent('round')
        say('Round ' + e.amount)
        break
      case 'segment': {
        this.quietUntil = performance.now() + 820
        if (e.side === null) {
          sound.accent('draw')
          say('Gem drawn')
        } else sound.cue('gem', 0.57)
        break
      }
      case 'hit': {
        const amount = e.amount ?? 0
        const large = amount >= 19
        const strength = 0.5 + Math.min(amount, 28) / 48
        sound.cue('hit', strength)
        sound.accent(large ? 'double' : 'strike', strength)
        if (amount === 23 && this.root.dataset.reward !== 'wager') sound.accent('full', 0.59)
        say((large ? 'Mythic hit' : 'Hit') + ' · ' + amount + ' HP')
        const index = local ? 1 : 0
        this.reaction[index] = performance.now() + 820
        const hurt = this.portraitNodes[index]
        const loss = get('em', hurt)
        write(loss, '−' + e.amount)
        if (!prefs.reduce) {
          scatter(loss, Math.min(11, 4 + Math.floor(amount / 4)))
          loss.animate(
            [
              { opacity: 0, translate: '0 4px' },
              { opacity: 1, offset: 0.18 },
              { opacity: 1, offset: 0.7 },
              { opacity: 0, translate: '0 -18px' },
            ],
            { duration: 1300 },
          )
          hurt.animate(
            [
              { translate: '0' },
              { translate: (local ? '5px' : '-5px') + ' 1px', offset: 0.23 },
              { translate: '0' },
            ],
            { duration: 450, easing: 'ease-out' },
          )
        }
        break
      }
    }
  }
  private face(i: number, hp: number, fierce: boolean) {
    const fighter = this.portraitNodes[i]
    const next = hp < 26 ? 3 : this.reaction[i] > performance.now() ? 2 : fierce ? 1 : hp < 55 ? 2 : 0
    if (next !== this.faces[i]) {
      this.faces[i] = next
      if (next !== 0) sound.whisper(Number(get('.portrait', fighter).dataset.animal))
      const layers = many('.portrait', fighter)
      const top = fighter.classList.toggle('top')
      layers[Number(top)].dataset.face = String(next)
      fighter.dataset.mood = ['calm', 'dominant', 'hurt', 'battered'][next]
    }
    const label = get('b', fighter)
    if (label.textContent !== hp + ' HP') {
      inscribe(label, hp + ' HP')
      get('.hp i', fighter).style.transform = 'scaleX(' + hp / 100 + ')'
    }
  }
  paint(s: State, live: boolean) {
    const mine = this.me,
      enemy = this.enemy,
      gem = s.gems[s.segment]
    if (live !== this.live) {
      this.live = live
      this.root.classList.toggle('live', live)
    }
    if (this.lastEvent !== undefined)
      for (const event of s.events) if (event.id > this.lastEvent) this.event(event)
    this.lastEvent = s.events.at(-1)?.id ?? 0
    const liveTime = Math.max(0, 60000 - s.elapsed)
    const remain = Math.max(0, (s.segment + 1) * 10000 - s.elapsed)
    const sec = Math.ceil(liveTime / 1000)
    write(this.clock, sec === 60 ? '1:00' : '0:' + String(sec).padStart(2, '0'))
    write(this.round, 'Round ' + s.round)
    const gems = s.gems.map((g) => g.reward + g.winner).join('.') + s.segment
    if (gems !== this.gemKey) {
      this.gemKey = gems
      this.root.dataset.reward = gem.reward
      inscribe(get('#reward'), rewardName[gem.reward], 'reward')
      write(get('#gem-label'), `Gem ${s.segment + 1} of 6`)
      this.timeline.innerHTML = s.gems
        .map((g, i) => {
          const status =
            i === s.segment
              ? 'current'
              : i < s.segment
                ? g.winner === null
                  ? 'draw'
                  : team(g.winner === mine)
                : 'pending'
          const purity = g.winner === null ? '' : Math.round(g.purity * 100) + '%'
          const outcome =
            status === 'mine' ? 'you claimed' : status === 'theirs' ? `${this.remoteName} claimed` : status
          const label = `${i + 1} · ${rewardName[g.reward]} · ${outcome} ${purity}${purity ? ' · ' + g.grade : ''}`
          return `<div class="jewel ${status} ${g.reward}" role="listitem" aria-label="${label}" title="${label}">${icon(g.reward)}<small>${purity}</small></div>`
        })
        .join('')
    }
    const total = scores(s)
    const leading = total[mine] - total[enemy]
    for (const [i, side] of ([mine, enemy] as const).entries()) {
      const contender = this.control[i]
      inscribe(contender.pips, total[side])
      write(contender.control, gem.control[side] + ' s')
      contender.node.classList.toggle('ahead', i === 0 ? leading > 0 : leading < 0)
      const pressuring =
        total[side] > total[1 - side] &&
        (gem.control[side] >= 6 || (s.gems[s.segment - 1]?.winner === side && gem.control[side] >= 3))
      this.face(i, s.hp[side], pressuring || s.winner === side)
    }
    this.ownership[0].style.transform = 'scaleX(' + gem.control[mine] / 10 + ')'
    this.ownership[1].style.transform = 'scaleX(' + gem.control[enemy] / 10 + ')'
    write(this.dialNumbers, seconds(remain))
    this.dialArc.style.strokeDashoffset = String(100 - remain / 100)
    const lead =
      leading === 0
        ? s.dice.length
          ? 'Tied · clock running'
          : s.rolling
            ? 'Rolling…'
            : s.spent[mine].length === s.trays[mine].length
              ? 'Your tray is empty'
              : 'Tap a die to throw'
        : leading > 0
          ? 'You control the zone'
          : this.remoteName + ' controls the zone'
    const sign = Math.sign(leading)
    if (sign !== this.leadSign || !live || s.phase !== 'play') {
      clearTimeout(this.leadTimer)
      this.leadSign = sign
      if (live && s.phase === 'play' && s.dice.length && performance.now() > this.quietUntil) {
        this.leadTimer = window.setTimeout(() => {
          if (!document.hidden && !document.querySelector('dialog[open]'))
            sound.accent(sign > 0 ? 'lead' : sign < 0 ? 'rival' : 'tie')
        }, 185)
      }
    }
    if (this.lead.style.opacity === '0') write(this.lead, lead)
    else inscribe(this.lead, lead, 'call')
    const strength = Math.min(
      1,
      0.12 +
        s.dice.length * 0.038 +
        (remain < 2500 ? 0.15 : 0) +
        (Math.min(...s.hp) < 30 ? 0.15 : 0) +
        (s.phase === 'wager' ? 0.35 : 0),
    )
    if (strength !== this.strength) {
      sound.intensity(strength)
      this.strength = strength
    }
    const pending = s.rolling ? [s.rolling, ...s.queue] : s.queue
    const queueKey =
      pending.map((d) => d.side + ':' + d.slot + d.element).join('/') + (s.rolling?.rolled != null ? '!' : '')
    if (queueKey !== this.queueKey) {
      this.queueKey = queueKey
      this.queueStrip.classList.toggle('occupied', !!queueKey)
      this.queueStrip.ariaLabel = queueKey
        ? 'Roll order. ' +
          pending.map((d) => (d.side === mine ? 'You' : this.remoteName) + ' ' + d.element).join(', ')
        : 'Dice tray'
      this.queueStrip.innerHTML = !queueKey
        ? 'Dice tray'
        : pending
            .map(
              (d, i) =>
                `<span class="queued ${team(d.side === mine)} ${!i && s.rolling ? 'rolling' : ''}" title="${d.side === mine ? 'You' : this.remoteName} · ${d.element}">${d.element === 'void' ? icon('dice') : tile(d.element)}</span>`,
            )
            .join('')
    }
    const tray = s.trays[mine].join() + '!' + s.round
    if (this.trayKey !== tray) {
      this.trayKey = tray
      // Replace empty recesses with granted dice first. Keep keyboard and touch
      // labels stable even when an early grant puts a ninth die in the hand.
      this.traySlots = Array.from({ length: 8 }, (_, i) => i)
      for (let extra = 8; extra < s.trays[mine].length; extra++) {
        const free = this.traySlots.findIndex((n) => s.spent[mine].includes(n) && n < 8)
        if (free < 0) this.traySlots.push(extra)
        else this.traySlots[free] = extra
      }
      this.tray.classList.toggle('extended', this.traySlots.length > 8)
      const buttons = this.traySlots.map((slot, i) => {
        const e = s.trays[mine][slot]
        const existing = this.slots[i]
        if (existing && existing.dataset.slot === String(slot) && existing.classList.contains(e))
          return existing
        const b = document.createElement('button')
        b.className = `slot ${e}`
        b.dataset.slot = String(slot)
        if (slot >= 8) b.dataset.granted = ''
        b.style.setProperty('--position', String(i))
        b.disabled = true
        b.ariaLabel = `Throw ${e} die ${i + 1}`
        b.innerHTML = `${tile(e)}<small>${e}</small><b></b>`
        b.onclick = () => this.act({ type: 'throw', slot })
        if (existing) existing.replaceWith(b)
        else this.tray.append(b)
        return b
      })
      for (const old of this.slots.slice(buttons.length)) old.remove()
      this.slots = buttons
      this.cooldowns = this.slots.map((slot) => get('b', slot))
    }
    const reserve = !live && !this.online && s.phase === 'play' && s.elapsed === 0 && s.spent[mine].length < 3
    const kitKey =
      s.inventory[0].join() + ':' + s.inventory[1].join() + ':' + s.charm.join() + ':' + s.charmSlot.join()
    if (this.kitKey !== kitKey) {
      this.kitKey = kitKey
      for (const side of [mine, enemy] as const) {
        const bag = get('.carry.' + team(side === mine), this.root)
        bag.ariaLabel = side === mine ? 'Your items' : this.remoteName + '’s items'
        bag.innerHTML = [0, 1]
          .map((i) => {
            const item = s.inventory[side][i]
            const count = i === s.charmSlot[side] ? s.charm[side] : 0
            const title =
              (item || 'Empty slot') +
              (count ? ' · ' + count + ' charges' : item === 'feather' ? ' · automatic' : '')
            return `<span role="img" title="${title}" aria-label="${title}" data-item="${item || ''}">${item ? '<i class="token"></i>' : ''}${count ? '<sup>' + count + '</sup>' : ''}</span>`
          })
          .join('')
      }
    }
    const playing = live && s.phase === 'play'
    const roll = s.rolling
    const inAir = roll?.rolled != null && roll.element !== 'void'
    const flightId = inAir ? -(2 + roll.slot + 16 * roll.side) : 0
    const signature = s.dice.map((d) => d.id + ':' + d.value).join('|') + '!' + this.trayKey + ':' + flightId
    if (signature !== this.signature) {
      this.signature = signature
      if (roll?.rolled != null && roll.element !== 'void') {
        const flying: Die = {
          id: flightId,
          side: roll.side,
          slot: roll.slot,
          element: roll.element,
          rolled: roll.rolled,
          value: roll.rolled,
          expires: 0,
        }
        if (!this.spots.has(flightId)) {
          sound.cue('throw')
          this.silentRoll = true
        }
        this.syncDice([...s.dice, flying], roll)
      } else this.syncDice(s.dice)
      this.slots.forEach((b, i) =>
        b.classList.toggle('counter', !!counterTarget(s, mine, s.trays[mine][this.traySlots[i]])),
      )
    }
    for (const die of s.dice) {
      const life = this.spots.get(die.id)?.life
      if (life) life.style.transform = 'scaleX(' + Math.max(0, (die.expires - s.elapsed) / 10000) + ')'
    }
    const full = queueFull(s)
    this.slots.forEach((button, i) => {
      const slot = this.traySlots[i]
      const spent = s.spent[mine].includes(slot)
      const blocked = (!playing && !reserve) || spent || full
      if (button.disabled !== blocked) button.disabled = blocked
      button.classList.toggle('away', spent)
      const waiting = spent && pending.some((d) => d.side === mine && d.slot === slot)
      write(this.cooldowns[i], waiting ? '…' : '')
    })
    const inventory = s.inventory[mine]
    const itemKey = inventory.join() + s.charm[mine] + playing + (s.hp[mine] === 100) + full
    if (this.itemKey !== itemKey) {
      this.itemKey = itemKey
      const label = s.charm[mine] ? `Charm · ${s.charm[mine]}` : ''
      this.items.innerHTML =
        `<small>${label}</small>` +
        inventory
          .map((item, slot) => {
            const locked =
              !playing ||
              item === 'feather' ||
              (item === 'potion' && s.hp[mine] === 100) ||
              (item === 'charm' && s.charm[mine]) ||
              (item === 'void' && full)
            return `<button data-use="${slot}" data-item="${item}" ${locked ? 'disabled' : ''}><i class="token" aria-hidden="true"></i>${item}</button>`
          })
          .join('')
      many('[data-use]', this.items).forEach((b, slot) => (b.onclick = () => this.act({ type: 'use', slot })))
    }
    this.wager(s, live)
  }
  throwAt(i: number) {
    const button = this.slots[i]
    if (button && !button.disabled) this.act({ type: 'throw', slot: this.traySlots[i] })
  }
  private syncDice(dice: Die[], flight?: { duration: number; remain: number }) {
    // Keep the landing node through the reveal. Replacing it would replay
    // the native throw animation on browsers without WebGL.
    for (const die of dice) {
      if (die.id < 0 || this.spots.has(die.id)) continue
      const moving = -(2 + die.slot + 16 * die.side)
      const current = this.spots.get(moving)
      if (!current) continue
      current.die.dataset.id = String(die.id)
      current.node.classList.add('settled')
      this.spots.delete(moving)
      this.spots.set(die.id, current)
    }
    const ids = new Set(dice.map((die) => die.id))
    for (const [id, spot] of this.spots) {
      if (ids.has(id)) continue
      spot.node.remove()
      this.spots.delete(id)
    }
    for (const [laneIndex, side] of ([this.me, this.enemy] as const).entries()) {
      const lane = this.lanes[laneIndex]
      const own = dice.filter((die) => die.side === side)
      lane.classList.toggle('full', own.length > 4)
      for (const [index, die] of own.entries()) {
        let spot = this.spots.get(die.id)
        if (!spot) {
          const node = document.createElement('div')
          node.className = `spot ${die.element}`
          node.innerHTML = `<div class="landing" data-id="${die.id}" role="img"><span></span></div>
            <div class="life" aria-hidden="true"><i></i></div><i class="element-tag">${icon(die.element)}</i>`
          spot = {
            node,
            die: get('.landing', node),
            pips: get('.landing span', node),
            tag: get('.element-tag', node),
            life: get('.life i', node),
            value: -1,
          }
          lane.append(node)
          this.spots.set(die.id, spot)
        }
        const latest = die === dice.at(-1) && die.id > 0
        spot.node.classList.toggle('in-air', die.id < 0)
        spot.node.classList.toggle('latest', latest)
        spot.node.dataset.order = String(dice.indexOf(die) + 1)
        spot.tag.hidden = !latest
        if (spot.value !== die.value) {
          const caption = die.element + ' ' + die.value
          spot.die.ariaLabel = caption
          spot.node.title = caption
          write(spot.pips, die.value)
          if (spot.value !== -1 && !prefs.reduce)
            spot.pips.animate(
              [
                { filter: 'brightness(1.65)', transform: 'scale(.88)' },
                { filter: 'brightness(1)', transform: 'scale(1)' },
              ],
              { duration: 250, easing: 'ease-out' },
            )
          spot.value = die.value
        }
      }
    }
    this.renderer?.update(dice, this.me, flight)
  }
  private wager(s: State, live: boolean) {
    const w = s.wager
    const box = this.wagerBox
    if (!w || !live) {
      if (!box.hidden) {
        this.hand.inert = false
        box.hidden = true
      }
      this.wagerKey = ''
      return
    }
    const key = w.phase + '-' + w.turn + '-' + w.rolls.join()
    if (this.wagerKey === key) return
    if (w.phase === 'steal-turn' && !this.wagerKey.startsWith('steal-turn')) sound.accent('steal', 0.72)
    const mine = w.turn === this.me
    const owner = w.owner === this.me
    const offer = w.phase === 'offer'
    const steal = w.phase === 'steal-turn'
    const total = w.rolls.reduce((sum, n) => sum + n, 0)
    this.wagerKey = key
    const items = {
      potion: 'Healing Potion',
      charm: 'Lucky Charm',
      feather: 'Revive Feather',
      void: 'Void Die',
    }
    const full = s.inventory[w.owner].length >= 2
    const oldFocus = box.contains(document.activeElement)
    this.hand.inert = true
    box.hidden = false
    const title = offer
      ? mine
        ? 'Take the wager?'
        : this.remoteName + ' decides'
      : mine
        ? steal
          ? 'Steal the gem'
          : 'Your roll'
        : this.remoteName + ' rolls'
    const guide = offer
      ? 'Roll up to three dice. Hit the target to win. A bust costs 6 HP.'
      : steal
        ? `Beat ${w.bank} without going over ${w.target} to deny the prize.`
        : 'Hit the target or hold. Hold below it and your rival gets a chance to steal.'
    box.innerHTML = `<article class="stake" role="region" aria-label="Wager">
      <div class="vitals"><span>You · ${s.hp[this.me]} HP</span><span>${this.remoteName} · ${s.hp[this.enemy]} HP</span></div>
      <div class="eyebrow">${steal ? 'Steal attempt' : 'Wager'} · ${w.damage} damage</div>
      <h2>${title}</h2>
      <div class="bet-total">${offer ? '<span>Target</span> ' + w.target : total + ' <span>/ ' + w.target + '</span>'}</div>
      <div class="bet-rolls">${[0, 1, 2].map((i) => `<span class="${i === w.rolls.length - 1 ? 'fresh' : ''}">${w.rolls[i] || '·'}</span>`).join('')}</div>
      <p>${guide}</p>
      <small>${full ? (owner ? 'Your' : this.remoteName + '’s') + ' inventory is full.' : 'Prize · ' + items[w.prize]}</small>
      ${
        mine
          ? `<div class="choices">${
              offer
                ? '<button id="accept" class="action primary">Wager</button><button id="cash" class="action">Pass</button>'
                : '<button id="roll" class="action primary">Roll</button>' +
                  (steal
                    ? ''
                    : '<button id="hold" class="action" ' + (!total ? 'disabled' : '') + '>Hold</button>')
            }</div><small>${offer ? 'Pass to end the gem without a payout.' : steal ? 'A tie leaves the prize with the winner.' : 'Over ' + w.target + ' costs 6 HP.'}</small>`
          : '<p>Waiting for your rival…</p>'
      }
    </article>`
    if (!mine) return
    if (offer) {
      on('#accept', () => this.act({ type: 'wager' }))
      on('#cash', () => this.act({ type: 'cash-out' }))
    } else {
      on('#roll', () => this.act({ type: 'roll' }))
      if (!steal) on('#hold', () => this.act({ type: 'hold' }))
    }
    if (oldFocus || document.activeElement === document.body)
      get(offer ? '#accept' : '#roll', box).focus({ preventScroll: true })
  }
}
