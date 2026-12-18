import './margins'
import { decodePlate } from './plate'
import { mountIvory } from './ivory'
import { prelude } from './prelude'
import { gild } from './gilding'
import '@fontsource/cormorant-garamond/latin-700.css'
import '@fontsource/cormorant-garamond/latin-600-italic.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/almendra/latin-400.css'
import '@fontsource/grenze-gotisch/latin-500.css'
import './style.css'
import './enamel.css'
import { daylightFace } from './daylight'
import { animateCover } from './cover'
import { atmosphere } from './ambient'
import { fleuron, muteStroke, names, portrait } from './art'
import { motionReduced, prefs, save } from './preferences'
import { changeScene, closePanel, get, notify, on, popup, stage } from './ui'
import { sound } from './sound'
import { settings, setup } from './setup'
import { savedDuel, startSolo } from './match'
import { tutorial } from './tutorial'
import { atelier } from './atelier'
import { publicAsset } from './public-assets'
import './landscape.css'
import './hud.css'
import './timepiece.css'
import './facets.css'
import './typography.css'
import './custom-cover.css'

// The first reveal is always candlelight. A choice in the Atelier lasts for the session.
prefs.cover = 'nocturne'
let nightCover = prefs.cover
function rememberCover(cover: string) {
  nightCover = cover === 'vitrail' ? 'nocturne' : cover
}
if (prefs.field === 'glass') prefs.field = 'eclipse'
save()
function scene(name: string) {
  return `<picture><source media="(max-aspect-ratio: 1/1)" srcset="${publicAsset(`art/${name}-mobile.webp`)}"><img alt="" fetchpriority="${name === 'opening' ? 'high' : 'low'}" src="${publicAsset(`art/${name}.webp`)}" draggable="false"></picture>`
}
const spark = '<i class="flash" aria-hidden="true"></i>'
const dayMedallion = '<i class="day-medallion" aria-hidden="true"></i>'

export function home() {
  closePanel()
  sound.suspend(false)
  sound.stage('home')
  sound.intensity(0.09)
  const resume = savedDuel()
  let day = prefs.cover === 'vitrail'
  if (!day && prefs.cover !== nightCover) {
    prefs.cover = nightCover
    save()
  }
  const alternate = nightCover !== 'nocturne'
  stage.innerHTML = `<section class="cover paired ${day ? 'day' : ''} ${alternate ? 'custom-night' : ''}" aria-labelledby="name">
    <h1 class="sr" id="name">Rolluminati</h1>
    <div class="paper">${scene('opening')}${scene('vitrail')}
      <div class="nightlight"><i class="flame"></i></div>
    </div>
    <div class="motes" aria-hidden="true">${Array.from({ length: 32 }, (_, i) => `<i style="left:${((i * 37) % 95) + 2}%;top:${((i * 61) % 95) + 3}%;animation-delay:-${i * 0.77}s;animation-duration:${7 + (i % 9)}s"></i>`).join('')}</div>
    <nav class="invitation" aria-label="Main menu">
      <div class="menu-links">
        <button class="action primary" id="solo">${daylightFace('solo')}<i class="pin poppy"></i>${spark}${resume ? 'Resume duel' : 'Play vs CPU'}</button>
        <button class="action" id="duel">${daylightFace('duel')}<i class="pin wing"></i>${spark}Private duel</button>
        <button class="action" id="learn">${daylightFace('learn')}<i class="pin plume"></i>${spark}How to play</button>
      </div>
      ${fleuron}
      <div class="tools">
        <button id="eclipse" aria-label="Switch to ${day ? 'night' : 'day'}" title="Day / Night"><i aria-hidden="true" class="sun-sparks"></i></button>
        <button id="art" aria-label="Art gallery" title="Art gallery">${dayMedallion}${spark}</button>
        <button id="sound" title="Music" aria-label="${prefs.music ? 'Mute' : 'Play'} music">${dayMedallion}${muteStroke}</button>
        <button id="settings" title="Settings" aria-label="Settings">${dayMedallion}<i class="gear">${dayMedallion}</i>${spark}</button>
      </div>
    </nav>
  </section>`
  const exit = () => closePanel()
  const backHome = () => changeScene(home)
  const solo = () => {
    if (!resume) {
      changeScene(() => setup(false, backHome))
      return
    }
    const cameo = (side: 0 | 1) => {
      const id = resume.cast[side]
      return `<div class="saved-actor">${portrait(id)}<strong>${names[id]}</strong><p>${resume.state.hp[side]} HP</p></div>`
    }
    popup(
      'A duel awaits',
      `<div class="stack saved-duel">
      <div class="saved-pair">${cameo(0)}
        <div class="saved-progress">Round ${resume.state.round}${fleuron}Gem ${resume.state.segment + 1} of 6</div>
        ${cameo(1)}</div>
      <button class="action primary" id="continue">Continue duel</button>
      <button class="action minor-enamel" id="new">New duel</button></div>`,
      exit,
      'Saved on this device',
    )
    on('#continue', () => changeScene(() => startSolo(backHome, resume)))
    on('#new', () => changeScene(() => setup(false, backHome, true)))
  }
  on('#solo', solo)
  on('#duel', () => {
    if (import.meta.env.VITE_STATIC_PAGES !== 'true') {
      setup(true, backHome)
      return
    }
    popup(
      'Private duel',
      `<div id="pages-private-duel" class="stack">
        <p>Hosting or joining a private room requires the game server. This GitHub Pages edition offers solo play.</p>
        <button id="pages-play-solo" class="action primary">${resume ? 'Resume duel' : 'Play vs CPU'}</button>
      </div>`,
      exit,
    )
    on('#pages-play-solo', solo)
  })
  on('#learn', () => tutorial(exit, solo))
  on('#settings', () =>
    settings(
      () => {
        closePanel()
        syncSound()
      },
      () => {
        changeScene(() => {
          closePanel()
          atelier(backHome, rememberCover, () => nightCover)
        })
      },
    ),
  )
  on('#art', () => changeScene(() => atelier(backHome, rememberCover, () => nightCover)))
  const syncSound = () => {
    const b = get('#sound')

    b.ariaLabel = (prefs.music ? 'Mute' : 'Play') + ' music'
  }
  on('#sound', () => {
    prefs.music = !prefs.music
    save()
    syncSound()
  })
  const cover = get('.cover')
  const paper = get('.paper', cover)
  const switcher = get<HTMLButtonElement>('#eclipse')
  animateCover(cover)
  paper.querySelectorAll<HTMLImageElement>('picture img').forEach(mountIvory)
  let nightPicture = get<HTMLPictureElement>(':scope > picture', paper)
  let dayPicture = get<HTMLPictureElement>('.day-print picture', paper)
  gild(get('img', nightPicture), false)
  gild(get('img', dayPicture), true)

  const alternateLayer = alternate ? document.createElement('div') : undefined
  if (alternateLayer) {
    alternateLayer.className = 'custom-cover'
    alternateLayer.innerHTML = scene(nightCover)
    paper.append(alternateLayer)
    nightPicture = get('picture', alternateLayer)
    mountIvory(get('img', nightPicture))
    // Keep the opening plate beneath the alternate until its first pixels are ready.
    void decodePlate(get<HTMLImageElement>('img', nightPicture)).then(() => {
      if (cover.isConnected) cover.classList.add('custom-ready')
    }, () => {})
  }

  switcher.onclick = async () => {
    switcher.disabled = true
    let staged: HTMLElement | undefined
    try {
      const current = day ? nightPicture : dayPicture
      const image = get<HTMLImageElement>('img', current)
      if (image.complete && !image.naturalWidth) {
        staged = document.createElement('div')
        staged.hidden = true
        staged.innerHTML = scene(day ? (alternate ? nightCover : 'opening') : 'vitrail')
        cover.append(staged)
        const replacement = get<HTMLPictureElement>('picture', staged)
        const retry = get<HTMLImageElement>('img', replacement)
        await decodePlate(retry)
        if (!switcher.isConnected) return
        current.replaceWith(replacement)
        mountIvory(retry)
        if (!day || !alternate) gild(retry, !day)
        if (day) nightPicture = replacement
        else dayPicture = replacement
      } else {
        await decodePlate(image)
      }
      if (!switcher.isConnected) return
      if (day && alternate) cover.classList.add('custom-ready')
      day = !day
      sound.cue(day ? 'daybreak' : 'eclipse')
      cover.classList.toggle('day', day)
      switcher.title = day ? 'Switch to night' : 'Switch to day'
      switcher.ariaLabel = switcher.title
      prefs.cover = day ? 'vitrail' : nightCover
      if (['glass', 'eclipse'].includes(prefs.field)) prefs.field = day ? 'glass' : 'eclipse'
      save()
      setTimeout(() => (switcher.disabled = false), motionReduced() ? 100 : 3600)
    } catch {
      if (!switcher.isConnected) return
      switcher.disabled = false
      sound.cancelLightPreview()
      notify('This light could not be loaded.')
    } finally {
      staged?.remove()
    }
  }
  // A deliberate tap on the print can start the score without navigating.
  // Leave the theme button's first gesture to the destination-aware unlock.
  cover.addEventListener('click', (event) => {
    if (event.isTrusted && event.target instanceof Element && !event.target.closest('button,a,input'))
      sound.unlock()
  })
  atmosphere(cover, nightCover)
}
prelude(() => {
  home()
  if (location.hash === '#atelier') atelier(() => changeScene(home), rememberCover, () => nightCover)
})
