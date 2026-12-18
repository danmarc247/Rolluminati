import { Temperament } from './temperament'
import type { HandLayout } from './snapshot'
import { guardTraySwipes, trayTrack } from './tray-touch'
import { gemOwner } from './recap'
import { duplicateNumber, missesRound } from './hints'
import { TableGuide } from './guide'
import type { Action, Die, GameEvent, Pair, Side, State } from './types'
import { elements, flightDuration, traySize } from './types'
import { castMotion, deliveries, dissolveDuration, type Flight } from './flight'
import { potionHealing, queueFull, scores, voidQueued } from './engine'
import { pipFace, icon, names, muteStroke, portrait, rewardName, tile } from './art'
import { get, many, on, stage, write } from './ui'
import { inscribe, interruptInscription, scatter } from './lettering'
import { typeOn } from './type-on'
import { expression, react, revivePortrait, veil } from './expression'
import { portraitImpact } from './impact'
import { sound } from './sound'
import { motionReduced, prefs, save } from './preferences'
import type { mountDice } from './dice'
import { WagerPanelMotion } from './combat-panels'
import './dice-motion.css'
import './lifetimes.css'
import './item-controls.css'
import './hands.css'

// Local play mutates arrays in place, while network snapshots replace them.
// Compare the tiny lists by value and copy only when the hand changes.
function sameList<T>(a: readonly T[], b: readonly T[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

type Hit = { source: string; target: string; from: number; to: number; amount: number }

function describeHit(hit: Hit, dice: State['dice']) {
  const from = duplicateNumber(dice, hit.from)
  const to = duplicateNumber(dice, hit.to)
  const source = hit.source + from
  const target = hit.target + to
  const numbered = Boolean(from || to)
  const text = hit.amount === 0
    ? `${source} removed ${target}`
    : `${source} → ${target}${numbered ? ' ·' : ''} ${hit.amount + 1}→${hit.amount}`
  return { text, numbered }
}

const seconds = (ms: number) => (ms / 1000).toFixed(1)
const team = (mine: boolean) => (mine ? 'mine' : 'theirs')
const player = (id: number, mine: boolean) => `<div class="fighter ${team(mine)}">
  <div class="faces">${portrait(id)}${portrait(id)}${veil}<em aria-hidden="true"></em><span class="gem-count" hidden></span></div>
  <div class="caption">${mine ? 'You' : names[id]}</div><div class="hp" role="meter" aria-label="${mine ? 'Your health' : 'Rival health'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><i></i></div><b>100 HP</b>
</div>`

type Spot = {
  node: HTMLDivElement
  die: HTMLElement
  pips: HTMLElement
  tag: HTMLElement
  life: HTMLElement
  lifetime: HTMLElement
  rollLabel: string
  remainingSeconds: number
  value: number
}
type Total = { node: HTMLElement; pips: HTMLElement; control: HTMLElement }

export class Board {
  private root: HTMLElement
  private glowStrength = -1
  private surface: HTMLElement
  private traceBonuses: () => void
  private scrollFraction = 0
  private trayResize: ResizeObserver
  private tray: HTMLElement
  private clock: HTMLElement
  private round: HTMLElement
  private lead: HTMLElement
  private dialNumbers: HTMLElement
  private dialArc: SVGCircleElement
  private ownership: HTMLElement[]
  private heldSeconds = [-1, -1]
  private flashes: HTMLElement
  private curtain: HTMLElement
  private countdownDigit: HTMLElement
  private guide: TableGuide
  private items: HTMLElement
  private kitKey = ''
  private hand: HTMLElement
  private wagerBox: HTMLElement
  private wagerMotion: WagerPanelMotion
  private queueStrip: HTMLElement
  private queueKey = ''
  private cpuSupply: HTMLElement | null
  private supplyTray: State['trays'][number] = []
  private supplySpent: number[] = []
  private localTray: State['trays'][number] = []
  private localRound = -1
  private localSpent: number[] = []
  private handLocked = true
  private trayHints = prefs.hints
  private traySlots: number[] = []
  private flashTimer = 0
  private numberedHit?: Hit
  private leadTimer = 0
  private leadSign = 0
  private quietUntil = 0
  private silentRoll = false
  private held = false
  private flashAnimation?: Animation
  private renderer?: ReturnType<typeof mountDice>
  private readonly delivery = deliveries()
  private diceView?: { dice: Die[]; flight?: Flight }
  private slots: HTMLButtonElement[] = []
  private cooldowns: HTMLElement[] = []
  private contactMarks: HTMLElement[] = []
  private contactTimer = 0

  private clearContacts() {
    clearTimeout(this.contactTimer)
    for (const mark of this.contactMarks) mark.remove()
    this.contactMarks.length = 0
  }

  private spots = new Map<number, Spot>()

  private lanes: HTMLElement[]
  private readonly acting = [new Temperament(), new Temperament()]
  private portraitNodes: HTMLElement[]
  private timeline: HTMLElement
  private control: Total[]
  private enemy: Side
  private signature = ''
  private gemKey = ''
  private trayKey = ''
  private itemKey = ''
  private health: { label: HTMLElement; bar: HTMLElement }[]
  private lastArc = -1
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
    menu: () => void,
    togglePause: () => void,
    private restoredHand?: HandLayout,
  ) {
    this.enemy = me === 0 ? 1 : 0
    this.localName = names[cast[me]]
    this.remoteName = names[cast[this.enemy]]
    stage.innerHTML = `<section class="board" data-field="${prefs.field}" data-light="${prefs.cover === 'vitrail' ? 'day' : 'night'}">
      <living-felt class="felt" data-cloth="${prefs.field}" aria-hidden="true"></living-felt><div class="table">
        <header class="rail">
         ${online ? '' : '<button id="pause" aria-label="Pause duel" title="Pause duel" aria-pressed="false"></button>'}
         <button id="table-menu" aria-label="Menu" title="Menu" aria-haspopup="dialog"></button>
         <span class="eyebrow" id="round"></span>
         <time id="clock">1:00</time>
         <button id="light" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button><button id="music" aria-label="${prefs.music ? 'Mute' : 'Play'} music">${muteStroke}</button>
        </header>
        <div class="rivals">
          ${player(cast[me], true)}
          <div class="jewels">
            <div class="gem-heading"><div class="eyebrow" id="gem-label"></div><div id="lineup" aria-live="polite"></div></div>
            <div id="timeline" role="list" aria-label="Round gems"></div>
            <span class="gem-announcement" role="status" aria-atomic="true"></span>
            <div class="reward-place"><strong id="reward"></strong></div>
          </div>
          ${player(cast[this.enemy], false)}
        </div>
        <div class="zone" data-control="neutral">
          <div class="opponent-kit">
            ${online ? '' : `<div class="cpu-supply" role="img" hidden></div>
            <div class="reserve-empty" role="img" aria-label="CPU reserve, 0 dice"><span aria-hidden="true">CPU <b>0 left</b></span></div>`}
            <div class="carry theirs"></div>
          </div>
          <div class="lane theirs" role="group" aria-label="Opponent dice" aria-description="New dice join from left to right. Numbers show play order across both rows." data-owner="${online ? 'Rival' : 'CPU'}"></div>
          <div class="round-dial">
            <div class="total mine"><small>You</small><b>0</b><span>0.0 s</span></div>
            <div class="beat"><div class="dial">
              <svg class="dial-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="dial-arc" cx="50" cy="50" r="46" pathLength="100"/></svg>
              <b>10.0</b></div></div>
            <div class="total theirs"><small>${this.remoteName}</small><b>0</b><span>0.0 s</span></div>
            <div class="ownership"><i></i><i></i></div>
            <div class="commentary"><div id="lead" role="status"></div><div id="flash" role="status"></div></div>
          </div>
          <div class="lane mine" role="group" aria-label="Your dice" aria-description="New dice join from left to right. Numbers show play order across both rows." data-owner="You"></div>
        </div>
        <div class="hand">
          <div class="item-band"><div id="items" role="group" aria-label="Use items"></div><button id="sort-hand" aria-pressed="false" aria-label="Sort dice by element">Sort dice</button></div>
          <div class="tray" role="group" aria-label="Your dice"></div><div class="tray-track" hidden aria-hidden="true"><i></i></div>
        </div>
      </div>
      <div id="curtain"><div id="count" role="status" aria-atomic="true">
        <span class="eyebrow">${this.localName} &amp; ${this.remoteName}</span>
        <div class="chronometer">
          <svg aria-hidden="true" viewBox="0 0 120 120">
            <circle class="graduations" cx="60" cy="60" r="52" pathLength="60"/>
            <circle class="escapement" cx="60" cy="60" r="49" pathLength="1"/>
            <path class="crown" d="M56 12 L60 8 L64 12 L60 16 Z M58 106 L60 104 L62 106 L60 108 Z"/>
          </svg>
          <b></b>
        </div><span>${online ? 'Lead for longer to win the gem' : 'Queue up to three dice'}</span>
      </div></div>
      <div id="wager" hidden></div>
    </section>`
    this.root = get('.board', stage)
    this.surface = get('.zone', this.root)
    this.guide = new TableGuide(this.surface, this.spots)
    const sort = get('#sort-hand', this.root)
    this.sorted = !!restoredHand?.sortedOrder
    const labelSort = () => {
      sort.setAttribute('aria-pressed', String(this.sorted))
      sort.ariaLabel = this.sorted ? 'Original dice order' : 'Sort dice by element'
      sort.textContent = this.sorted ? 'Original' : 'Sort dice'
    }
    labelSort()
    sort.onclick = () => {
      this.sorted = !this.sorted
      labelSort()
      // Reparenting can restart the delayed entrance in WebKit. Only a
      // newly dealt button should get the staggered face and caption.
      for (const slot of this.slots) slot.dataset.seated = ''
      this.orderHand()
      this.renderSupply()
      this.tray.scrollLeft = 0
      trace()
      // Keep hit targets fixed while the enamel catches the light.
      if (!motionReduced()) {
        for (const [index, slot] of Array.from(this.tray.children).entries()) {
          if (slot.classList.contains('away')) continue
          const enamel = slot.querySelector('.tile')!
          for (const animation of enamel.getAnimations())
            if (animation.id === 'hand-sort') animation.cancel()
          enamel.animate([{ translate: '0 2px', opacity: .68 }, { translate: '0 0', opacity: 1 }],
            { id: 'hand-sort', duration: 230, delay: index * 16, easing: 'ease-out', fill: 'backwards' })
        }
      }
    }
    this.cpuSupply = this.surface.querySelector('.cpu-supply')
    this.tray = get('.tray', this.root)
    guardTraySwipes(this.tray)
    const track = get('.tray-track', this.root)
    // A grant can refill a recess outside the viewport. Mark its edge
    // without pulling the tray away from a tap in progress.
    this.traceBonuses = () => {
      let left = false, right = false
      if (this.localTray.length > traySize && prefs.hints && this.tray.scrollWidth > this.tray.clientWidth) {
        const bounds = this.tray.getBoundingClientRect()
        for (const button of this.slots) {
          if (!button.hasAttribute('data-granted') || button.classList.contains('away')) continue
          const box = button.getBoundingClientRect()
          left ||= box.left < bounds.left - 2
          right ||= box.right > bounds.right + 2
        }
      }
      track.classList.toggle('bonus-left', left)
      track.classList.toggle('bonus-right', right)
    }
    const trace = trayTrack(this.tray, track, fraction => {
      this.scrollFraction = fraction
      this.traceBonuses()
      this.guide.alignHint()
    })
    this.trayResize = new ResizeObserver(trace)
    this.trayResize.observe(this.tray)
    this.tray.addEventListener('scroll', trace, { passive: true })
    this.lanes = [get('.lane.mine', this.root), get('.lane.theirs', this.root)]
    this.portraitNodes = many('.fighter', this.root)
    this.root.addEventListener('animationend', (event) => {
      if (event.animationName === 'seat-medallion' && this.root.isConnected && !motionReduced()) {
        sound.seatMedallion(event.target === this.portraitNodes[1])
      }
    })
    this.health = this.portraitNodes.map((node) => ({ label: get('b', node), bar: get('.hp i', node) }))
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
    this.wagerMotion = new WagerPanelMotion(this.wagerBox)
    this.queueStrip = get('#lineup', this.root)
    this.control = many('.total', this.root).map((node) => ({
      node,
      pips: get('b', node),
      control: get('span', node),
    }))
    if (!online) on('#pause', togglePause)
    on('#table-menu', menu)
    const toggle = get<HTMLButtonElement>('#light')
    toggle.onclick = () => {
      const day = this.root.dataset.light !== 'day'
      const field = day ? 'glass' : 'eclipse'
      const previous = get('.felt', this.root)
      const next = document.createElement('living-felt')
      next.className = 'felt'
      next.dataset.cloth = field
      next.ariaHidden = 'true'
      previous.after(next)
      const fade = next.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: motionReduced() ? 1 : 3600,
        easing: 'cubic-bezier(.48,.04,.45,.99)',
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
        this.renderer.holdFlight(this.held)
        // A solo menu may have stopped the board loop during the import.
        // Transfer the last view immediately and keep the native faces until
        // the first complete frame.
        if (this.diceView) this.renderer.update(this.diceView.dice, this.me, this.diceView.flight)
      })
      .catch(() => {
        /* Native dice remain visible when WebGL is unavailable. */
      })
  }
  setPaused(held: boolean) {
    this.root.classList.toggle('quick-pause', held)
    const control = get<HTMLButtonElement>('#pause', this.root)
    control.ariaPressed = String(held)
    control.ariaLabel = control.title = held ? 'Continue duel' : 'Pause duel'
    this.wagerBox.inert = held
    this.hand.inert = held || !this.wagerBox.hidden
  }
  holdFlight(held: boolean) {
    if (this.held === held) return
    this.held = held
    this.surface.classList.toggle('flight-held', held)
    this.renderer?.holdFlight(held)
  }
  countdown(n: number) {
    if (!n) {
      if (motionReduced() || document.hidden) this.curtain.hidden = true
      else {
        const release = this.curtain.animate(
          [
            { opacity: 1, scale: 1 },
            { opacity: 0, scale: 1.04 },
          ],
          { duration: 420, easing: 'cubic-bezier(.27,.58,.25,1)', fill: 'forwards' },
        )
        release.onfinish = () => {
          this.curtain.hidden = true
        }
      }
      return
    }
    write(this.countdownDigit, n)
    this.countdownDigit.dataset.digit = String(n)
    if (motionReduced()) return
    // Keep the metal case fixed. The hand completes one circuit per note.
    get('.escapement', this.curtain).animate([{ strokeDashoffset: '0' }, { strokeDashoffset: '1' }], {
      duration: 1000,
      easing: 'linear',
    })
    this.countdownDigit.animate(
      [
        { opacity: 0, translate: '0 6%', scale: 0.88 },
        { opacity: 1, translate: '0 0', scale: 1, offset: 0.28 },
        { opacity: 1, translate: '0 0', scale: 1.025, offset: 0.63 },
        { opacity: 0, translate: '0 -5%', scale: 1.11 },
      ],
      { duration: 1000, easing: 'ease-in-out', fill: 'both' },
    )
  }
  destroy() {
    this.clearContacts()
    this.trayResize.disconnect()
    this.wagerMotion.stop()
    this.renderer?.destroy()
    this.flashAnimation?.cancel()
    clearTimeout(this.flashTimer)
    clearTimeout(this.leadTimer)
  }
  private event(e: GameEvent, dice: State['dice']) {
    const local = e.side === this.me
    const name = local ? 'You' : this.remoteName
    const say = (text: string) => {
      const flash = this.flashes
      this.numberedHit = undefined
      flash.classList.remove('exchange')
      write(flash, text)
      this.flashAnimation?.cancel()
      clearTimeout(this.flashTimer)
      flash.style.removeProperty('opacity')
      interruptInscription(this.lead)
      this.lead.style.transition = 'none'
      this.lead.style.opacity = '0'
      if (!motionReduced()) {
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
        const announcement = this.flashAnimation
        announcement.onfinish = () => {
          if (this.flashAnimation !== announcement || !this.lead.isConnected) return
          this.lead.style.transition = ''
          this.lead.style.opacity = ''
        }
      } else {
        this.flashAnimation = undefined
        flash.style.opacity = '1'
        this.flashTimer = window.setTimeout(() => {
          this.lead.style.transition = ''
          this.lead.style.opacity = ''
          flash.style.opacity = '0'
        }, 1300)
      }
    }
    if (e.side !== null) {
      const actor = this.portraitNodes[local ? 0 : 1],
        opponent = this.portraitNodes[local ? 1 : 0]
      if (e.kind === 'throw' || e.kind === 'roll') {
        react(actor, 'cast')
        react(opponent, 'watch')
      }
      if (e.kind === 'counter' || e.kind === 'stolen') {
        react(actor, 'claim')
        react(opponent, 'answer')
      }
      if (e.item === 'feather' && e.kind === 'item') revivePortrait(actor)
      const restored = e.kind === 'heal' || (e.kind === 'item' && e.item === 'potion')
      if (restored || e.kind === 'prize') react(actor, 'heal')
      if (restored && e.amount) this.showRecovery(actor, e.amount)
      if (e.kind === 'hit') {
        react(actor, 'claim')
        react(opponent, 'hit')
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
        say(name + ' took the safe strike')
        break
      case 'stolen':
        sound.accent('stolen')
        say(name + ' stole the wager')
        this.flashes.dataset.stolenEvent = String(e.id)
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
        if (e.contact && e.amount !== undefined) {
          const { from, to } = e.contact
          const title = (element: string) => element[0].toUpperCase() + element.slice(1)
          const source = (local ? 'Your ' : 'Their ') + title(from)
          const target = (local ? 'their ' : 'your ') + title(to)
          const hit = { source, target, from: e.contact.source, to: e.contact.target, amount: e.amount }
          const { text, numbered } = describeHit(hit, dice)
          say(text)
          if (numbered) this.numberedHit = hit
          this.flashes.classList.add('exchange')
        } else say((local ? 'Counter' : 'Countered') + ' · −1 pip')
        break
      case 'item':
      case 'prize':
        if (e.kind === 'prize') sound.accent('prize')
        else if (e.item) sound.accent(e.item)
        if (e.kind !== 'prize' || Number(this.flashes.dataset.stolenEvent) !== e.id - 1) {
          say(name + (e.kind === 'item' ? ' used ' : ' won ') + e.item)
        }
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
        portraitImpact(get('.faces', hurt), amount)
        const loss = this.clearHealthCue(hurt)
        write(loss, '−' + e.amount)
        if (!motionReduced()) {
          scatter(loss, Math.min(11, 4 + Math.floor(amount / 4)))
          loss.animate(
            [
              { opacity: 0, translate: '0 4px', easing: 'cubic-bezier(.16,.06,.24,1)' },
              { opacity: 1, translate: '0 -4px', offset: 0.18 },
              { opacity: 1, translate: '0 -4px', offset: 0.7, easing: 'cubic-bezier(.52,0,.81,.62)' },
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
  private clearHealthCue(fighter: HTMLElement) {
    const number = get('em', fighter)
    for (const effect of number.getAnimations()) effect.cancel()
    for (const effect of get('.hp', fighter).getAnimations())
      if (effect.id === 'health-light') effect.cancel()
    number.classList.remove('recovery')
    return number
  }

  private showRecovery(fighter: HTMLElement, amount: number) {
    const number = this.clearHealthCue(fighter)
    if (motionReduced() || document.hidden) return
    number.classList.add('recovery')
    write(number, '+' + amount)
    number.animate([
      { opacity: 0, translate: '0 4px' },
      { opacity: 1, translate: '0 0', offset: .24 },
      { opacity: 1, translate: '0 -2px', offset: .68 },
      { opacity: 0, translate: '0 -10px' },
    ], { id: 'health-gain', duration: 1420, easing: 'ease-in-out' })
    get('.hp', fighter).animate([
      { filter: 'drop-shadow(0 0 0 transparent)' },
      { filter: 'drop-shadow(0 0 4px #a4ffdf) brightness(1.2)', offset: .38 },
      { filter: 'drop-shadow(0 0 0 transparent)' },
    ], { id: 'health-light', duration: 1200, easing: 'ease-in-out' })
  }

  private face(i: number, hp: number, fierce: boolean) {
    const fighter = this.portraitNodes[i]
    const next = hp < 26 ? 3 : this.reaction[i] > performance.now() ? 2 : fierce ? 1 : hp < 55 ? 2 : 0
    if (next !== this.faces[i]) {
      this.faces[i] = next
      if (next !== 0) sound.whisper(Number(get('.portrait', fighter).dataset.animal))
      expression(fighter, next)
      fighter.dataset.mood = ['calm', 'dominant', 'hurt', 'battered'][next]
    }
    this.updateHealth(i, hp)
  }
  private updateHealth(i: number, hp: number) {
    const { label, bar } = this.health[i]
    if (label.textContent !== hp + ' HP') {
      inscribe(label, hp + ' HP')
      bar.parentElement!.setAttribute('aria-valuenow', String(hp))
      bar.style.transform = 'scaleX(' + hp / 100 + ')'
    }
  }
  // Bind these few moving marks to the display clock. Structural work such as
  // rebuilding the queue and evaluating counters stays on the HUD cadence.
  progress(s: State) {
    for (const die of s.dice) {
      const spot = this.spots.get(die.id)
      if (spot) {
        const remaining = die.expires - s.elapsed
        const ratio = Math.min(1, Math.max(0, remaining / 10000))
        spot.life.style.transform = 'scaleX(' + ratio.toFixed(4) + ')'
        const wholeSeconds = Math.ceil(remaining / 1000)
        if (wholeSeconds !== spot.remainingSeconds) {
          spot.remainingSeconds = wholeSeconds
          write(spot.lifetime, wholeSeconds + 's')
          spot.lifetime.classList.toggle('ending', wholeSeconds <= 2)
          spot.die.setAttribute(
            'aria-description',
            `${spot.rollLabel}${wholeSeconds} ${wholeSeconds === 1 ? 'second' : 'seconds'} remaining`,
          )
        }
      }
    }
    const position = Math.min(100, Math.max(0, (s.elapsed - s.segment * 10000) / 100))
    if (Math.abs(position - this.lastArc) >= 0.3 || (position === 100 && this.lastArc !== 100)) {
      this.dialArc.style.strokeDashoffset = position.toFixed(2)
      this.lastArc = position
    }
  }
  private showControl(index: number, secondsHeld: number) {
    if (this.heldSeconds[index] === secondsHeld) return
    this.heldSeconds[index] = secondsHeld
    write(this.control[index].control, secondsHeld + ' s')
    this.ownership[index].style.transform = 'scaleX(' + secondsHeld / 10 + ')'
  }

  // The next hand is already dealt in state. Finish only the outgoing
  // scoreboard under the recap, keeping its dice, kit and sound cues intact.
  settleRound(roundGems: State['gems'], hp: State['hp']) {
    const last = roundGems.length - 1
    this.paintGems(roundGems, last)
    write(this.clock, '0:00')
    write(this.dialNumbers, '0.0')
    this.dialArc.style.strokeDashoffset = '100'
    for (const [i, side] of ([this.me, this.enemy] as const).entries()) {
      this.updateHealth(i, hp[side])
      this.showControl(i, roundGems[last].control[side])
    }
  }
  private paintGems(roundGems: State['gems'], segment: number) {
    const mine = this.me
    const gem = roundGems[segment]
    const gems = roundGems.map((g) => g.reward + g.winner + g.grade + g.tied + g.purity).join('.') + segment
    if (gems !== this.gemKey) {
      this.gemKey = gems
      this.root.dataset.reward = gem.reward
      inscribe(get('#reward'), rewardName[gem.reward], 'reward')
      write(get('#gem-label'), `Gem ${segment + 1} of 6`)
      const hasResult = roundGems.some(g => g.grade !== 'unrevealed')
      this.portraitNodes.forEach((node, i) => {
        const badge = get('.gem-count', node)
        const side = i === 0 ? mine : this.enemy
        const count = roundGems.filter(g => g.grade !== 'unrevealed' && g.winner === side).length
        badge.hidden = !hasResult
        write(badge, count + (count === 1 ? ' gem' : ' gems'))
        badge.title = (i === 0 ? 'You' : this.remoteName) + ' · gems claimed this round'
      })
      // Keep every mount in place. Replacing the list retriggers all six
      // entrance animations, hiding earlier claims on every settlement.
      roundGems.forEach((g, i) => {
        const settled = g.grade !== 'unrevealed'
        const status = settled
          ? g.winner === null ? 'draw' : team(g.winner === mine)
          : i === segment ? 'current' : 'pending'
        const owner = gemOwner(g, mine, this.online)
        const stamp = settled ? `<strong class="claim" aria-hidden="true">${owner}</strong>` : ''
        const purity = g.winner === null ? '' : Math.round(g.purity * 100) + '%'
        const outcome =
          status === 'mine' ? 'you claimed' : status === 'theirs' ? `${this.remoteName} claimed` : settled ? (g.tied ? 'tied' : 'unclaimed') : status
        const label = `${i + 1} · ${rewardName[g.reward]} · ${outcome} ${purity}${purity ? ' · ' + g.grade : ''}`
        const existing = this.timeline.children[i]
        if (existing?.getAttribute('aria-label') === label) return
        const jewel = existing ?? document.createElement('div')
        jewel.className = `jewel ${status} ${g.reward}`
        jewel.setAttribute('role', 'listitem')
        jewel.setAttribute('aria-label', label)
        jewel.setAttribute('title', label)
        jewel.innerHTML = `${icon(g.reward)}${status === 'current' ? '<i class="refraction" aria-hidden="true"></i>' : ''}${stamp}<small>${purity}</small>`
        if (!existing) this.timeline.append(jewel)
      })
    }
  }
  private showGemResult(s: State, index: number) {
    // The last segment can already have been replaced by a fresh deal.
    const gem = s.gems[index]
    if (!gem || gem.grade === 'unrevealed') return
    const owner = gemOwner(gem, this.me, this.online)
    const result = gem.winner === null ? (gem.tied ? 'tied' : 'unclaimed') : owner + ' claimed it'
    write(get('.gem-announcement', this.root), `Round ${s.round}, gem ${index + 1}, ${result}.`)
    if (motionReduced() || document.hidden) return
    const stamp = this.timeline.children[index].querySelector('.claim')
    const glow = [
      { filter: 'brightness(1) drop-shadow(0 0 0 transparent)' },
      { filter: 'brightness(1.35) drop-shadow(0 0 4px #ffcf78)', offset: 0.32 },
      { filter: 'brightness(1) drop-shadow(0 0 0 transparent)' },
    ]
    stamp?.animate(glow, { duration: 1150, easing: 'ease-in-out' })
    if (gem.winner !== null) {
      const portrait = this.portraitNodes[gem.winner === this.me ? 0 : 1]
      get('.gem-count', portrait).animate(glow, { delay: 240, duration: 1150, easing: 'ease-in-out' })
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
    const contacts: NonNullable<GameEvent['contact']>[] = []
    let settledGem: number | undefined
    let finalFace: number | undefined
    if (this.lastEvent !== undefined) {
      for (const event of s.events) {
        if (event.id <= this.lastEvent) continue
        this.event(event, s.dice)
        if (event.kind === 'counter' && event.contact) contacts.push(event.contact)
        if (event.kind === 'segment') settledGem = event.amount
        if (event.kind === 'roll') finalFace = event.amount
      }
    }
    this.lastEvent = s.events.at(-1)?.id ?? 0
    const liveTime = Math.max(0, 60000 - s.elapsed)
    const remain = Math.max(0, (s.segment + 1) * 10000 - s.elapsed)
    const sec = Math.ceil(liveTime / 1000)
    const stamp = sec === 60 ? '1:00' : '0:' + String(sec).padStart(2, '0')
    if (this.clock.textContent !== stamp) {
      write(this.clock, stamp)
      if (!motionReduced())
        this.clock.animate(
          [
            { opacity: 0.81, translate: '0 .04em' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 320, easing: 'ease-out' },
        )
    }
    write(this.round, 'Round ' + s.round)
    this.paintGems(s.gems, s.segment)
    if (settledGem !== undefined) this.showGemResult(s, settledGem)
    const total = scores(s)
    const leading = total[mine] - total[enemy]
    const zoneControl = leading > 0 ? 'mine' : leading < 0 ? 'theirs' : 'neutral'
    if (this.surface.dataset.control !== zoneControl) this.surface.dataset.control = zoneControl
    // Equal totals leave grey felt. A one-sided roll has maximum colour, even on a 1.
    const share = Math.abs(leading) / (total[0] + total[1] || 1)
    if (share !== this.glowStrength) {
      this.glowStrength = share
      this.surface.style.setProperty('--dominance', String(share))
    }
    for (const [i, side] of ([mine, enemy] as const).entries()) {
      const contender = this.control[i]
      inscribe(contender.pips, total[side])
      this.showControl(i, gem.control[side])
      contender.node.classList.toggle('ahead', i === 0 ? leading > 0 : leading < 0)
      const mood = this.acting[i].read(s, side, total)
      const fighter = this.portraitNodes[i]
      if (fighter.dataset.temper !== mood) fighter.dataset.temper = mood
      this.face(i, s.hp[side], mood === 'frenzy')
    }
    write(this.dialNumbers, seconds(remain))
    // Tied pips stop both sides earning time. They never erase a lead.
    const bank = gem.control[mine] - gem.control[enemy]
    let lead: string
    if (leading > 0) {
      lead = bank < 0 ? `You control · ${this.remoteName} leads on time` : 'You control the zone'
    } else if (leading < 0) {
      lead = bank > 0 ? `${this.remoteName} controls · You lead on time` : this.remoteName + ' controls the zone'
    } else if (bank !== 0) {
      const field = s.dice.length ? 'Dice tied' : 'Zone empty'
      lead = field + (bank > 0 ? ' · You lead on time' : ` · ${this.remoteName} leads on time`)
    } else if (s.dice.length) {
      lead = 'Dice tied · No time gained'
    } else if (s.rolling) {
      lead = 'Rolling…'
    } else {
      lead = s.spent[mine].length === s.trays[mine].length ? 'Your tray is empty' : 'Tap a die to throw'
    }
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
    const queueChanged = queueKey !== this.queueKey
    if (queueChanged) {
      this.queueKey = queueKey
      this.queueStrip.classList.toggle('occupied', !!queueKey)
      this.queueStrip.ariaLabel = queueKey
        ? 'Roll order. ' +
          pending.map((d) => (d.side === mine ? 'You' : this.remoteName) + ' ' + d.element).join(', ')
        : 'Dice tray'
      this.queueStrip.innerHTML = !queueKey
        ? ''
        : pending
            .map(
              (d, i) =>
                `<span class="queued ${team(d.side === mine)} ${!i && s.rolling ? 'rolling' : ''}" title="${d.side === mine ? 'You' : this.remoteName} · ${d.element}">${d.element === 'void' ? icon('dice') : tile(d.element)}</span>`,
            )
            .join('')
    }
    if (this.cpuSupply && (!sameList(this.supplySpent, s.spent[enemy]) || !sameList(this.supplyTray, s.trays[enemy]))) {
      this.supplyTray = s.trays[enemy].slice()
      this.supplySpent = s.spent[enemy].slice()
      this.renderSupply()
    }
    const redealt = this.localRound !== s.round || !sameList(this.localTray, s.trays[mine])
    if (redealt) {
      // Grants append to the engine hand. Rebuilding every recess from
      // scratch would move an earlier grant if a lower slot was just spent.
      const extending = this.localRound === s.round && this.localTray.length < s.trays[mine].length &&
        this.localTray.every((element, index) => element === s.trays[mine][index])
      const restored = this.restoredHand
      this.restoredHand = undefined
      const firstGrant = restored ? s.trays[mine].length : extending ? this.localTray.length : traySize
      this.localRound = s.round
      this.localTray = s.trays[mine].slice()
      this.trayKey = this.localTray.join() + '!' + s.round
      // Replace empty recesses with granted dice first. Keep keyboard and touch
      // labels stable even when an early grant puts a ninth die in the hand.
      if (!extending) this.traySlots = restored?.slots.slice() ?? Array.from({ length: traySize }, (_, i) => i)
      for (let extra = firstGrant; extra < s.trays[mine].length; extra++) {
        const free = this.traySlots.findIndex((n) => s.spent[mine].includes(n) && n < traySize)
        if (free < 0) this.traySlots.push(extra)
        else this.traySlots[free] = extra
      }
      this.tray.classList.toggle('extended', this.traySlots.length > traySize)
      const buttons = this.traySlots.map((slot, i) => {
        const e = s.trays[mine][slot]
        const existing = this.slots[i]
        if (existing && existing.dataset.slot === String(slot) && existing.classList.contains(e))
          return existing
        const b = document.createElement('button')
        b.className = `slot ${e}`
        b.dataset.slot = String(slot)
        b.dataset.element = e
        if (slot >= traySize) b.dataset.granted = ''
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
      this.trayResize.disconnect()
      this.trayResize.observe(this.tray)
      this.slots = buttons
      if (extending) {
        // replaceWith already seated the new die in the visible order.
        // Leave the other targets in place until the next deliberate sort.
        this.numberHand([...this.tray.querySelectorAll<HTMLButtonElement>('.slot')])
      } else if (restored?.sortedOrder) {
        const order = restored.sortedOrder.map(slot => buttons[this.traySlots.indexOf(slot)])
        this.tray.append(...order)
        this.numberHand(order)
      } else this.orderHand(s.spent[mine])
      if (restored?.scrollFraction) {
        this.scrollFraction = restored.scrollFraction
        this.tray.scrollLeft = this.scrollFraction * (this.tray.scrollWidth - this.tray.clientWidth)
      }
      this.cooldowns = this.slots.map((slot) => get('b', slot))
    }
    const reserve = !live && !this.online && s.phase === 'play' && s.elapsed === 0 && s.spent[mine].length < 3
    const kitKey =
      s.inventory[enemy].join() + ':' + s.charm[enemy] + ':' + s.charmSlot[enemy]
    if (this.kitKey !== kitKey) {
      this.kitKey = kitKey
      const side = enemy
      const bag = get('.carry.theirs', this.root)
      bag.ariaLabel = this.remoteName + '’s items'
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
    const playing = live && s.phase === 'play'
    this.holdFlight(!playing)
    const roll = s.rolling
    const inAir = roll?.rolled != null && roll.element !== 'void'
    const flightId = inAir ? -(2 + roll.slot + 16 * roll.side) : 0
    const signature =
      Number(prefs.hints) +
      ':' +
      s.dice.map((d) => d.id + ':' + d.value).join('|') +
      '!' +
      this.trayKey +
      ':' +
      flightId
    if (signature !== this.signature) {
      this.signature = signature
      // An older die can expire while the receipt is still fading.
      // Keep its number in sync without starting the animation again.
      if (this.numberedHit) {
        const { text, numbered } = describeHit(this.numberedHit, s.dice)
        write(this.flashes, text)
        if (!numbered) this.numberedHit = undefined
      }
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
        // A contact or expiry may reflow the table mid-throw. Keep its original path.
        const delivery = (this.spots.has(flightId) && this.diceView?.flight?.delivery) || this.delivery()
        this.syncDice([...s.dice, flying], {
          duration: roll.duration,
          remain: roll.remain,
          round: s.round,
          delivery,
        })
      } else this.syncDice(s.dice)
    }
    if (contacts.length) {
      // Queued throws can land before the previous glint finishes. Retire
      // its whole pair together, keeping all contacts in this update.
      this.clearContacts()
      const sources = new Set<number>()
      const losses = new Map<number, number>()
      for (const { source, target } of contacts) {
        sources.add(source)
        losses.set(target, (losses.get(target) ?? 0) + 1)
      }
      const markDie = (id: number, loss = 0) => {
        const node = this.spots.get(id)?.die
        if (!node) return
        const mark = document.createElement('i')
        mark.className = loss ? 'contact-loss' : 'contact-origin'
        mark.ariaHidden = 'true'
        if (loss) mark.textContent = '−' + loss
        node.append(mark)
        this.contactMarks.push(mark)
      }
      for (const id of sources) markDie(id)
      for (const [id, loss] of losses) markDie(id, loss)
      this.contactTimer = window.setTimeout(() => this.clearContacts(), 1420)
    }
    this.progress(s)
    const full = queueFull(s)
    const locked = (!playing && !reserve) || full
    const spentChanged = !sameList(this.localSpent, s.spent[mine])
    if (redealt || queueChanged || locked !== this.handLocked || spentChanged) {
      this.handLocked = locked
      this.localSpent = s.spent[mine].slice()
      const focused = document.activeElement
      const follow = !locked && focused instanceof HTMLButtonElement &&
        focused.parentElement === this.tray && focused.matches(':focus-visible') &&
        this.localSpent.includes(Number(focused.dataset.slot))
      this.slots.forEach((button, i) => {
        const slot = this.traySlots[i]
        const spent = s.spent[mine].includes(slot)
        const blocked = locked || spent
        if (button.disabled !== blocked) button.disabled = blocked
        if (spent !== button.classList.contains('away')) button.classList.toggle('away', spent)
        const waiting = spent && pending.some((d) => d.side === mine && d.slot === slot)
        write(this.cooldowns[i], waiting ? '…' : '')
      })
      // Native disabled buttons lose keyboard focus. Follow the visible
      // sorted order, falling back to the left only at the end of the hand.
      if (follow) {
        const dice = [...this.tray.querySelectorAll<HTMLButtonElement>('button[data-slot]')]
        const index = dice.indexOf(focused)
        const next = dice.slice(index + 1).find(die => !die.disabled)
          ?? dice.slice(0, index).reverse().find(die => !die.disabled)
        next?.focus()
      }
    }
    if (redealt || (this.localTray.length > traySize && (spentChanged || this.trayHints !== prefs.hints))) {
      this.trayHints = prefs.hints
      this.traceBonuses()
    }
    const inventory = s.inventory[mine]
    const lateVoid = playing && prefs.hints && inventory.includes('void') && missesRound(s)
    const queuedVoids = inventory.map((item, slot) => item === 'void' && voidQueued(s, mine, slot))
    const healing = inventory.includes('potion') ? potionHealing(s.hp[mine]) : 0
    const itemKey =
      inventory.join() + s.charm[mine] + ':' + s.charmSlot[mine] + playing + healing + full + lateVoid +
      queuedVoids.join() + (s.charmReserve?.[mine].join() ?? '')
    if (this.itemKey !== itemKey) {
      this.itemKey = itemKey
      inventory.forEach((item, slot) => {
        let button = this.items.children[slot] as HTMLButtonElement | undefined
        if (button?.dataset.item !== item) {
          const next = document.createElement('button')
          next.dataset.use = String(slot)
          next.dataset.item = item
          next.innerHTML = `<i class="token" aria-hidden="true"></i><span><strong>${item}</strong><small aria-hidden="true"></small></span>`
          next.onclick = () => this.act({ type: 'use', slot })
          if (button) button.replaceWith(next)
          else this.items.append(next)
          button = next
        }
        const queued = queuedVoids[slot]
        const locked =
          !playing ||
          queued ||
          item === 'feather' ||
          (item === 'potion' && s.hp[mine] === 100) ||
          (item === 'charm' && !!s.charm[mine]) ||
          (item === 'void' && full)
        const charges = s.charm[mine]
        const carried = s.charmReserve?.[mine][slot]
        const warning = item === 'void' && lateVoid && !full && !queued
        const hint = queued ? 'Queued' : warning ? 'Too late' :
          item === 'feather'
            ? 'Automatic'
            : item === 'potion' && s.hp[mine] === 100
              ? 'Full HP'
              : item === 'charm' && charges
                ? s.charmSlot[mine] === slot
                  ? `${charges} left`
                  : 'In reserve'
                : item === 'void' && full
                  ? 'Queue full'
                  : !playing
                    ? 'On hold'
                    : item === 'charm'
                      ? carried ? `Arm · ${carried} left` : 'Tap to arm'
                      : item === 'potion' ? 'Tap +' + healing + ' HP' : 'Tap to use'
        const effect = {
          potion: healing ? 'Restore ' + healing + ' HP now, up to 20 HP per potion' : 'Health is already full',
          void: warning ? 'Void stays equipped if the round ends before it lands' : 'Clear all dice when it lands',
          charm: 'Raise rolls below 3 to 3',
          feather: 'Revive with 10 HP',
        }[item]
        write(button.querySelector('small')!, hint)
        button.title = `${hint} · ${effect}`
        button.setAttribute('aria-description', button.title)
        if (button.disabled !== locked) button.disabled = locked
      })
      while (this.items.childElementCount > inventory.length) this.items.lastElementChild!.remove()
    }
    this.guide.update(s, mine, playing, this.slots, this.items, flightId)
    this.wager(s, live)
    // The resolving roll may empty the wager in this very update. Keep
    // its face with the result, without holding inputs or delaying a steal.
    if (finalFace && !s.wager?.rolls.length) {
      const result = document.createElement('i')
      result.className = 'final-face'
      result.setAttribute('role', 'img')
      result.ariaLabel = 'Final roll ' + finalFace
      result.textContent = String(finalFace)
      const target = s.wager ? get('.stake .eyebrow', this.wagerBox) : this.flashes
      target.prepend(result)
    }
  }
  private renderSupply() {
    if (!this.cpuSupply) return
    const ready = this.supplyTray.filter((_, slot) => !this.supplySpent.includes(slot))
    if (this.sorted) ready.sort((a, b) => elements.indexOf(a) - elements.indexOf(b))
    this.cpuSupply.hidden = !ready.length
    const label = `CPU reserve, ${ready.length} ${ready.length === 1 ? 'die' : 'dice'}: ${ready.join(', ')}`
    this.cpuSupply.ariaLabel = ready.length ? label : null
    this.cpuSupply.title = ready.length ? label : ''
    this.cpuSupply.innerHTML = ready.length
      ? `<span class="reserve-label" aria-hidden="true">CPU <b>${ready.length} left</b></span>${ready.map(tile).join('')}`
      : ''
  }

  handLayout(round: number): HandLayout | undefined {
    if (round !== this.localRound || (!this.sorted && !this.scrollFraction && this.localTray.length === traySize)) return
    const layout: HandLayout = { slots: this.traySlots.slice() }
    if (this.scrollFraction) layout.scrollFraction = this.scrollFraction
    if (this.sorted) layout.sortedOrder = Array.from(this.tray.children, button => Number(button.getAttribute('data-slot')))
    return layout
  }

  private sorted = false
  private orderHand(spent = this.localSpent) {
    const order = [...this.slots]
    if (this.sorted) {
      // Only regroup on a deliberate sort or a new deal. Spending a die
      // must never move another button into the path of a second tap.
      const rank = (button: HTMLButtonElement) => {
        const slot = Number(button.dataset.slot)
        return (spent.includes(slot) ? elements.length : 0) + elements.indexOf(this.localTray[slot])
      }
      order.sort((a, b) => rank(a) - rank(b))
    }
    // Keep visual, keyboard and screen-reader order identical. The slot on
    // each button still identifies the original die for the engine.
    const focused = document.activeElement
    order.forEach((button, index) => {
      const current = this.tray.children[index]
      if (current !== button) this.tray.insertBefore(button, current)
    })
    this.numberHand(order)
    if (focused instanceof HTMLButtonElement && focused.parentElement === this.tray && focused !== document.activeElement)
      focused.focus({ preventScroll: true })
  }
  private numberHand(order: HTMLButtonElement[]) {
    order.forEach((button, index) => {
      button.ariaLabel = `Throw ${button.dataset.element} die ${index + 1}`
    })
  }
  throwAt(i: number) {
    const button = this.tray.children[i] as HTMLButtonElement | undefined
    if (button && !button.disabled) this.act({ type: 'throw', slot: Number(button.dataset.slot) })
  }
  private syncDice(dice: Die[], flight?: Flight) {
    const ids = new Set(dice.map((die) => die.id))
    const animateExit = !motionReduced()
    // Sample all outgoing positions before removing anything from the flex lanes.
    // These snapshots are decorative only and never match live dice selectors.
    const exits = animateExit
      ? [...this.spots]
          .filter(([id]) => id > 0 && !ids.has(id))
          .map(([, spot]) => ({
            box: spot.die.getBoundingClientRect(),
            color: spot.node.classList[1],
            pips: spot.pips.textContent,
          }))
      : []
    if (exits.length) {
      const surface = this.surface.getBoundingClientRect()
      const fragment = document.createDocumentFragment()
      for (const { box, color, pips } of exits) {
        if (!box.width || !box.height) continue
        const ghost = document.createElement('div')
        ghost.className = 'dice-dissolve ' + color
        ghost.ariaHidden = 'true'
        ghost.style.left = box.left - surface.left + 'px'
        ghost.style.top = box.top - surface.top + 'px'
        ghost.style.width = box.width + 'px'
        ghost.style.height = box.height + 'px'
        ghost.style.setProperty('--exit-face-size', box.width + 'px')
        ghost.style.setProperty('--dissolve-time', dissolveDuration + 'ms')
        const face = document.createElement('span')
        face.textContent = pips
        ghost.append(face)
        const flecks = document.createElement('i')
        flecks.className = 'dice-flecks'
        ghost.append(flecks)
        const remove = (event: AnimationEvent) => {
          if (event.target === ghost && !event.pseudoElement) ghost.remove()
        }
        ghost.addEventListener('animationend', remove)
        ghost.addEventListener('animationcancel', remove)
        fragment.append(ghost)
      }
      this.surface.append(fragment)
    }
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
          if (die.id < 0 && flight) {
            const duration = flightDuration(flight.duration)
            node.style.setProperty('--flight-duration', duration + 'ms')
            node.style.setProperty('--flight-delay', flight.remain - duration + 'ms')
            const motion = castMotion(die.slot, die.rolled, die.side, flight.round, flight.delivery)
            node.dataset.delivery = flight.delivery
            node.style.setProperty('--release-x', (motion.origin - 0.5) * 390 + '%')
            node.style.setProperty('--release-y', motion.travel * 456 + '%')
            node.style.setProperty('--flight-spin', String(motion.spin))
            node.style.setProperty('--flight-lift', String(motion.lift))
            node.style.setProperty('--flight-turns', String(motion.turns))
            node.style.setProperty('--flight-arc', String(motion.arc))
          }
          node.innerHTML = `<div class="landing" data-id="${die.id}" role="img"><span></span></div>
            <div class="life" aria-hidden="true"><i></i></div><i class="element-tag">${icon(die.element)}</i>
            <span class="life-seconds" aria-hidden="true"></span>`
          spot = {
            node,
            die: get('.landing', node),
            pips: get('.landing span', node),
            tag: get('.element-tag', node),
            life: get('.life i', node),
            lifetime: get('.life-seconds', node),
            rollLabel: '',
            remainingSeconds: -1,
            value: -1,
          }
          lane.append(node)
          this.spots.set(die.id, spot)
        }
        const latest = die === dice.at(-1) && die.id > 0
        spot.node.classList.toggle('in-air', die.id < 0)
        spot.node.classList.toggle('latest', latest)
        spot.node.dataset.order = String(dice.indexOf(die) + 1)
        spot.tag.hidden = die.id < 0
        // A copy may expire between clock ticks. Re-label the survivor
        // immediately, even when its pips and remaining seconds are unchanged.
        const paired = die.id > 0 && own.some(other => other.id > 0 && other !== die && other.element === die.element)
        const rollLabel = paired ? 'Roll ' + spot.node.dataset.order + ', ' : ''
        if (rollLabel !== spot.rollLabel || spot.value !== die.value) {
          spot.node.title = rollLabel + die.element + ' ' + die.value
          spot.rollLabel = rollLabel
          spot.remainingSeconds = -1
        }
        if (spot.value !== die.value) {
          const caption = die.element + ' ' + die.value
          spot.die.ariaLabel = caption
          write(spot.pips, die.value)
          if (spot.value !== -1 && !motionReduced())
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
    this.diceView = { dice, flight }
    this.renderer?.update(dice, this.me, flight, animateExit)
  }
  private wager(s: State, live: boolean) {
    const w = s.wager
    const box = this.wagerBox
    if (!w || !live) {
      if (!box.hidden) {
        this.wagerMotion.exit()
        this.hand.inert = false
        box.hidden = true
      }
      this.wagerKey = ''
      return
    }
    const key = w.phase + '-' + w.turn + '-' + w.bank + '-' + w.rolls.join() + '-' +
      (w.ownerRolls?.join() ?? '') + '-' + Number(prefs.hints)
    if (this.wagerKey === key) return
    const entering = box.hidden || !this.wagerKey.startsWith(w.phase + '-' + w.turn + '-')
    if (w.phase === 'steal-turn' && !this.wagerKey.startsWith('steal-turn')) sound.accent('steal', 0.72)
    const mine = w.turn === this.me
    const offer = w.phase === 'offer'
    const steal = w.phase === 'steal-turn'
    const afterBust = steal && w.bank === 0
    const total = w.rolls.reduce((sum, n) => sum + n, 0)
    const claimant = w.owner === this.me ? 'You' : this.remoteName
    const ownerRolls = w.ownerRolls ?? []
    const ownerTotal = ownerRolls.reduce((sum, n) => sum + n, 0)
    const decision = afterBust ? 'busted' : ownerRolls.length === 3 ? 'banked' : 'held'
    const faces = ownerRolls.length > 1 ? ` (${ownerRolls.join(' + ')})` : ''
    const claim = ownerRolls.length
      ? `${claimant} ${decision} at ${ownerTotal}${faces}. `
      : afterBust ? `${claimant} went over. ` : ''
    this.wagerKey = key
    const items = {
      potion: 'Healing Potion',
      charm: 'Lucky Charm',
      feather: 'Revive Feather',
      void: 'Void Die',
    }
    const full = s.inventory[w.turn].length >= 2
    const oldFocus = box.contains(document.activeElement)
    this.hand.inert = true
    box.hidden = false
    const title = offer
      ? mine
        ? 'Take the wager?'
        : this.remoteName + ' decides'
      : mine
        ? steal
          ? full ? 'Your turn' : 'Steal the item'
          : 'Your roll'
        : this.remoteName + ' rolls'
    const goal = full ? 'win the steal' : 'steal the item'
    const instructions = 'Match the target to win. Holding early, falling short, or going over gives your rival a chance to steal.'
    const oneShort = `Roll a 1 to win. If you hold or go over, your rival must match ${w.target} exactly to steal.`
    const showTip = prefs.hints && total === w.target - 1
    const rollsLeft = ['Three rolls left.', 'Two rolls left.', 'One roll left.'][w.rolls.length]
    const baseGuide = offer
      ? full
        ? `Match ${w.target} in up to three rolls for ${w.damage} damage. Miss and your rival can steal.`
        : 'Match the target in up to three rolls to win the item and land the hit.'
      : steal
        ? (afterBust
          ? mine
            ? `Match ${w.target} exactly to ${goal}. ${rollsLeft}`
            : `${this.remoteName} must match ${w.target} to ${goal}.`
          : mine
            ? `Beat ${w.bank} without going over ${w.target} to ${goal}. ${rollsLeft}`
            : `${this.remoteName} must beat ${w.bank} without going over ${w.target} to ${goal}.`)
        : mine
          ? showTip ? oneShort : instructions
          : `${this.remoteName} must match ${w.target}. If they hold or miss, you get a chance to steal.`
    // A bust requires an exact match. A bank requires strictly more.
    // Only the public rolls and the six possible faces enter this hint.
    const lastSteal = mine && steal && w.rolls.length === 2
    const minimum = (afterBust ? w.target : w.bank + 1) - total
    const maximum = Math.min(6, w.target - total)
    const facesNeeded = minimum === maximum ? String(minimum) : `${minimum}–${maximum}`
    const guide = lastSteal && prefs.hints
      ? (minimum > maximum
        ? 'Last roll. No face can win this steal.'
        : `One roll left. You need ${facesNeeded} to ${goal}.`)
      : baseGuide
    const prize = full
      ? `${mine ? 'Your' : this.remoteName + '’s'} inventory is full. ${mine ? 'You' : 'They'} can’t keep the ${items[w.prize]}.`
      : 'Prize · ' + items[w.prize]
    const reserve = mine && steal
      ? baseGuide.replace(rollsLeft, 'Three rolls left.')
      : mine && !offer && prefs.hints ? (showTip ? instructions : oneShort) : ''
    const label = (i: number) => `Roll ${i + 1} of 3, ${w.rolls[i] ? 'showing ' + w.rolls[i] : 'unused'}`
    // Preserve focus, touch targets and settled dice between rolls of a turn.
    if (!entering && !offer) {
      get('.bet-total', box).firstChild!.nodeValue = total + ' '
      const message = get('.bet-direction', box)
      write(message, guide)
      get('.bet-reserve', box).dataset.text = reserve
      const hold = box.querySelector<HTMLButtonElement>('#hold')
      if (hold) hold.disabled = !total
      many('.bet-rolls span', box).forEach((face, i) => {
        const value = w.rolls[i]
        face.classList.toggle('fresh', i === w.rolls.length - 1)
        if (face.getAttribute('aria-label') === label(i)) return
        face.classList.toggle('empty', !value)
        face.setAttribute('aria-label', label(i))
        face.innerHTML = pipFace(value ?? 0)
      })
      return
    }
    box.innerHTML = `<article class="stake" role="region" aria-label="Wager">
      <div class="vitals"><span>You · ${s.hp[this.me]} HP</span><span>${this.remoteName} · ${s.hp[this.enemy]} HP</span></div>
      <div class="eyebrow">${steal ? 'Steal attempt' : 'Item wager'}</div>
      <h2>${title}</h2>
      <div class="bet-total">${offer ? '<span>Target</span> ' + w.target : total + ' <span>/ ' + w.target + '</span>'}</div>
      <div class="bet-rolls" role="group" aria-label="Wager rolls">${[0, 1, 2].map(i => {
        const value = w.rolls[i]
        const pose = value ? (i === w.rolls.length - 1 ? 'fresh' : '') : 'empty'
        return `<span role="img" aria-label="${label(i)}" class="${pose}">${pipFace(value ?? 0)}</span>`
      }).join('')}</div>
      <p class="bet-instructions"><span class="bet-guide" aria-live="polite">${steal && claim ? `<span class="bet-claim">${claim}</span>` : ''}<span class="bet-direction">${guide}</span><span class="bet-reserve" aria-hidden="true" data-text="${reserve}"></span></span></p>
      <small id="wager-prize">${prize}</small>
      ${
        mine
          ? `<div class="choices">${
              offer
                ? '<button id="accept" aria-describedby="wager-prize" class="action primary">Wager</button><button id="cash" class="action">Safe Strike</button>'
                : '<button id="roll" aria-describedby="wager-prize" class="action primary">Roll</button>' +
                  (steal
                    ? ''
                    : '<button id="hold" class="action" ' + (!total ? 'disabled' : '') + '>Hold</button>')
            }</div><small>${offer ? full ? `Safe Strike guarantees ${w.damage} damage.` : 'Safe Strike deals ' + w.damage + ' HP damage without a prize.' : steal ? 'Neither duelist takes damage during the steal.' : 'A bust costs no HP.'}</small>`
          : '<p>Waiting for your rival…</p>'
      }
    </article>`
    if (entering) this.wagerMotion.enter()
    if (offer && mine) typeOn(get('.stake h2', box))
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
