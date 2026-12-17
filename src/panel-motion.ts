import { motionReduced } from './preferences'

const easing = 'cubic-bezier(.22,.62,.34,1)'
export const combatPanelIn = 140
export const combatPanelOut = 120
let sheet: CSSStyleSheet | undefined
let sheetText: string | undefined
let curtain: HTMLElement | undefined
let entrance: Animation | undefined

function clearCurtain() {
  curtain?.remove()
  curtain = undefined
}

function clearMotion() {
  entrance?.cancel()
  entrance = undefined
  clearCurtain()
}

export function panelMotionAllowed() {
  return !document.hidden && !motionReduced()
}

function reconcileMotion() {
  if (!panelMotionAllowed()) clearMotion()
}

document.addEventListener('visibilitychange', reconcileMotion)
new MutationObserver(reconcileMotion).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['class'],
})

export function copyPanelStyles(shadow: ShadowRoot) {
  if (sheetText === undefined) {
    sheetText = Array.from(document.styleSheets, (source) => {
      try {
        return Array.from(source.cssRules, (rule) => rule.cssText).join('\n')
      } catch {
        return ''
      }
    }).join('\n')
    try {
      sheet = new CSSStyleSheet()
      sheet.replaceSync(sheetText)
    } catch {
      sheet = undefined
    }
  }

  if (sheet) shadow.adoptedStyleSheets = [sheet]
  else {
    const style = document.createElement('style')
    style.textContent = sheetText
    shadow.append(style)
  }
}

function inCombat() {
  return document.querySelector('#stage > .board') !== null
}

// A closed shadow tree keeps the outgoing sheet visual. The active dialog
// is the only one in document selectors, focus order and the accessibility tree.
function snapshot(panel: HTMLDialogElement, closing: boolean) {
  const box = panel.getBoundingClientRect()
  if (!box.width || !box.height) return
  const computed = getComputedStyle(panel)
  const ghost = document.createElement('div')
  ghost.dataset.panelCurtain = ''
  ghost.ariaHidden = 'true'
  ghost.inert = true
  ghost.setAttribute('popover', 'manual')
  ghost.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:none;pointer-events:none;overflow:clip;z-index:2147483647'
  const shadow = ghost.attachShadow({ mode: 'closed' })
  copyPanelStyles(shadow)
  // Preserve body-scoped enamel selectors inside the isolated tree.
  const frame = document.createElement('body')
  frame.style.display = 'contents'
  frame.className = document.documentElement.className
  const copy = panel.cloneNode(true) as HTMLDialogElement
  // Keep the outgoing icons at their painted size even before WebKit
  // resolves the cloned dialog's shadow styles. Skip invisible fallbacks.
  const originals = panel.querySelectorAll('svg')
  copy.querySelectorAll('svg').forEach((icon, index) => {
    const source = originals[index]
    const { width, height } = source.getBoundingClientRect()
    if (!width || !height || getComputedStyle(source).visibility === 'hidden') {
      icon.remove()
      return
    }
    for (const [dimension, value] of [['width', width], ['height', height]] as const) {
      icon.setAttribute(dimension, String(value))
      icon.style.setProperty(dimension, value + 'px', 'important')
      icon.style.setProperty('max-' + dimension, value + 'px', 'important')
    }
    icon.style.overflow = 'hidden'
  })
  copy.querySelectorAll('.reflection, .specular-relief').forEach(layer => layer.remove())
  copy.ariaHidden = 'true'
  copy.removeAttribute('aria-labelledby')
  copy.style.cssText = `position:fixed;inset:auto;top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;
    margin:0;min-width:0;max-width:none;min-height:0;max-height:none;box-sizing:border-box;display:block;
    pointer-events:none;animation:none;transition:none;opacity:${computed.opacity};scale:none;translate:none`
  const still = document.createElement('style')
  still.textContent =
    '*, *::before, *::after { animation: none !important; transition: none !important; pointer-events: none !important; }'
  shadow.append(still, frame)
  if (closing) {
    const backdrop = document.createElement('div')
    backdrop.style.cssText = 'position:fixed;inset:0;background:#090806c9;backdrop-filter:blur(4px)'
    if (inCombat()) backdrop.style.opacity = getComputedStyle(panel, '::backdrop').opacity
    frame.append(backdrop)
  }
  frame.append(copy)
  document.body.append(ghost)
  try {
    if (ghost.showPopover) ghost.showPopover()
    else ghost.removeAttribute('popover')
  } catch {
    ghost.removeAttribute('popover')
  }
  copy.scrollTop = panel.scrollTop
  return ghost
}

export function retirePanel(panel: HTMLDialogElement, closing = false) {
  clearCurtain()
  if (!panel.open || !panelMotionAllowed()) return
  let ghost: HTMLElement | undefined
  try {
    ghost = snapshot(panel, closing)
  } catch {
    // Exotic stylesheet or top-layer implementations still get native dismissal.
    return
  }
  if (!ghost) return
  curtain = ghost
  const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: inCombat() ? combatPanelOut : closing ? 230 : 290,
    easing,
    fill: 'forwards',
  })
  const remove = () => {
    if (curtain === ghost) clearCurtain()
  }
  fade.onfinish = fade.oncancel = remove
}

export function bringInPanel(panel: HTMLDialogElement, replacing: boolean) {
  entrance?.cancel()
  if (!panelMotionAllowed()) return
  const combat = inCombat()
  entrance = panel.animate(
    [
      { opacity: combat ? 0.84 : replacing ? 0.48 : 0.2, translate: combat ? '0 2px' : '0 4px' },
      { opacity: 1, translate: '0 0' },
    ],
    { duration: combat ? combatPanelIn : replacing ? 290 : 250, easing },
  )
}

export function finishPanelMotion() {
  clearMotion()
}
