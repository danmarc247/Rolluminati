import { motionReduced } from './preferences'
import { sound } from './sound'

/** Reveal a single line of real text by its measured letter boundaries. */
export function typeOn(heading: HTMLElement): void {
  if (document.hidden || motionReduced() || !heading.animate || !heading.textContent?.trim()) return
  const ink = document.createElement('span')
  ink.style.display = 'inline-block'
  const text = document.createTextNode(heading.textContent)
  ink.append(text)
  heading.replaceChildren(ink)
  const bounds = ink.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(ink)
  if (range.getClientRects().length !== 1 || bounds.width <= 0) return

  const stops: number[] = []
  let index = 0
  for (const letter of text.data) {
    index += letter.length
    if (!letter.trim()) continue
    range.setEnd(text, index)
    const right = range.getBoundingClientRect().right
    stops.push(Math.max(0, bounds.right - right))
  }
  if (stops.length < 2) return
  // Leave the heading's line box and focus ring intact. The accessible name
  // always comes from the complete text in the span.
  const length = Math.min(700, 24 * stops.length + 330)
  const motion = ink.animate(
    stops.map((right, n) => ({
      clipPath: n === stops.length - 1 ? 'inset(-.35em -.3em)' : `inset(-.35em ${right}px -.35em -.3em)`,
      easing: 'steps(1, end)',
    })),
    { duration: length },
  )
  const started = performance.now()
  const current = () =>
    heading.isConnected && !document.hidden && !motionReduced() && (heading.closest('dialog')?.open ?? true)
  const contacts: number[] = []
  const check = () => {
    if (!current()) motion.cancel()
  }
  const observer = new MutationObserver(check)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', check)
  motion.onfinish = motion.oncancel = () => {
    contacts.forEach((contact) => window.clearTimeout(contact))
    observer.disconnect()
    document.removeEventListener('visibilitychange', check)
  }
  // Two optional contacts leave space for the actual wager and result cues.
  for (const delay of [length * 0.39, length * 0.94]) {
    const play = () => {
      if (!current()) motion.cancel()
      else if (motion.playState === 'running' && performance.now() - started - delay < 80) sound.letter()
    }
    contacts.push(window.setTimeout(play, delay))
  }
}
