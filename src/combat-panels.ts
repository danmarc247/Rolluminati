import { combatPanelIn, combatPanelOut, copyPanelStyles, panelMotionAllowed } from './panel-motion'
import './combat-panels.css'

const easing = 'cubic-bezier(.22,.62,.34,1)'

export class WagerPanelMotion {
  private entrance?: Animation
  private departure?: HTMLElement

  constructor(private readonly box: HTMLElement) {}

  enter() {
    this.stop()
    if (!panelMotionAllowed()) return
    this.entrance = this.box.animate(
      [{ opacity: 0.84, translate: '0 2px' }, { opacity: 1, translate: '0 0' }],
      { duration: combatPanelIn, easing },
    )
  }

  exit() {
    if (!panelMotionAllowed()) return this.stop()
    const { box } = this
    const board = box.closest('.board')
    const bounds = box.getBoundingClientRect()
    const opacity = getComputedStyle(box).opacity
    this.stop()
    if (!board || !bounds.width || !bounds.height) return

    // Keep a presentation-only view under the upcoming result dialog. The
    // real wager can hide immediately, and no outgoing controls can take focus.
    const host = document.createElement('div')
    host.dataset.wagerDeparture = ''
    host.ariaHidden = 'true'
    host.inert = true
    try {
      const shadow = host.attachShadow({ mode: 'closed' })
      copyPanelStyles(shadow)
      const style = document.createElement('style')
      style.textContent =
        '*, *::before, *::after { animation: none !important; transition: none !important; pointer-events: none !important; } ' +
        '[data-wager-frame]::before, [data-wager-frame]::after { display: none !important; }'
      const frame = board.cloneNode(false) as HTMLElement
      frame.dataset.wagerFrame = ''
      frame.style.display = 'contents'
      const copy = box.cloneNode(true) as HTMLElement
      copy.style.cssText = `position:fixed;inset:auto;top:${bounds.top}px;left:${bounds.left}px;
        width:${bounds.width}px;height:${bounds.height}px;margin:0;box-sizing:border-box;opacity:${opacity}`
      frame.append(copy)
      shadow.append(style, frame)
      board.append(host)
      const fade = host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: combatPanelOut, easing })
      this.departure = host
      fade.onfinish = fade.oncancel = () => {
        if (this.departure !== host) return
        host.remove()
        this.departure = undefined
      }
    } catch {
      // Presentation is optional. Native wager dismissal still runs now.
      host.remove()
    }
  }

  stop() {
    this.entrance?.cancel()
    this.entrance = undefined
    this.departure?.remove()
    this.departure = undefined
  }
}
