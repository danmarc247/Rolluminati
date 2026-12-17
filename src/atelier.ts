import { fleuron, icon, names, portrait } from './art'
import { prefs, save } from './preferences'
import { sound } from './sound'
import { elements } from './types'
import type { Die, Side } from './types'
import { get, many, on, stage, write } from './ui'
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
const faces = ['Idle', 'Maniacal', 'Hurt', 'Defeated']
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

export function atelier(back: () => void): void {
  let index = Math.max(
    0,
    covers.findIndex((cover) => cover.id === prefs.cover),
  )
  let table = fields.find((field) => field.id === prefs.field) ?? fields[0]
  let renderer: { update: (dice: Die[], local: Side) => void; destroy: () => void } | undefined
  let closed = false
  let id = 0
  let portraitTimer: number | undefined
  const reducedMotion = () => prefs.reduce || window.matchMedia('(prefers-reduced-motion: reduce)').matches

  stage.innerHTML = `<section class="atelier" aria-labelledby="atelier-heading">
    <div class="atelier-inner">
      <header class="atelier-masthead">
        <button type="button" class="atelier-back">${icon('back')} Main menu</button>
        <button id="folio-sky" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button>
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
        <div class="atelier-portrait-grid">
          ${names
            .map(
              (
                name,
                animal,
              ) => `<button type="button" class="atelier-portrait" data-top="false" data-face-index="0"
            aria-label="${name}, idle. Change expression">
            <span class="atelier-portrait-image" aria-hidden="true">${portraitLayer(animal)}${portraitLayer(animal)}</span>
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
            <img src="/art/${field.id}.webp" width="160" height="100" alt="" loading="lazy">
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
  const mobileArt = get<HTMLSourceElement>('.atelier-art source', root)
  const image = get<HTMLImageElement>('.atelier-art img', root)
  const selectCover = get<HTMLButtonElement>('.atelier-select-cover', root)
  const tableNode = get('.atelier-table', root)
  const diceNode = get('.atelier-dice', root)

  const portraitButtons = many('.atelier-portrait', root)

  function showCover() {
    const cover = covers[index]
    mobileArt.srcset = `/art/${cover.id === 'nocturne' ? 'opening' : cover.id}-mobile.webp`
    image.src = `/art/${cover.id === 'nocturne' ? 'opening' : cover.id}.webp`
    image.alt = `${cover.title}, ${cover.style.toLowerCase()}`
    write(get('.atelier-plate', root), cover.title)
    write(get('.atelier-style', root), cover.style)
    write(get('.atelier-page', root), `${index + 1} / ${covers.length}`)
    selectCover.disabled = prefs.cover === cover.id
    write(selectCover, selectCover.disabled ? 'Current cover' : 'Set as cover')
  }

  image.onerror = () => {
    if (image.currentSrc.endsWith('-mobile.webp')) mobileArt.removeAttribute('srcset')
  }

  function rotateCover(by: number) {
    index = (index + by + covers.length) % covers.length
    showCover()
  }

  function showTable() {
    tableNode.style.backgroundImage = `url('/art/${table.id}.webp')`
    for (const button of many('[data-field]', root)) {
      button.setAttribute('aria-pressed', String(table.id === button.dataset.field))
    }
  }

  function sampleDice() {
    const dice: Die[] = elements.slice(0, 5).map((element, slot) => {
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
    const next = (Number(button.dataset.faceIndex) + 1) % faces.length
    const toTop = button.dataset.top === 'false'
    const layers = many('.portrait', button)
    layers[toTop ? 1 : 0].dataset.face = String(next)
    button.dataset.top = String(toTop)
    button.dataset.faceIndex = String(next)
    write(get('small', button), faces[next])
    button.setAttribute('aria-label', `${names[animal]}, ${faces[next].toLowerCase()}. Change expression`)
  }

  function exit() {
    closed = true
    window.clearInterval(portraitTimer)
    renderer?.destroy()
    back()
  }

  const light = get<HTMLButtonElement>('#folio-sky', root)
  light.onclick = () => {
    const day = prefs.cover !== 'vitrail'
    light.disabled = true
    prefs.cover = day ? 'vitrail' : 'nocturne'
    prefs.field = day ? 'glass' : 'eclipse'
    table = fields.find((field) => field.id === prefs.field)!
    index = covers.findIndex((cover) => cover.id === prefs.cover)
    sound.cue(day ? 'daybreak' : 'eclipse')
    light.ariaLabel = day ? 'Switch to night' : 'Switch to day'
    save()
    const old = image.cloneNode() as HTMLImageElement
    old.src = image.currentSrc
    old.alt = ''
    old.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1'
    image.parentElement!.append(old)
    showCover()
    showTable()
    const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reducedMotion() ? 1 : 3200,
      easing: 'ease-in-out',
    })
    fade.onfinish = () => {
      old.remove()
      light.disabled = false
    }
  }
  on('.atelier-back', exit, root)
  on('.atelier-prev', () => rotateCover(-1), root)
  on('.atelier-next', () => rotateCover(1), root)
  on(
    '.atelier-select-cover',
    () => {
      prefs.cover = covers[index].id
      light.ariaLabel = prefs.cover === 'vitrail' ? 'Switch to night' : 'Switch to day'
      save()
      showCover()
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
  if (!reducedMotion()) {
    let animal = 0
    portraitTimer = window.setInterval(() => {
      if (!root.isConnected || reducedMotion()) {
        window.clearInterval(portraitTimer)
        return
      }
      changeFace(portraitButtons[animal], animal)
      animal = (animal + 1) % portraitButtons.length
    }, 750)
  }
  for (const button of many('[data-field]', root)) {
    button.onclick = () => {
      const field = fields.find((finish) => finish.id === button.dataset.field)
      if (!field) return
      table = field
      prefs.field = field.id
      save()
      showTable()
    }
  }

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') exit()
    if (!(event.target as HTMLElement).closest('.atelier-folio')) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      rotateCover(event.key === 'ArrowLeft' ? -1 : 1)
    }
  })

  showCover()
  showTable()
  get('#atelier-heading', root).focus({ preventScroll: true })
  import('./dice')
    .then(({ mountDice }) => {
      if (closed || !root.isConnected) return
      renderer = mountDice(diceNode)
      sampleDice()
    })
    .catch(() => {
      if (!closed && root.isConnected) sampleDice()
    })
}
