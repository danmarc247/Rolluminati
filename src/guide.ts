import './hints.css'
import { preferredCharm } from './charm-choice'
import { counterAdvice, duplicateNumber, flightContact, flightShield, leadLasts, openingDie, usefulItem, voidSavesLead, waitingAdvice } from './hints'
import { prefs, motionReduced } from './preferences'
import { roundDuration, segmentDuration, type Side, type State } from './types'

// One small chased brass pointer, inside the button so it never consumes a tap.
const hand = `<svg class="suggestion" viewBox="0 0 56 40" aria-hidden="true" focusable="false">
  <defs><linearGradient id="guiding-brass" x2="0.24" y2="1">
    <stop stop-color="#71411a"/><stop offset=".18" stop-color="#fec46c"/><stop offset=".46" stop-color="#fff5c3"/>
    <stop offset=".68" stop-color="#dea14d"/><stop offset="1" stop-color="#804218"/>
  </linearGradient></defs>
  <g transform="rotate(-17 27 19)" stroke-linejoin="round">
    <path d="M1 20 Q17 13 25 3 Q25 10 21 15 H41 Q47 9 54 20 Q47 31 41 25 H21 Q25 30 25 37 Q17 27 1 20Z"
      fill="url(#guiding-brass)" stroke="#643512" stroke-width="2"/>
    <path d="M5 20 Q16 15 23 7 L16 20 H44" fill="#ffefb8" stroke="#fff5b8" stroke-width="1"/>
    <path d="M5 20 Q16 25 23 33 L16 20 H44" fill="#ac632b" stroke="#88471b" stroke-width="1"/>
    <circle cx="46" cy="20" r="4.3" stroke="#ffe0a2" fill="#963423"/>
    <circle cx="45" cy="19" r="1.25" fill="#ffd7a0"/>
  </g>
</svg>`

const waitMessages = {
  healVoid: 'Use Potion, then Void.',
  healCounter: 'Potion, then counter.',
  healNow: 'Knockout risk · Use Potion.',
  clearNow: 'Void can stop a knockout.',
  danger: 'Knockout risk this gem.',
  contest: 'Limit their time.',
  rescue: 'Void prevents a fatal tie.',
  secure: 'Gem secured. Save your dice.',
  lost: 'Save a die for the next gem.',
  lastLead: 'Your gem. More time adds power.',
  lastLoss: 'Their gem. Limit their time.',
  late: 'New throws won’t land in time.',
}
const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

export class TableGuide {
  private suggested?: HTMLButtonElement
  private marked?: HTMLButtonElement
  private recommended?: HTMLButtonElement
  private expiring?: HTMLElement
  private recipient?: HTMLElement
  private source?: HTMLElement
  private note: HTMLElement
  private message = ''
  private shield?: { id: number; prefix: string; suffix: string; round: number; until: number }
  constructor(zone: HTMLElement, private spots: ReadonlyMap<number, { die: HTMLElement }>) {
    this.note = document.createElement('span')
    this.note.className = 'opening-note'
    this.note.id = 'opening-tip'
    this.note.setAttribute('role', 'status')
    zone.append(this.note)
  }
  update(s: State, side: Side, live: boolean, dice: HTMLButtonElement[], items: HTMLElement, flightId: number) {
    const active = live && prefs.hints
    const rescue = active && voidSavesLead(s, side)
    const advice = rescue ? 'rescue' : active ? waitingAdvice(s, side) : undefined
    const saving = typeof advice === 'object' && 'saveSlot' in advice
    const explainItem = rescue || advice === 'clearNow' || advice === 'healNow'
      || advice === 'healVoid' || advice === 'healCounter'
    let item: ReturnType<typeof usefulItem>
    if (rescue || advice === 'clearNow') item = 'void'
    else if (explainItem) item = 'potion'
    else if (active && !saving && advice !== 'contest' && advice !== 'danger' && s.inventory[side].length) item = usefulItem(s, side)
    let nextItem: HTMLButtonElement | undefined
    if (item) {
      const slot = item === 'charm' ? preferredCharm(s, side) : s.inventory[side].indexOf(item)
      const child = items.children[slot]
      if (child instanceof HTMLButtonElement && child.dataset.item === item && !child.disabled) {
        nextItem = child
      }
    }
    if (nextItem !== this.recommended) {
      this.recommended?.classList.remove('recommended')
      this.recommended?.removeAttribute('aria-describedby')
      nextItem?.classList.add('recommended')
      this.recommended = nextItem
    }
    const clock = typeof advice === 'object' && !saving ? this.spots.get(advice.id)?.die : undefined
    if (clock !== this.expiring) {
      this.expiring?.classList.remove('expiry-guide')
      this.expiring?.removeAttribute('aria-details')
      this.expiring = clock
      clock?.classList.add('expiry-guide')
    }
    const counter = active && (!advice || advice === 'contest') ? counterAdvice(s, side) : undefined
    const hold = counter && advice !== 'contest' && leadLasts(s, side)
    const index = saving ? advice.saveSlot : hold ? undefined : counter?.slot ?? (active && !advice ? openingDie(s, side) : undefined)
    const next =
      index === undefined
        ? undefined
        : dice.find((button) => !button.disabled && Number(button.dataset.slot) === index)
    const flight = active ? flightContact(s) : undefined
    const block = active && !flight && s.rolling ? flightShield(s) : undefined
    const contact = flight?.target ?? (next ? counter?.target : undefined)
    const recipient = block ? this.spots.get(block.shield.id)?.die
      : contact ? this.spots.get(contact.id ?? flightId)?.die : undefined
    // When the incoming die is weaker, the counter comes from an
    // already seated die. Lift that specific roll number above its peers.
    const sourceId = flight && 'id' in flight.source ? flight.source.id : null
    const sourceNumber = duplicateNumber(s.dice, sourceId)
    const sourceDie = sourceNumber && sourceId !== null ? this.spots.get(sourceId)?.die : undefined
    if (this.source !== sourceDie) {
      this.source?.classList.remove('counter-source')
      this.source?.removeAttribute('aria-details')
      sourceDie?.classList.add('counter-source')
      sourceDie?.setAttribute('aria-details', this.note.id)
      this.source = sourceDie
    }
    if (this.recipient !== recipient) {
      this.recipient?.classList.remove('counter-recipient', 'silver-shield')
      if (this.recipient !== sourceDie) this.recipient?.removeAttribute('aria-details')
      recipient?.classList.add(block ? 'silver-shield' : 'counter-recipient')
      recipient?.setAttribute('aria-details', this.note.id)
      this.recipient = recipient
    }
    if (nextItem && nextItem.hasAttribute('aria-describedby') !== explainItem) {
      if (explainItem) nextItem.setAttribute('aria-describedby', this.note.id)
      else nextItem.removeAttribute('aria-describedby')
    }
    const face = flight?.source.element ?? (index === undefined ? '' : s.trays[side][index])
    if (clock && clock.getAttribute('aria-details') !== this.note.id) clock.setAttribute('aria-details', this.note.id)
    let message = saving ? '' : typeof advice === 'object'
      ? `Wait · their ${capitalize(advice.element)}${duplicateNumber(s.dice, advice.id)} expires.`
      : advice ? waitMessages[advice] : ''
    if (hold) {
      // Owning the zone now doesn't mean leading on banked seconds.
      message = (s.segment + 1) * segmentDuration === roundDuration
        ? 'Fresh dice next round.'
        : `Keep ${capitalize(s.trays[side][counter.slot])} for a reply.`
    }
    const number = contact ? duplicateNumber(s.dice, contact.id) : ''
    if (flight && contact) {
      const owner = flight.source.side === side ? 'Your' : 'Their'
      const other = flight.source.side === side ? 'their' : 'your'
      const source = owner + ' ' + capitalize(face) + sourceNumber
      const target = other + ' ' + capitalize(contact.element) + number
      message = contact.value === 1 ? `${source} removes ${target}` : `${source} → ${target} −1`
    } else if (contact) {
      const target = capitalize(contact.element) + number
      if (advice === 'contest') message = `${capitalize(face)} vs ${target} · KO risk`
      else if (contact.value === 1) message = `${capitalize(face)} removes ${target}.`
      else if (number) message = `${capitalize(face)} → ${target} −1.`
      else message = `${capitalize(face)} counters ${target}.`
    } else if (next && saving) message = `Try ${capitalize(face)} · Save Void.`
    else if (next) message = `Try ${capitalize(face)} to start.`
    // Keep the explanation readable after the glow ends. Use duel time so
    // pauses freeze the hold, and a new hint or throw takes priority.
    const previousShield = this.shield
    if (block && s.rolling) {
      const die = block.protectedDie
      if (previousShield?.id !== die.id || previousShield.round !== s.round) {
        const ours = die.side === side
        // At an exact boundary the engine resolves the gem before landing.
        const landing = s.elapsed + s.rolling.remain
        const gemEnd = (Math.floor(landing / segmentDuration) + 1) * segmentDuration
        this.shield = {
          id: die.id,
          prefix: `Silver shields ${ours ? 'your' : 'their'} ${capitalize(die.element)}`,
          suffix: ` from ${ours ? 'their' : 'your'} ${capitalize(block.element)}.`,
          round: s.round,
          until: Math.min(landing + 1500, gemEnd, die.expires, block.shield.expires),
        }
      }
    } else if (previousShield && (!active || message || s.rolling || s.queue.length || s.phase !== 'play' ||
        s.round !== previousShield.round || s.elapsed >= previousShield.until)) {
      this.shield = undefined
    }
    const shield = this.shield
    if (shield) {
      // The order badge can change when an older die expires after landing.
      message = shield.prefix + duplicateNumber(s.dice, shield.id) + shield.suffix
    }
    if (previousShield || shield)
      this.note.classList.toggle('shield-fade', !!shield && shield.until - s.elapsed <= 260)
    if (!!previousShield !== !!shield) this.note.classList.toggle('shield-note', !!shield)
    const changed = this.message !== message
    this.message = message
    this.note.classList.toggle('wait-note', Boolean(advice || hold || shield))
    if (this.suggested !== next || changed || this.marked?.disabled) {
      this.suggested = next
      this.alignHint(!!shield && shield === previousShield)
    }
    this.marked?.classList.toggle('counter', Boolean(recipient))
  }

  private pointTo(next?: HTMLButtonElement) {
    if (this.marked === next) return
    this.marked?.querySelector('.suggestion')?.remove()
    this.marked?.classList.remove('mark-left', 'counter')
    this.marked?.removeAttribute('aria-describedby')
    this.marked = next
    if (next) {
      next.classList.toggle('counter', Boolean(this.recipient))
      next.setAttribute('aria-describedby', this.note.id)
      next.insertAdjacentHTML('beforeend', hand)
    }
  }

  // Read geometry only on a new suggestion, a scroll, a sort or a resize.
  // Never scroll the player's hand out from under a finger.
  alignHint(renumbering = false) {
    let button = this.suggested
    let swipe = ''
    let message = this.message
    if (button?.parentElement) {
      const tray = button.parentElement.getBoundingClientRect()
      let die = button.getBoundingClientRect()
      // Equivalent dice have no value until thrown. Prefer a fully visible
      // copy over asking for a swipe, even after sorting or rotating.
      if (die.left < tray.left - 2 || die.right > tray.right + 2) {
        const copies = button.parentElement.querySelectorAll<HTMLButtonElement>(
          `button[data-element="${button.dataset.element}"]:enabled`,
        )
        for (const copy of copies) {
          const rect = copy.getBoundingClientRect()
          if (rect.left >= tray.left - 2 && rect.right <= tray.right + 2) {
            button = copy
            die = rect
            break
          }
        }
      }
      this.pointTo(button)
      const clippedLeft = die.left < tray.left - 2
      const clippedRight = die.right > tray.right + 2
      button.classList.toggle('mark-left', die.left - tray.left > tray.right - die.right)
      if (clippedLeft || clippedRight) {
        swipe = clippedLeft ? 'right' : 'left'
        message += ' Swipe ' + swipe + '.'
      }
    }
    else this.pointTo()
    if (this.note.textContent === message) return
    if (swipe) this.note.dataset.swipe = swipe
    else delete this.note.dataset.swipe
    const previous = this.note.textContent
    this.note.textContent = message
    if (previous && message && !renumbering && !motionReduced()) {
      this.note.animate([{ opacity: .46 }, { opacity: 1 }], { duration: 230, easing: 'ease-out' })
    }
  }
}
