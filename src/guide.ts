import './hints.css'
import { counterAdvice, flightContact, openingDie, usefulItem, waitingAdvice } from './hints'
import { prefs, motionReduced } from './preferences'
import type { Side, State } from './types'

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
  expiry: 'Their die is about to expire.',
  secure: 'Gem secured. Save your dice.',
  lost: 'Save a die for the next gem.',
}
const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

export class TableGuide {
  private marked?: HTMLButtonElement
  private recommended?: HTMLButtonElement
  private recipient?: HTMLElement
  private note: HTMLElement
  constructor(private zone: HTMLElement) {
    this.note = document.createElement('span')
    this.note.className = 'opening-note'
    this.note.id = 'opening-tip'
    this.note.setAttribute('role', 'status')
    zone.append(this.note)
  }
  update(s: State, side: Side, live: boolean, dice: HTMLButtonElement[], items: HTMLElement) {
    const active = live && prefs.hints
    const item = active && s.inventory[side].length ? usefulItem(s, side) : undefined
    const nextItem = item
      ? (items.querySelector<HTMLButtonElement>(`button[data-item="${item}"]:enabled`) ?? undefined)
      : undefined
    if (nextItem !== this.recommended) {
      this.recommended?.classList.remove('recommended')
      nextItem?.classList.add('recommended')
      this.recommended = nextItem
    }
    const advice = active ? waitingAdvice(s, side) : undefined
    const counter = active && !advice ? counterAdvice(s, side) : undefined
    const index = counter?.slot ?? (active && !advice ? openingDie(s, side) : undefined)
    const next =
      index === undefined
        ? undefined
        : dice.find((button) => !button.disabled && Number(button.dataset.slot) === index)
    const flight = active ? flightContact(s) : undefined
    const contact = flight?.target ?? (next ? counter?.target : undefined)
    const recipient = contact
      ? this.zone.querySelector<HTMLElement>(`.landing[data-id="${contact.id}"]`) ?? undefined
      : undefined
    if (this.recipient !== recipient) {
      this.recipient?.classList.remove('counter-recipient')
      this.recipient?.removeAttribute('aria-describedby')
      recipient?.classList.add('counter-recipient')
      recipient?.setAttribute('aria-describedby', this.note.id)
      this.recipient = recipient
    }
    const face = flight?.roll.element ?? (index === undefined ? '' : s.trays[side][index])
    let message = advice ? waitMessages[advice] : ''
    if (contact) message = `${capitalize(face)} counters ${capitalize(contact.element)}.`
    else if (next) message = `Try ${capitalize(face)} to start.`
    if (this.note.textContent !== message) {
      const previous = this.note.textContent
      this.note.textContent = message
      if (previous && message && !motionReduced()) {
        this.note.animate([{ opacity: .46 }, { opacity: 1 }], { duration: 230, easing: 'ease-out' })
      }
    }
    this.note.classList.toggle('wait-note', Boolean(advice))
    next?.classList.toggle('counter', Boolean(recipient))
    if (this.marked === next) return
    this.marked?.querySelector('.suggestion')?.remove()
    this.marked?.classList.remove('mark-left', 'counter')
    this.marked?.removeAttribute('aria-describedby')
    this.marked = next
    if (next) {
      next.setAttribute('aria-describedby', this.note.id)
      next.classList.toggle('mark-left', dice.indexOf(next) % 4 >= 2)
      next.insertAdjacentHTML('beforeend', hand)
    }
  }
}
