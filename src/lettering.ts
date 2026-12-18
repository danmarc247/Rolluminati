import { motionReduced, prefs } from './preferences'
import { write } from './ui'

const flights = new WeakMap<HTMLElement, Animation>()
export function interruptInscription(node: HTMLElement) {
  flights.get(node)?.cancel()
  flights.delete(node)
}

// Keep only the current value in each accessible score and live region.
export function inscribe(
  node: HTMLElement,
  text: string | number,
  kind: 'tally' | 'call' | 'reward' = 'tally',
) {
  if (node.textContent === String(text)) return
  const previous = node.textContent
  const animate = !document.hidden && !motionReduced()
  interruptInscription(node)
  write(node, text)
  if (!previous || !animate) return
  // A new total is actionable immediately, even during consecutive throws.
  if (kind === 'tally') {
    const rising = parseFloat(String(text)) > parseFloat(previous)
    const motion = node.animate(
      [
        { translate: '0 0' },
        { translate: rising ? '0 -1px' : '0 1px', offset: 0.32,
          textShadow: '0 1px 3px #090703, 0 0 6px #ffdb9170' },
        { translate: '0 0' },
      ],
      { id: 'tally-change', duration: 360, easing: 'ease-in-out' },
    )
    flights.set(node, motion)
    return
  }
  const time = kind === 'reward' ? 690 : 510
  const motion = node.animate(
    [
      { opacity: 0.08, translate: '0 6px', textShadow: '0 0 10px #ffdb91' },
      { opacity: 1, translate: '0 -0.5px', textShadow: '0 0 6px #f4bc7199', offset: 0.61 },
      { opacity: 1, translate: '0 0', textShadow: '0 1px 5px #090703' },
    ],
    { duration: time, easing: 'cubic-bezier(.16,.71,.26,1)' },
  )
  flights.set(node, motion)
  scatter(node, kind === 'reward' ? 6 : 3)
}

export function scatter(anchor: HTMLElement, count: number) {
  if (document.hidden || motionReduced() || !anchor.isConnected || !anchor.parentElement) return
  const layer = document.createElement('span')
  layer.className = 'ink-sparks'
  layer.ariaHidden = 'true'
  // Mount on the parent. Score writes and Polite live regions stay independent.
  anchor.parentElement.append(layer)
  const day = prefs.cover === 'vitrail'
  for (let n = 0; n < count; n++) {
    const grain = document.createElement('i')
    const left = n % 2 === 0
    const radius = 19 + Math.random() * 12
    grain.style.left = 50 + (left ? -radius : radius) + '%'
    if (day) grain.style.background = '#f5fff0'
    layer.append(grain)
    const length = 640 + Math.random() * 365
    grain.animate(
      [
        { opacity: 0, translate: '0 4px', scale: 0.2 },
        { opacity: 0.68, offset: 0.34, scale: 0.75 },
        {
          opacity: 0,
          translate: `${(left ? -1 : 1) * (9 + Math.random() * 16)}px -${7 + Math.random() * 14}px`,
          scale: 0.12,
        },
      ],
      { duration: length, delay: 35 + n * 38, easing: 'ease-out', fill: 'both' },
    )
  }
  window.setTimeout(() => layer.remove(), 1080 + count * 38)
}
