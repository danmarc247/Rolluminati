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
import { daylightFace, lake } from './daylight'
import { animateCover } from './cover'
import { atmosphere } from './ambient'
import { fleuron, muteStroke, names, portrait } from './art'
import { motionReduced, prefs, save } from './preferences'
import { changeScene, get, on, panel, popup, stage } from './ui'
import { sound } from './sound'
import { settings, setup } from './setup'
import { savedDuel, startSolo } from './match'
import { tutorial } from './tutorial'
import { atelier } from './atelier'
import './landscape.css'
import './hud.css'
import './timepiece.css'
import './facets.css'
import './typography.css'

// The first reveal is always candlelight. A choice in the Atelier lasts for the session.
prefs.cover = 'nocturne'
if (prefs.field === 'glass') prefs.field = 'eclipse'
save()
function scene(name: string) {
  return `<picture><source media="(max-aspect-ratio: 1/1)" srcset="/art/${name}-mobile.webp"><img alt="" fetchpriority="${name === 'opening' ? 'high' : 'low'}" src="/art/${name}.webp" draggable="false"></picture>`
}
const spark = '<i class="flash" aria-hidden="true"></i>'

export function home() {
  panel.close()
  sound.suspend(false)
  sound.stage('home')
  sound.intensity(0.09)
  const resume = savedDuel()
  let paired = ['nocturne', 'vitrail'].includes(prefs.cover)
  let day = prefs.cover === 'vitrail'
  stage.innerHTML = `<section class="cover ${day ? 'day' : ''} ${paired ? 'paired' : ''}" aria-labelledby="name">
    <h1 class="sr" id="name">Rolluminati</h1>
    <div class="paper">${scene(paired ? 'opening' : prefs.cover)}${paired ? scene('vitrail') : ''}
      ${paired ? '<div class="nightlight"><i class="flame"></i></div>' : ''}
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
        <button id="art" aria-label="Art gallery" title="Art gallery">${spark}</button>
        <button id="sound" title="Music" aria-label="${prefs.music ? 'Mute' : 'Play'} music">${muteStroke}</button>
        <button id="settings" title="Settings" aria-label="Settings"><i class="gear"></i>${spark}</button>
      </div>
    </nav>
  </section>`
  const exit = () => panel.close()
  const solo = () => {
    if (!resume) {
      changeScene(() => setup(false, home))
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
    on('#continue', () => changeScene(() => startSolo(home, resume)))
    on('#new', () => changeScene(() => setup(false, home, true)))
  }
  on('#solo', solo)
  on('#duel', () => setup(true, home))
  on('#learn', () => tutorial(exit, solo))
  on('#settings', () =>
    settings(
      () => {
        panel.close()
        syncSound()
      },
      () => {
        changeScene(() => {
          panel.close()
          atelier(() => changeScene(home))
        })
      },
    ),
  )
  on('#art', () => changeScene(() => atelier(() => changeScene(home))))
  const syncSound = () => {
    const b = get('#sound')

    b.ariaLabel = (prefs.music ? 'Mute' : 'Play') + ' music'
  }
  on('#sound', () => {
    prefs.music = !prefs.music
    save()
    syncSound()
  })
  const switcher = get<HTMLButtonElement>('#eclipse')
  switcher.onclick = async () => {
    switcher.disabled = true
    if (!paired) {
      // Keep any open settings, tutorial or room form mounted. The selected
      // print remains in place until the paired covers are decoded.
      const paper = get('.paper')
      const previous = get('picture', paper)
      previous.remove()
      paper.innerHTML =
        scene('opening') + scene('vitrail') + '<div class="nightlight"><i class="flame"></i></div>'
      animateCover(cover)
      lake(cover)
      cover
        .querySelectorAll<HTMLImageElement>('.paper picture img')
        .forEach((image, index) => gild(image, index === 1))
      previous.style.zIndex = '2'
      paper.append(previous)
      paired = true
      cover.classList.add('paired')
      atmosphere(cover)
      await Promise.all([...paper.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
      if (!switcher.isConnected) return
      const fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: motionReduced() ? 1 : 2900,
        fill: 'forwards',
        easing: 'ease-in-out',
      })
      fade.onfinish = () => previous.remove()
    }
    await Promise.all(
      [...document.querySelectorAll<HTMLImageElement>('.paper img')].map((img) =>
        img.decode().catch(() => {}),
      ),
    )
    if (!switcher.isConnected) return
    day = !day
    sound.cue(day ? 'daybreak' : 'eclipse')
    get('.cover').classList.toggle('day', day)
    switcher.title = day ? 'Switch to night' : 'Switch to day'
    switcher.ariaLabel = 'Switch to ' + (day ? 'night' : 'day')
    prefs.cover = day ? 'vitrail' : 'nocturne'
    if (['glass', 'eclipse'].includes(prefs.field)) prefs.field = day ? 'glass' : 'eclipse'
    save()
    setTimeout(() => (switcher.disabled = false), motionReduced() ? 100 : 3600)
  }
  const cover = get('.cover')
  // A deliberate tap on the print can start the score without navigating.
  // Leave the theme button's first gesture to the destination-aware unlock.
  cover.addEventListener('click', (event) => {
    if (event.isTrusted && event.target instanceof Element && !event.target.closest('button,a,input'))
      sound.unlock()
  })
  atmosphere(cover)
  if (paired) {
    animateCover(cover)
    lake(cover)
    cover
      .querySelectorAll<HTMLImageElement>('.paper picture img')
      .forEach((image, index) => gild(image, index === 1))
  }
}
prelude(() => {
  home()
  if (location.hash === '#atelier') atelier(home)
})
