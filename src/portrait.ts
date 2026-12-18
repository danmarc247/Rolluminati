import './portrait.css'
import './temperament.css'
import { sound } from './sound'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let installed = false
let hovered: HTMLElement | null = null
let focused: HTMLElement | null = null
let touch: HTMLElement | null = null
let touchTimer = 0
let pendingFrame = 0
let point = { x: 0, y: 0 }

type Stroke = readonly [
  slide: number,
  nod: number,
  tilt: number,
  crest: number,
  muzzle: number,
  gaze: number,
  lookUp: number,
]

// Components are deliberately small. The crest and muzzle values move
// feathered copies of the original paint while the pupil follows the head.
const strokes = {
  listen: [0.03, -0.09, -0.34, -0.63, -0.02, -0.09, -0.16],
  glance: [0.28, -0.02, 0.1, 0.1, 0, 0.74, -0.12],
  lookBack: [-0.27, 0.03, -0.22, 0.21, -0.08, -0.71, 0.06],
  nod: [0.06, 0.48, 0.26, -0.21, 0.29, 0.2, 0.33],
  lift: [0.1, -0.45, -0.21, 0.29, 0.1, 0.28, -0.44],
  scent: [0.16, -0.09, 0.09, 0.15, -0.62, 0.41, -0.21],
  plume: [-0.05, -0.13, -0.3, 0.65, 0.04, -0.27, -0.2],
  tuck: [-0.24, 0.26, -0.29, 0.41, -0.3, -0.31, 0.3],
  ask: [0.13, -0.18, 0.46, -0.28, 0.22, 0.54, -0.28],
  weigh: [-0.16, 0.09, 0.35, -0.15, -0.09, -0.4, 0.12],
  brace: [-0.34, 0.18, -0.35, -0.24, -0.25, -0.17, 0.27],
  yield: [-0.1, 0.53, 0.23, 0.49, 0.19, -0.36, 0.44],
  exhale: [0.14, 0.14, 0.1, 0.21, 0.59, 0.08, 0.28],
  hush: [-0.07, 0.21, -0.07, -0.15, -0.12, 0.03, 0.17],
  sharpen: [0.33, -0.24, 0.38, -0.41, -0.33, 0.77, -0.33],
  recover: [0.16, -0.19, -0.17, -0.28, -0.23, 0.32, -0.05],
  invite: [0.37, -0.22, 0.58, -0.35, -0.31, 0.49, -0.21],
  bow: [0.13, 0.57, -0.31, 0.25, 0.16, -0.19, 0.45],
  present: [0.34, -0.39, -0.36, 0.44, 0.27, 0.32, -0.38],
  // A second repertoire of longer, more legible actions for the small
  // table cameos. Eye cues precede the head, with the jaw trailing.
  stalk: [0.68, -0.19, 0.43, -0.29, -0.51, 0.91, 0.08],
  sniff: [0.25, -0.61, -0.58, 0.27, -0.88, 0.34, -0.57],
  inspect: [0.22, 0.88, 0.84, 0.19, 0.64, 0.47, 0.85],
  protest: [-0.39, -0.61, -1.03, -0.57, 0.82, -0.94, 0.04],
  ruffle: [-0.22, -0.28, 0.6, -1.31, -0.27, 0.14, -0.38],
  study: [-0.21, 0.17, -1.09, 0.47, 0.1, -0.77, 0.16],
  flinch: [-0.73, 0.19, 0.44, -0.89, -0.51, -0.68, 0.56],
  grin: [0.55, -0.41, -0.89, 0.12, 1.04, 0.84, -0.63],
  doze: [-0.1, 0.95, 0.25, 0.81, 0.56, -0.52, 0.83],
  settle: [-0.41, 0.4, -0.14, 0.6, -0.36, -0.4, 0.21],
  perk: [0.12, -0.57, 0.17, -1.26, 0.11, 0.73, -0.71],
  peer: [0.63, 0.28, 0.67, -0.16, 0.41, 0.82, 0.39],
  preen: [-0.27, 0.24, 0.38, -0.43, 0.38, -0.42, 0.19],
} satisfies Record<string, Stroke>

type Motion = keyof typeof strokes
type Score = readonly [Motion, Motion, number]
type Repertoire = [Score[], Score[], Score[], Score[]]

function phrase(lead: Motion, first: Motion, second: Motion, third: Motion): Score[] {
  return [
    [lead, first, 0],
    [lead, second, 1],
    [lead, third, 2],
  ]
}

// Each mood has eight opening ideas and three different answers to each.
const scores: Repertoire = [
  [
    ...phrase('listen', 'glance', 'nod', 'scent'),
    ...phrase('glance', 'listen', 'weigh', 'lookBack'),
    ...phrase('lookBack', 'recover', 'tuck', 'lift'),
    ...phrase('nod', 'exhale', 'listen', 'ask'),
    ...phrase('lift', 'plume', 'lookBack', 'hush'),
    ...phrase('scent', 'lookBack', 'nod', 'listen'),
    ...phrase('plume', 'hush', 'glance', 'weigh'),
    ...phrase('ask', 'weigh', 'hush', 'lift'),
  ],
  [
    ...phrase('sharpen', 'glance', 'weigh', 'plume'),
    ...phrase('glance', 'brace', 'sharpen', 'nod'),
    ...phrase('lift', 'scent', 'lookBack', 'brace'),
    ...phrase('scent', 'sharpen', 'lift', 'nod'),
    ...phrase('plume', 'weigh', 'sharpen', 'ask'),
    ...phrase('nod', 'exhale', 'lift', 'brace'),
    ...phrase('brace', 'sharpen', 'recover', 'exhale'),
    ...phrase('ask', 'glance', 'plume', 'sharpen'),
  ],
  [
    ...phrase('brace', 'tuck', 'recover', 'hush'),
    ...phrase('tuck', 'listen', 'hush', 'lookBack'),
    ...phrase('yield', 'exhale', 'brace', 'recover'),
    ...phrase('lookBack', 'tuck', 'recover', 'hush'),
    ...phrase('recover', 'brace', 'listen', 'weigh'),
    ...phrase('hush', 'weigh', 'exhale', 'tuck'),
    ...phrase('exhale', 'brace', 'hush', 'recover'),
    ...phrase('weigh', 'tuck', 'yield', 'listen'),
  ],
  [
    ...phrase('yield', 'hush', 'tuck', 'exhale'),
    ...phrase('hush', 'exhale', 'listen', 'yield'),
    ...phrase('exhale', 'tuck', 'yield', 'recover'),
    ...phrase('tuck', 'hush', 'yield', 'weigh'),
    ...phrase('listen', 'tuck', 'weigh', 'hush'),
    ...phrase('weigh', 'yield', 'recover', 'exhale'),
    ...phrase('recover', 'yield', 'hush', 'lookBack'),
    ...phrase('lookBack', 'tuck', 'hush', 'exhale'),
  ],
]

const animalVoices: Motion[][] = [
  ['sniff', 'stalk', 'peer', 'grin'],
  ['study', 'ruffle', 'inspect', 'protest'],
  ['perk', 'flinch', 'sniff', 'peer'],
  ['inspect', 'study', 'settle', 'grin'],
]
const moodVoices: Motion[][] = [
  ['peer', 'inspect', 'study', 'sniff'],
  ['stalk', 'grin', 'protest', 'ruffle'],
  ['flinch', 'settle', 'inspect', 'protest'],
  ['settle', 'doze', 'flinch', 'study'],
]
const matchDecks = new Map<number, Score[]>()
function repertoire(key: number, animal: number, mood: number, light: number) {
  let deck = matchDecks.get(key)
  if (!deck) {
    const voices = animalVoices[animal],
      state = moodVoices[mood]
    deck = [...scores[mood]]
    for (const [i, lead] of [...voices, ...state].entries()) {
      // Repeated leads take a different reply. Preserve a unique physical
      // pair for every card, even when voice and mood share a motif.
      for (let j = 0; j < 3; j++) {
        const replies = scores[mood].map((entry) => entry[1])
        let start = (light * 5 + i * 3 + j) % replies.length
        while (deck.some(([l, r]) => l === lead && r === replies[start])) start = (start + 1) % replies.length
        deck.push([lead, replies[start], (i + j) % 3])
      }
    }
    matchDecks.set(key, deck)
  }
  return deck
}

const castingIdle: Score[] = [
  ['study', 'preen', 0],
  ['sniff', 'present', 1],
  ['inspect', 'bow', 2],
  ['ruffle', 'present', 1],
  ['perk', 'preen', 0],
  ['preen', 'scent', 1],
  ['ask', 'bow', 0],
  ['lookBack', 'preen', 2],
  ['weigh', 'present', 1],
  ['tuck', 'present', 0],
]
const castingAttention: Score[] = [
  ['peer', 'invite', 1],
  ['grin', 'present', 0],
  ['perk', 'bow', 2],
  ['invite', 'bow', 0],
  ['present', 'plume', 1],
  ['glance', 'invite', 2],
]
type Scene = 'match' | 'casting' | 'attention'
const gestureDecks = new Map<number, number[]>()
const lastGesture = new Map<number, number>()

function drawGesture(key: number, collection: Score[]) {
  let deck = gestureDecks.get(key)
  if (!deck?.length) {
    deck = collection.map((_, index) => index)
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const next = deck[i]
      deck[i] = deck[j]
      deck[j] = next
    }
    if (deck[deck.length - 1] === lastGesture.get(key)) deck.unshift(deck.pop()!)
    gestureDecks.set(key, deck)
  }
  const picked = deck.pop()!
  lastGesture.set(key, picked)
  return collection[picked]
}

const cast = [
  { facing: 1, pace: 1, nod: 0.92, crest: 1.03, muzzle: 1.16, lag: 0.035 },
  { facing: -1, pace: 1.11, nod: 1.15, crest: 0.78, muzzle: 1.3, lag: 0.09 },
  { facing: 1, pace: 0.87, nod: 0.74, crest: 1.42, muzzle: 0.9, lag: 0.015 },
  { facing: -1, pace: 1.22, nod: 1.08, crest: 0.62, muzzle: 0.91, lag: 0.12 },
] as const
const moods = [
  { pace: 1, strength: 1, drop: 0 },
  { pace: 0.83, strength: 1.17, drop: -0.08 },
  { pace: 1.18, strength: 0.84, drop: 0.17 },
  { pace: 1.42, strength: 0.61, drop: 0.29 },
] as const
const ease = 'cubic-bezier(.36, 0, .22, 1)'
const gaze = 'cubic-bezier(.23,0,.13,1)'
const follow = 'cubic-bezier(.44,0,.29,1)'
const rest = 'cubic-bezier(.19,0,.26,1)'
// The head travels further in a full turn than in a small acknowledgment.
// Give that travel more time with diminishing returns, so a large gesture
// still feels responsive. This never changes the clock or roll duration.
function excursion([slide, nod, tilt, crest, muzzle]: Stroke) {
  return Math.hypot(slide, nod, tilt * 0.55, crest * 0.35, muzzle * 0.4)
}
const quietLeads = new Set<Motion>(['sniff', 'scent', 'exhale', 'preen', 'tuck', 'hush'])
const markedLeads = new Set<Motion>(['protest', 'perk', 'flinch', 'sharpen', 'grin', 'lift', 'settle'])

type Performance = { mood: number; light: number; scene: Scene; at: number; pausedAt?: number; animations: Animation[] }
const visibleActors = new Set<HTMLElement>()
const performing = new Map<HTMLElement, Performance>()
let nextGesture = 0

function currentMood(portrait: HTMLElement) {
  return Number(portrait.dataset.face ?? (portrait.closest('.outcome') ? 1 : 0)) & 3
}

function foreground(portrait: HTMLElement) {
  if (portrait.closest('.quick-pause')) return false
  const parent = portrait.parentElement
  if (parent?.matches('.faces, .atelier-portrait-image')) {
    const top = parent.matches('.top .faces, [data-top="true"] .atelier-portrait-image')
    const layers = parent.querySelectorAll('.portrait')
    return layers[Number(top)] === portrait
  }
  return true
}

function playGesture(portrait: HTMLElement, state: Performance, animal: number) {
  const { mood, light, scene } = state
  const key = animal * 8 + mood * 2 + light
  let score: Score
  if (scene === 'match') {
    score = drawGesture(key, repertoire(key, animal, mood, light))
  } else {
    score = drawGesture(
      100 + animal * 4 + light * 2 + Number(scene === 'attention'),
      scene === 'attention' ? castingAttention : castingIdle,
    )
  }
  const [lead, answer, rhythm] = score
  portrait.dataset.gesture = `${scene}-${lead}-${answer}`
  const a = strokes[lead]
  const b = strokes[answer]
  const actor = cast[animal]
  const style = moods[mood]
  const travel = Math.log1p(excursion(a) + excursion(b))
  const duration = Math.round(
    (2520 + rhythm * 325) *
      (0.87 + travel * 0.18) *
      actor.pace *
      style.pace *
      (light ? 0.88 : 1.15) *
      (scene === 'attention' ? 0.74 : 1) *
      (0.93 + 0.14 * Math.random()),
  )
  const strength =
    style.strength * (light ? 1.03 : 0.97) * (scene === 'attention' ? 1.65 : scene === 'match' ? 1.43 : 1.13)
  const bias = actor.facing * (light ? 1 : 0.97)
  const space = rhythm === 0 ? [0.29, 0.62] : rhythm === 1 ? [0.23, 0.72] : [0.39, 0.6]
  const print = (name: string) =>
    portrait.querySelector<HTMLElement>(`.${light ? 'portrait-day' : 'portrait-night'} .${name}`)
  const pose = portrait.querySelector<HTMLElement>('.portrait-gesture')

  function layer(
    node: HTMLElement | null,
    property: string,
    neutral: string,
    first: string,
    second: string,
    offset = 0,
    curve = ease,
  ) {
    if (!node) return
    const frames: Keyframe[] = [
      { [property]: neutral, offset: 0, easing: curve },
      { [property]: first, offset: space[0] + offset, easing: curve },
      { [property]: second, offset: space[1] + offset, easing: rest },
      { [property]: neutral, offset: 1 },
    ]
    state.animations.push(node.animate(frames, duration))
  }

  const head = ([slide, nod, tilt]: Stroke) =>
    `translate(${slide * bias * strength}%, ${(nod * actor.nod + style.drop) * strength}%) rotate(${tilt * bias * strength * 1.12}deg)`
  const crest = (stroke: Stroke) =>
    `translateY(${stroke[3] * actor.crest * strength}%) rotate(${stroke[3] * bias * actor.crest * 0.94}deg)`
  const muzzle = (stroke: Stroke) =>
    `translate(${stroke[4] * bias * actor.muzzle * strength * 0.7}%, ${stroke[4] * actor.muzzle * strength * 0.43}%) rotate(${stroke[4] * bias * actor.muzzle * 0.75}deg)`
  const iris = (stroke: Stroke) => `translate(${stroke[5] * bias * 27}%, ${stroke[6] * 19}%)`
  layer(pose, 'transform', 'none', head(a), head(b))
  layer(print('portrait-crest'), 'transform', 'none', crest(a), crest(b), actor.lag / 2, follow)
  layer(print('portrait-muzzle'), 'transform', 'none', muzzle(a), muzzle(b), actor.lag, follow)
  if (lead === 'study' || lead === 'inspect' || lead === 'doze' || lead === 'grin' || lead === 'flinch') {
    const eye = print('portrait-eye')
    if (eye)
      state.animations.push(
        eye.animate(
          [
            { scale: '1 1' },
            { scale: '1 1', offset: 0.19, easing: ease },
            {
              scale: lead === 'grin' ? '1 1.16' : lead === 'doze' ? '1 .09' : '1 .55',
              offset: 0.42,
              easing: ease,
            },
            { scale: '1 1', offset: 0.68 },
            { scale: '1 1' },
          ],
          duration,
        ),
      )
  }
  if (!portrait.hasAttribute('data-attentive')) {
    layer(print('portrait-iris'), 'transform', 'none', iris(a), iris(b), -0.13, gaze)
  }
  if (animal === 3 && mood < 2) {
    layer(print('portrait-lens'), 'opacity', '0', light ? '.26' : '.33', '.06', 0.01)
  }
  // A quiet physical detail on an occasional pose. Direct selections have
  // their own sound. Gallery studies, hidden layers and menus stay silent.
  const accent = quietLeads.has(lead) ? 'quiet' : markedLeads.has(lead) ? 'marked' : null
  if (accent && scene !== 'attention' && portrait.closest('.casting .animal,.board.live .fighter')) {
    const phrase = portrait.dataset.gesture
    sound.whisper(animal, {
      accent,
      peakMs: duration * (space[0] + (accent === 'quiet' ? actor.lag : 0)),
      active: () =>
        portrait.isConnected &&
        performing.get(portrait) === state &&
        portrait.dataset.gesture === phrase &&
        foreground(portrait) &&
        motionAllowed(),
    })
  }
  return duration
}

function stopGesture(portrait: HTMLElement, state: Performance) {
  for (const animation of state.animations) animation.cancel()
  state.animations.length = 0
  delete portrait.dataset.gesture
}

function easeToRest(portrait: HTMLElement, state: Performance) {
  const transforms = state.animations.flatMap((animation) => {
    const node = animation.effect instanceof KeyframeEffect ? animation.effect.target : null
    if (!(node instanceof HTMLElement)) return []
    const property = node.matches('.portrait-lens')
      ? 'opacity'
      : node.matches('.portrait-eye')
        ? 'scale'
        : 'transform'
    return [
      { node, property, from: getComputedStyle(node)[property], to: property === 'opacity' ? '0' : 'none' },
    ]
  })
  stopGesture(portrait, state)
  return transforms.map(({ node, property, from, to }) =>
    node.animate([{ [property]: from }, { [property]: to }], { duration: 250, easing: ease }),
  )
}

function tickGestures() {
  nextGesture = 0
  if (!motionAllowed() || document.hidden) return
  const now = performance.now()
  let next = Infinity
  for (const [portrait, state] of performing) {
    if (!portrait.isConnected || state.pausedAt !== undefined) continue
    if (state.at <= now) {
      stopGesture(portrait, state)
      const animal = Number(portrait.dataset.animal) & 3
      state.at =
        now +
        playGesture(portrait, state, animal) +
        (state.scene === 'attention' ? 310 : 620) +
        ((animal * 317 + state.mood * 131) % 950)
    }
    next = Math.min(next, state.at)
  }
  if (Number.isFinite(next)) nextGesture = window.setTimeout(tickGestures, Math.max(50, next - now))
}

function reconcileGestures() {
  window.clearTimeout(nextGesture)
  nextGesture = 0
  const allowed = motionAllowed() && !document.hidden
  const light = Number(document.documentElement.classList.contains('daylight'))
  const modal = document.querySelector<HTMLDialogElement>('#panel[open]')
  const now = performance.now()
  for (const [portrait, state] of performing) {
    // Hold the pose only where play actually stops. A private room keeps
    // running behind its menu and can return with a different combat mood.
    const editing = state.scene === 'casting' && modal && !modal.contains(portrait)
    const paused = state.scene === 'match' && portrait.closest('.board.quick-pause .fighter')
    if ((editing || paused) && allowed && portrait.isConnected && visibleActors.has(portrait)) {
      if (state.pausedAt === undefined) {
        for (const animation of state.animations)
          if (animation.playState === 'running') animation.pause()
        // Retire the identity used by any pending gesture sound.
        performing.set(portrait, { ...state, pausedAt: now })
        portrait.removeAttribute('data-moving')
      }
      continue
    }
    if (
      !visibleActors.has(portrait) ||
      !portrait.isConnected ||
      !allowed ||
      (!foreground(portrait) && !portrait.hasAttribute('data-departing')) ||
      (modal && !modal.contains(portrait))
    ) {
      stopGesture(portrait, state)
      portrait.removeAttribute('data-moving')
      performing.delete(portrait)
    }
  }
  if (!allowed) return
  for (const portrait of visibleActors) {
    if (!portrait.isConnected || !foreground(portrait) || (modal && !modal.contains(portrait))) continue
    const mood = currentMood(portrait)
    const scene: Scene = !portrait.closest('.casting')
      ? 'match'
      : portrait.hasAttribute('data-attentive')
        ? 'attention'
        : 'casting'
    let previous = performing.get(portrait)
    if (previous?.pausedAt !== undefined) {
      // A sky change replaces the painted layer the gesture was moving.
      if (previous.light !== light) {
        stopGesture(portrait, previous)
        previous = undefined
      } else {
        previous.at += now - previous.pausedAt
        delete previous.pausedAt
        portrait.toggleAttribute('data-moving', true)
        for (const animation of previous.animations)
          if (animation.playState === 'paused') animation.play()
      }
    }
    if (previous?.scene === scene) {
      // Let the current movement settle naturally before taking the next
      // mood/theme cue. This also keeps the day/night dissolution seamless.
      previous.mood = mood
      previous.light = light
      continue
    }
    const animations = previous ? easeToRest(portrait, previous) : []
    portrait.toggleAttribute('data-moving', true)
    const animal = Number(portrait.dataset.animal)
    const wait = scene === 'attention' ? 255 : 390 + animal * 160
    performing.set(portrait, { mood, light, scene, animations, at: now + wait })
  }
  tickGestures()
}

function observePortraits() {
  const intersection = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const portrait = entry.target as HTMLElement
        if (entry.isIntersecting && entry.intersectionRatio >= 0.12) visibleActors.add(portrait)
        else visibleActors.delete(portrait)
      }
      reconcileGestures()
    },
    { threshold: 0.12 },
  )

  function visit(node: Node, action: (portrait: HTMLElement) => void) {
    if (!(node instanceof HTMLElement)) return
    if (node.matches('.portrait')) action(node)
    else node.querySelectorAll<HTMLElement>('.portrait').forEach(action)
  }

  const tree = new MutationObserver((changes) => {
    let refresh = false
    for (const change of changes) {
      if (change.type === 'attributes') {
        if (
          change.target instanceof HTMLElement &&
          change.target.matches('.portrait, .fighter, .atelier-portrait, .board, #panel')
        )
          refresh = true
        continue
      }
      change.removedNodes.forEach((node) =>
        visit(node, (portrait) => {
          if (portrait.isConnected) return
          intersection.unobserve(portrait)
          visibleActors.delete(portrait)
          refresh = true
        }),
      )
      change.addedNodes.forEach((node) => visit(node, (portrait) => intersection.observe(portrait)))
    }
    if (refresh) reconcileGestures()
  })
  const structure = {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'data-face', 'data-top', 'data-departing', 'open'],
  }
  for (const root of document.querySelectorAll('#stage, #panel')) {
    tree.observe(root, structure)
    visit(root, (portrait) => intersection.observe(portrait))
  }
  const preferences = new MutationObserver(reconcileGestures)
  preferences.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', reconcileGestures)
  reducedMotion.addEventListener('change', reconcileGestures)
}

function host(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const candidate = target.closest<HTMLElement>('button, .faces, .portrait, .outcome')
  if (!candidate) return null
  if (candidate.matches('.portrait')) return candidate.closest('button, .faces, .outcome') ?? candidate
  return candidate.querySelector('.portrait') ? candidate : null
}

function portraits(element: HTMLElement | null): HTMLElement[] {
  if (!element) return []
  if (element.matches('.portrait')) return [element]
  return [...element.querySelectorAll<HTMLElement>('.portrait')]
}

function motionAllowed(): boolean {
  return !reducedMotion.matches && !document.documentElement.classList.contains('still')
}

function attend(element: HTMLElement | null) {
  const attentive = element === focused || element === hovered || element === touch
  let changed = false
  for (const portrait of portraits(element)) {
    if (portrait.hasAttribute('data-attentive') === attentive) continue
    portrait.toggleAttribute('data-attentive', attentive)
    if (portrait.closest('.casting')) changed = true
  }
  if (changed) reconcileGestures()
}

const pointerGaze = new WeakMap<HTMLElement, { x: string; y: string }>()

function settle(element: HTMLElement | null) {
  for (const portrait of portraits(element)) {
    if (!pointerGaze.delete(portrait)) continue
    portrait.style.removeProperty('--look-x')
    portrait.style.removeProperty('--look-y')
  }
  attend(element)
}

function glance(element: HTMLElement | null) {
  if (!element?.isConnected || !motionAllowed()) return
  const layers = portraits(element).filter(
    (portrait) => foreground(portrait) || portrait.hasAttribute('data-departing'),
  )
  const rect = layers[0]?.getBoundingClientRect()
  if (!rect?.width || !rect.height) return
  const x = Math.max(-1, Math.min(1, ((point.x - rect.left) * 2) / rect.width - 1)).toFixed(2)
  const y = Math.max(-1, Math.min(1, ((point.y - rect.top) * 2) / rect.height - 1)).toFixed(2)
  for (const portrait of layers) {
    const previous = pointerGaze.get(portrait)
    if (previous?.x === x && previous.y === y) continue
    if (previous?.x !== x) portrait.style.setProperty('--look-x', x)
    if (previous?.y !== y) portrait.style.setProperty('--look-y', y)
    pointerGaze.set(portrait, { x, y })
  }
}

function install() {
  installed = true
  observePortraits()
  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch' || !motionAllowed()) return
      const next = host(event.target)
      const previousHover = hovered
      hovered = next
      if (focused && next) {
        const previousFocus = focused
        focused = null
        if (previousFocus !== previousHover && previousFocus !== next) attend(previousFocus)
      }
      if (next !== previousHover) {
        settle(previousHover)
        attend(next)
      }
      if (!hovered) return
      point = { x: event.clientX, y: event.clientY }
      if (!pendingFrame) {
        pendingFrame = requestAnimationFrame(() => {
          pendingFrame = 0
          glance(hovered)
        })
      }
    },
    { passive: true },
  )

  document.addEventListener(
    'pointerout',
    (event) => {
      if (!hovered || host(event.relatedTarget) === hovered) return
      const previous = hovered
      hovered = null
      settle(previous)
    },
    { passive: true },
  )

  document.addEventListener('focusin', (event) => {
    if (!(event.target instanceof HTMLElement) || !event.target.matches(':focus-visible')) return
    focused = host(event.target)
    attend(focused)
  })

  document.addEventListener('focusout', () => {
    const previous = focused
    focused = null
    attend(previous)
  })

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'mouse' || !motionAllowed()) return
      const next = host(event.target)
      if (!next) return
      const previous = touch
      touch = next
      if (previous !== next) settle(previous)
      point = { x: event.clientX, y: event.clientY }
      attend(touch)
      glance(touch)
      window.clearTimeout(touchTimer)
      touchTimer = window.setTimeout(() => {
        const last = touch
        touch = null
        settle(last)
      }, 1700)
    },
    { passive: true },
  )

  function clearAttention() {
    const previous = [hovered, focused, touch]
    hovered = focused = touch = null
    window.clearTimeout(touchTimer)
    cancelAnimationFrame(pendingFrame)
    pendingFrame = 0
    previous.forEach(settle)
  }
  reducedMotion.addEventListener('change', clearAttention)
  window.addEventListener('blur', clearAttention)
}

export function portraitArtwork(): string {
  if (!installed) install()
  const print = (theme: string) => `<span class="portrait-print portrait-${theme}">
      <span class="portrait-patch portrait-crest"></span><span class="portrait-patch portrait-muzzle"></span>
      <span class="portrait-eye"><i class="portrait-iris"></i></span>
      <span class="portrait-lens"></span>
    </span>`
  return `<span class="portrait-pose" aria-hidden="true">
    <span class="portrait-turn"><span class="response"><span class="portrait-breath"><span class="portrait-gesture">${print('night')}${print('day')}</span></span></span></span>
  </span>`
}
