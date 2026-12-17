import { motionReduced } from './preferences'
import './impact.css'

const activePulses = new WeakMap<HTMLElement, Animation>()

export function portraitImpact(frame: HTMLElement, damage: number): void {
  if (damage <= 0 || motionReduced() || document.hidden) return

  activePulses.get(frame)?.cancel()
  const ring = document.createElement('span')
  ring.className = 'portrait-impact'
  ring.setAttribute('aria-hidden', 'true')
  frame.append(ring)

  const strength = .4 + Math.min(damage / 23, 1) * .54
  const pulse = ring.animate(
    [
      { opacity: 0, scale: '.985', easing: 'cubic-bezier(.15,.55,.3,1)' },
      { opacity: strength, scale: '1', offset: .24, easing: 'cubic-bezier(.22,.62,.32,1)' },
      { opacity: 0, scale: '1.035' },
    ],
    { duration: 540 },
  )
  pulse.id = 'portrait-impact'
  activePulses.set(frame, pulse)
  pulse.onfinish = pulse.oncancel = () => {
    ring.remove()
    if (activePulses.get(frame) === pulse) activePulses.delete(frame)
  }
}
