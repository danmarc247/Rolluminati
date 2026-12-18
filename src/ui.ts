import { motionReduced, prefs } from './preferences'
import { typeOn } from './type-on'
import { relief } from './relief'
import { sound } from './sound'
import { bringInPanel, finishPanelMotion, retirePanel } from './panel-motion'

export const stage = document.querySelector<HTMLElement>('#stage')!
export const panel = document.querySelector<HTMLDialogElement>('#panel')!
export const get = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) =>
  root.querySelector<T>(selector)!
export const many = (selector: string, root: ParentNode = document) => [
  ...root.querySelectorAll<HTMLElement>(selector),
]
export const on = (selector: string, action: () => void, root: ParentNode = document) => {
  get(selector, root).onclick = action
}
export function write(el: HTMLElement, value: string | number) {
  if (el.textContent !== String(value)) el.textContent = String(value)
}
let noticeTimer: number
export function notify(message: string) {
  const toast = get('#notice')
  write(toast, message)
  toast.classList.add('show')
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => toast.classList.remove('show'), 2200)
}

export function popup(
  title: string,
  html: string,
  exit: (() => void) | null = () => closePanel(),
  label = '',
  wide = false,
) {
  extinguish()
  const replacing = panel.open
  if (replacing && !drawingScene && !scenePending) retirePanel(panel)
  else finishPanelMotion()
  panel.className = wide ? 'wide' : ''
  panel.innerHTML = `<article>
  <button id="panel-sky" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button>
  ${exit ? `<button id="close" class="round" aria-label="Close"></button>` : ''}
  ${label ? `<div class="eyebrow">${label}</div>` : ''}
  <h2 id="heading" tabindex="-1">${title}</h2>${html}</article>`
  on('#panel-sky', () => {
    const source = stage.querySelector<HTMLButtonElement>('#eclipse,#cast-sky,#light')
    if (!source || source.disabled) return
    source.click()
    const toggle = get<HTMLButtonElement>('#panel-sky')
    toggle.disabled = true
    window.setTimeout(() => (toggle.disabled = false), motionReduced() ? 1 : 3600)
  })
  panel.oncancel = (e) => {
    e.preventDefault()
    exit?.()
  }
  if (exit) on('#close', exit, panel)
  panel.onclick = (e) => {
    if (e.target === panel) exit?.()
  }
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
  const heading = get('#heading')
  heading.focus({ preventScroll: true })
  if (label === 'Wager result' || title === 'Victory' || title === 'Defeat') typeOn(heading)
  if (!drawingScene && !scenePending) bringInPanel(panel, replacing)
}

export function closePanel() {
  if (!panel.open) return
  extinguish()
  if (drawingScene || scenePending) finishPanelMotion()
  else retirePanel(panel, true)
  panel.close()
}
document.addEventListener(
  'click',
  (event) => {
    const button = (event.target as HTMLElement).closest('button')
    if (!button || button.disabled || button.matches('#folio-sky[aria-disabled=true]')) return
    sound.unlock(
      button.matches('#eclipse,#cast-sky,#light,#panel-sky,#folio-sky')
        ? button.ariaLabel === 'Switch to day'
        : undefined,
    )
    if (
      button.matches(
        '.slot,#roll,#eclipse,#cast-sky,#light,#panel-sky,#folio-sky,.animal,[data-use],.atelier-roll',
      )
    )
      return
    if (
      button.matches('#settings,#options') ||
      (button.matches('#close,#done,#gallery') && panel.querySelector('.options'))
    )
      return
    if (button.matches('[role=switch],#sound,#music')) sound.control('switch')
    else if (button.matches('[data-level],[data-pick],[data-item],.edit-grid button,[data-field]'))
      sound.control('notch')
    else if (button.matches('#close,#back-home,#return,#done,#leave,#exit,#save-exit,.atelier-back'))
      sound.control('back')
    else if (button.matches('#solo,#duel,#begin,#new,#continue,#create,#learn,#again,#art')) sound.control('enter')
    else sound.control('brass')
  },
  true,
)

/** A small, bounded highlight follows a pointer, touch, or keyboard focus.
 * The game loop never measures every control for this effect. */
let lit: HTMLElement | undefined
let lamp: HTMLElement | undefined
let box: DOMRect | undefined
let hoverTimer = 0
let touchTimer = 0
let frame = 0
let touchActive = false
let keyboardActive = false
const reducedRelief = matchMedia('(prefers-reduced-motion: reduce)')
function extinguish() {
  clearTimeout(hoverTimer)
  clearTimeout(touchTimer)
  cancelAnimationFrame(frame)
  frame = 0
  touchActive = false
  keyboardActive = false
  relief.clear()
  if (lamp) {
    const old = lamp
    old.classList.remove('lit')
    window.setTimeout(() => old.remove(), 460)
  }
  lit = lamp = box = undefined
}
function highlight(e: PointerEvent | FocusEvent) {
  const target = e.target instanceof Element ? e.target : null
  const node = target?.closest<HTMLElement>(
    'button:enabled,[role=button]:not([aria-disabled=true]),[role=switch]:not([aria-disabled=true]),.jewel,.fighter .faces,.level',
  )
  const mouse = e instanceof PointerEvent && e.pointerType === 'mouse'
  const focus = e.type === 'focusin'
  if (focus && (!node || !target?.matches(':focus-visible'))) return
  const still = document.documentElement.classList.contains('still') || reducedRelief.matches
  if (node !== lit) {
    extinguish()
    if (!node) return
    lit = node
    if (mouse && !node.matches('.animal,.slot,.faces,#eclipse,#cast-sky,#light,#panel-sky,#folio-sky'))
      hoverTimer = window.setTimeout(() => {
        if (node.isConnected && node.matches(':hover')) sound.control('hover')
      }, 170)
    if (still) return
    box = node.getBoundingClientRect()
    lamp = document.createElement('span')
    lamp.className = 'reflection'
    lamp.ariaHidden = 'true'
    node.append(lamp)
    const current = lamp
    requestAnimationFrame(() => current.classList.add('lit'))
  }
  if (still || !node) return
  keyboardActive = focus
  relief.show(node, e)
  if (!lamp || !box) return
  if (e instanceof PointerEvent) {
    const x = (e.clientX - box.x) / Math.max(1, box.width)
    const y = (e.clientY - box.y) / Math.max(1, box.height)
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        if (!lamp) return
        lamp.style.translate = `${Math.round(75 * x - 38)}% ${Math.round(53 * y - 36)}%`
      })
    if (!mouse) {
      touchActive = true
      clearTimeout(touchTimer)
      touchTimer = window.setTimeout(extinguish, 650)
    }
  }
}
document.addEventListener('pointermove', highlight, { passive: true })
document.addEventListener('pointerdown', highlight, { passive: true })
document.addEventListener('pointerout', (e) => {
  // Layout changes can emit pointer boundaries while the keyboard still owns
  // the highlight. Only clear a hover when the pointer leaves its own control.
  if (
    !keyboardActive &&
    !touchActive &&
    lit &&
    e.target instanceof Node &&
    lit.contains(e.target) &&
    (!(e.relatedTarget instanceof Node) || !lit.contains(e.relatedTarget))
  )
    extinguish()
})
document.addEventListener('pointercancel', () => {
  if (!keyboardActive) extinguish()
})
document.addEventListener('focusin', highlight)
document.addEventListener('focusout', (event) => {
  if (
    lit &&
    event.target instanceof Node &&
    lit.contains(event.target) &&
    (!(event.relatedTarget instanceof Node) || !lit.contains(event.relatedTarget))
  )
    extinguish()
})
document.addEventListener(
  'scroll',
  () => {
    if (!keyboardActive) extinguish()
  },
  { capture: true, passive: true },
)
reducedRelief.addEventListener('change', extinguish)
window.addEventListener('blur', extinguish)
window.addEventListener('resize', extinguish)

let sceneTransition: ViewTransition | undefined
let arrival: Animation | undefined
let scenePending = false
let drawingScene = false

export function changeScene(draw: () => void) {
  if (drawingScene) return draw()
  if (scenePending) return
  extinguish()
  finishPanelMotion()
  arrival?.cancel()
  sceneTransition?.skipTransition()

  let committed = false
  const render = () => {
    if (committed) return
    committed = true
    sound.cancelLightPreview()
    scenePending = false
    drawingScene = true
    try {
      draw()
    } finally {
      drawingScene = false
    }
  }
  if (motionReduced() || document.hidden) return render()

  const fallback = () => {
    render()
    if (motionReduced() || document.hidden) return
    arrival = stage.animate([{ opacity: 0.62 }, { opacity: 1 }], {
      duration: 380,
      easing: 'cubic-bezier(.16,.71,.26,1)',
    })
  }
  if (!document.startViewTransition) return fallback()
  scenePending = true
  const root = document.documentElement
  root.classList.add('scene-transitioning')
  let transition: ViewTransition
  try {
    transition = document.startViewTransition(render)
  } catch {
    root.classList.remove('scene-transitioning')
    return fallback()
  }
  sceneTransition = transition
  let unavailable = false
  void transition.ready.catch(() => { unavailable = true })
  const settle = () => {
    if (sceneTransition !== transition) return
    sceneTransition = undefined
    root.classList.remove('scene-transitioning')
    if (!committed || unavailable) fallback()
  }
  void transition.finished.then(settle, settle)
  // The render callback's exception remains a real application failure.
  void transition.updateCallbackDone.catch((error) => {
    if (committed) window.reportError(error)
  })
}
