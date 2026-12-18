import { lightProof } from './ambient'
import { decodePlate } from './plate'
import { mountIvory } from './ivory'
import { fleuron, icon, names, portrait } from './art'
import { expression, revivePortrait, veil } from './expression'
import { motionReduced, prefs, save } from './preferences'
import { sound } from './sound'
import { elements } from './types'
import type { Die, Side } from './types'
import { get, many, notify, on, stage, write } from './ui'
import { publicAsset } from './public-assets'
import './atelier.css'

const covers = [
  { id: 'affiche', title: 'The Grand Affiche', style: 'Belle Époque poster' },
  { id: 'midnight', title: 'Court of Midnight', style: 'Nocturnal illustration' },
  { id: 'nocturne', title: 'The Raven’s Nocturne', style: 'Macabre engraving' },
  { id: 'vitrail', title: 'The Vitrail', style: 'Stained glass' },
  { id: 'vespers', title: 'Vespers', style: 'Romantic illustration' },
]
const fields = [
  { id: 'eclipse', title: 'Eclipse' },
  { id: 'glass', title: 'Vitrail' },
  { id: 'herbal', title: 'Herbal' },
]
const studies = [
  ['Idle', 'composed', 0, 'At the opening bell, both duelists are composed.'],
  ['Thoughtful', 'thoughtful', 0, 'A strong opposing roll gives the duelist pause.'],
  ['Smug', 'smug', 0, 'A well-timed counter brings a flash of confidence.'],
  ['Maniacal', 'frenzy', 1, 'A long, uncontested lead turns confidence into delight.'],
  ['Startled', 'startled', 0, 'A sudden reversal cuts the laughter short.'],
  ['Frustrated', 'frustrated', 0, 'Repeated low rolls or counters test the duelist’s patience.'],
  ['Hurt', 'composed', 2, 'A heavy hit leaves its mark.'],
  ['Desperate', 'desperate', 3, 'Below 26 HP, the duelist still has a chance to recover.'],
  ['Revived', 'revived', 0, 'A Feather brings the duelist back with 10 HP.'],
] as const
const portraitLayer = (animal: number) =>
  portrait(animal)
    .replace(/^<div /, '<span ')
    .replace(/<\/div>$/, '</span>')
const specimens = [
  ['Cormorant Garamond', 'Vespers', 'Ivory, ink, and candlelight'],
  ['Alegreya Sans', 'Five elements', 'Water, fire, grass, ground, electric'],
  ['Grenze Gotisch', 'The fox and the raven', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ['Almendra', 'An eclipse at dusk', '1234567890'],
]

export function atelier(
  back: () => void,
  onCoverSelected: (cover: string) => void,
  nightCover: () => string,
): void {
  let index = Math.max(
    0,
    covers.findIndex((cover) => cover.id === prefs.cover),
  )
  let tableRequest = 0
  let renderer: { update: (dice: Die[], local: Side) => void; destroy: () => void } | undefined
  let closed = false
  let id = 0
  let dice: Die[] = []
  let requestedIndex = index
  let pendingCover: HTMLPictureElement | undefined
  let oldCover: HTMLPictureElement | undefined
  let coverFade: Animation | undefined

  stage.innerHTML = `<section class="atelier" aria-labelledby="atelier-heading">
    <living-felt class="atelier-wall felt" data-cloth="eclipse" aria-hidden="true"></living-felt>
    <living-felt class="atelier-wall felt" data-cloth="glass" aria-hidden="true"></living-felt>
    <div class="atelier-inner">
      <header class="atelier-masthead">
        <div class="atelier-tools">
          <button type="button" class="atelier-back">${icon('back')} Main menu</button>
          <button id="folio-sky" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button>
        </div>
        <div class="atelier-title">
          <h1 id="atelier-heading" tabindex="-1">The Atelier</h1>
          ${fleuron}
        </div>
      </header>

      <section class="atelier-folio" aria-labelledby="atelier-folio-title">
        <h2 id="atelier-folio-title">Cover folio</h2>
        <figure>
          <div class="atelier-art"><picture>
            <source media="(orientation: portrait)" width="864" height="1821">
            <img width="1600" height="1000" alt="">
          </picture></div>
          <figcaption class="atelier-caption">
            <div class="atelier-caption-title" aria-live="polite">
              <strong class="atelier-plate"></strong>
              <span class="atelier-style"></span>
            </div>
            <div class="atelier-pagination">
              <button type="button" class="atelier-prev" aria-label="Previous cover">${icon('back')}</button>
              <span class="atelier-page" aria-label="Cover number"></span>
              <button type="button" class="atelier-next" aria-label="Next cover">${icon('next')}</button>
            </div>
            <button type="button" class="atelier-select-cover"></button>
          </figcaption>
        </figure>
      </section>

      <section class="atelier-portraits" aria-labelledby="atelier-portrait-title">
        <h2 id="atelier-portrait-title">Portrait study</h2>
        <p class="study-note" aria-live="polite" aria-atomic="true">Choose a portrait to see how the duel changes its expression.</p>
        <div class="atelier-portrait-grid">
          ${names
            .map(
              (
                name,
                animal,
              ) => `<button type="button" class="atelier-portrait" data-top="false" data-face-index="0" data-temper="composed"
            aria-label="${name}, idle. Change expression">
            <span class="atelier-portrait-image" aria-hidden="true">${portraitLayer(animal)}${portraitLayer(animal)}${veil}</span>
            <span class="atelier-portrait-label">${name}<small>Idle</small></span>
          </button>`,
            )
            .join('')}
        </div>
      </section>

      <section class="atelier-tables" aria-labelledby="atelier-table-title">
        <div class="atelier-table-heading">
          <h2 id="atelier-table-title">Playing tables</h2>
          <button type="button" class="atelier-roll">${icon('dice')} Roll sample dice</button>
        </div>
        <div class="atelier-table">
          <div class="atelier-dice" aria-hidden="true"></div>
        </div>
        <div class="atelier-finishes" aria-label="Playing table finishes" role="group">
          ${fields
            .map(
              (field) => `<button type="button" data-field="${field.id}" aria-pressed="false">
            <img src="${publicAsset(`art/${field.id}.webp`)}" width="160" height="100" alt="" loading="lazy">
            <span>${field.title}</span>
          </button>`,
            )
            .join('')}
        </div>
        <p class="atelier-dice-result" role="status"></p>
      </section>

      <section class="atelier-type" aria-labelledby="atelier-type-title">
        <h2 id="atelier-type-title">Type specimens</h2>
        ${specimens
          .map(
            (
              [family, line, alphabet],
              specimen,
            ) => `<div class="atelier-specimen" data-specimen="${specimen}">
          <h3>${family}</h3>
          <div><p>${line}</p><small>${alphabet}</small></div>
        </div>`,
          )
          .join('')}
      </section>
      <div class="atelier-end">${fleuron}</div>
    </div>
  </section>`

  const root = get('.atelier', stage)
  let stopProof: (() => void) | undefined
  let picture = get<HTMLPictureElement>('.atelier-art picture', root)
  const selectCover = get<HTMLButtonElement>('.atelier-select-cover', root)
  const tableNode = get('.atelier-table', root)
  const diceNode = get('.atelier-dice', root)

  const portraitButtons = many('.atelier-portrait', root)

  function showCaption() {
    const cover = covers[index]
    write(get('.atelier-plate', root), cover.title)
    write(get('.atelier-style', root), cover.style)
    write(get('.atelier-page', root), `${index + 1} / ${covers.length}`)
    const selected = prefs.cover === cover.id
    selectCover.disabled = !!pendingCover || selected || !get<HTMLImageElement>('img', picture).naturalWidth
    write(selectCover, selected ? 'Current cover' : 'Set as cover')
  }

  function rotateCover(by: number) {
    void showCover((requestedIndex + by + covers.length) % covers.length)
  }

  // Keep the last painted cloth under the dice until the next is decoded.
  // An interrupted blend can reverse without remounting the dice or canvas.
  const cloths = new Map<string, HTMLImageElement>()
  async function showTable(id: string, duration = 550) {
    const request = ++tableRequest
    let cloth = cloths.get(id)
    if (!cloth) {
      cloth = new Image()
      cloth.alt = ''
      cloth.className = 'atelier-cloth'
      cloth.dataset.finish = id
      cloth.src = publicAsset(`art/${id}.webp`)
      try {
        await cloth.decode()
      } catch {
        if (!closed && request === tableRequest && root.isConnected) notify('This table could not be loaded.')
        return
      }
      if (closed || request !== tableRequest || !root.isConnected) return
      cloth.style.opacity = cloths.size ? '0' : '1'
      tableNode.insertBefore(cloth, diceNode)
      cloths.set(id, cloth)
    }
    if (prefs.field !== id) {
      prefs.field = id
      save()
    }
    for (const button of many('[data-field]', root)) {
      button.setAttribute('aria-pressed', String(id === button.dataset.field))
    }
    // Preserve the opaque base. Only layers above the choice need to recede.
    let above = false
    for (const layer of cloths.values()) {
      if (!above && layer !== cloth) continue
      const opacity = above ? '0' : '1'
      if (layer === cloth) above = true
      if (layer.style.opacity === opacity) continue
      const from = getComputedStyle(layer).opacity
      layer.getAnimations().forEach(animation => animation.cancel())
      layer.style.opacity = opacity
      if (duration && !motionReduced()) {
        layer.animate([{opacity: from}, {opacity}], {duration, easing: 'ease-in-out', id: 'cloth-blend'})
      }
    }
  }

  function sampleDice() {
    dice = elements.slice(0, 5).map((element, slot) => {
      const rolled = 1 + Math.floor(Math.random() * 6)
      return { id: ++id, side: 0, slot, element, rolled, value: rolled, expires: 10_000 }
    })
    for (const landing of many('.landing', diceNode)) landing.remove()
    diceNode.insertAdjacentHTML(
      'beforeend',
      dice
        .map(
          (die) => `<span class="landing atelier-die"
      data-id="${die.id}" data-element="${die.element}">${die.value}</span>`,
        )
        .join(''),
    )
    renderer?.update(dice, 0)
    write(get('.atelier-dice-result', root), dice.map((die) => `${die.element} ${die.value}`).join(', '))
  }

  function changeFace(button: HTMLElement, animal: number) {
    const next = (Number(button.dataset.faceIndex) + 1) % studies.length
    const [label, temper, face, note] = studies[next]
    if (button.dataset.temper === 'revived') revivePortrait(button, false)
    button.dataset.temper = temper
    expression(button, face)
    if (temper === 'revived') revivePortrait(button)
    write(get('.study-note', root), names[animal] + ' · ' + note)
    button.dataset.faceIndex = String(next)
    write(get('small', button), label)
    button.setAttribute('aria-label', `${names[animal]}, ${label.toLowerCase()}. Change expression`)
  }

  function exit() {
    if (closed) return
    closed = true
    stopProof?.()
    pendingCover?.remove()
    pendingCover = undefined
    clearCoverFade()
    try {
      renderer?.destroy()
    } finally {
      renderer = undefined
      back()
    }
  }

  const light = get<HTMLButtonElement>('#folio-sky', root)
  // Native disabled drops keyboard focus while the next print decodes.
  // Keep the switch in place and gate activation, including audio unlock.
  function lockSky(busy: boolean) {
    light.setAttribute('aria-disabled', String(busy))
  }
  function clearCoverFade() {
    coverFade?.cancel()
    coverFade = undefined
    oldCover?.remove()
    oldCover = undefined
    lockSky(!!pendingCover)
  }

  async function showCover(target: number, changeLight?: boolean) {
    requestedIndex = target
    if (pendingCover) sound.cancelLightPreview()
    pendingCover?.remove()
    const cover = covers[target]
    const stem = cover.id === 'nocturne' ? 'opening' : cover.id
    const next = document.createElement('picture')
    const source = document.createElement('source')
    const image = document.createElement('img')
    source.media = '(orientation: portrait)'
    source.srcset = publicAsset(`art/${stem}-mobile.webp`)
    image.alt = `${cover.title}, ${cover.style.toLowerCase()}`
    next.hidden = true
    next.append(source, image)
    mountIvory(image)
    root.append(next)
    image.src = publicAsset(`art/${stem}.webp`)
    pendingCover = next
    lockSky(true)
    selectCover.disabled = true
    try {
      await decodePlate(image)
    } catch {
      if (pendingCover !== next || closed) return
      pendingCover = undefined
      requestedIndex = index
      next.remove()
      lockSky(!!coverFade)
      showCaption()
      sound.cancelLightPreview()
      notify('This cover could not be loaded.')
      return
    }
    if (pendingCover !== next || closed || !root.isConnected) return
    pendingCover = undefined
    clearCoverFade()
    const previous = picture
    const previousImage = get<HTMLImageElement>('img', previous)
    next.hidden = false
    stopProof?.()
    previous.replaceWith(next)
    stopProof = lightProof(image, cover.id)
    picture = next
    index = target
    if (changeLight !== undefined) {
      prefs.cover = cover.id
      void showTable(changeLight ? 'glass' : 'eclipse', 3200)
      sound.cue(changeLight ? 'daybreak' : 'eclipse')
      light.ariaLabel = changeLight ? 'Switch to night' : 'Switch to day'
      save()
    }
    showCaption()
    if (motionReduced() || !previousImage.naturalWidth) return
    previous.ariaHidden = 'true'
    previous.className = 'atelier-old-cover'
    previousImage.className = 'atelier-old-cover'
    next.after(previous)
    oldCover = previous
    if (changeLight !== undefined) lockSky(true)
    const fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: changeLight === undefined ? 340 : 3200,
      easing: 'ease-in-out',
      fill: 'forwards',
    })
    coverFade = fade
    fade.onfinish = () => {
      if (coverFade === fade) clearCoverFade()
    }
  }

  light.onclick = () => {
    if (light.matches('[aria-disabled=true]')) return
    const day = prefs.cover !== 'vitrail'
    void showCover(covers.findIndex((cover) => cover.id === (day ? 'vitrail' : nightCover())), day)
  }
  on('.atelier-back', exit, root)
  on('.atelier-prev', () => rotateCover(-1), root)
  on('.atelier-next', () => rotateCover(1), root)
  on(
    '.atelier-select-cover',
    () => {
      prefs.cover = covers[index].id
      onCoverSelected(prefs.cover)
      light.ariaLabel = prefs.cover === 'vitrail' ? 'Switch to night' : 'Switch to day'
      save()
      showCaption()
      get<HTMLButtonElement>('.atelier-next', root).focus()
    },
    root,
  )
  on(
    '.atelier-roll',
    () => {
      sound.cue('throw')
      sampleDice()
    },
    root,
  )
  portraitButtons.forEach((button, animal) => {
    many('.portrait', button).forEach((layer) => {
      layer.dataset.face = '0'
    })
    button.onclick = () => changeFace(button, animal)
  })
  for (const button of many('[data-field]', root)) {
    button.onclick = () => {
      const field = fields.find((finish) => finish.id === button.dataset.field)
      if (!field) return
      void showTable(field.id)
    }
  }

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      exit()
      return
    }
    if (!(event.target as HTMLElement).closest('.atelier-folio')) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      rotateCover(event.key === 'ArrowLeft' ? -1 : 1)
    }
  })

  showCaption()
  void showCover(index)
  void showTable(prefs.field, 0)
  sampleDice()
  get('#atelier-heading', root).focus({ preventScroll: true })
  import('./dice')
    .then(({ mountDice }) => {
      if (closed || !root.isConnected) return
      renderer = mountDice(diceNode)
      renderer.update(dice, 0)
    })
    .catch(() => { /* Keep the native sample dice if WebGL is unavailable. */ })
}
