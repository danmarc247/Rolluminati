import { rulebook } from './rulebook'
import { chooseAnimal, starter } from './loadouts'
import { publicAsset } from './public-assets'
import { buildNumber } from './build'
import { showMatchup } from './matchup'
import { fleuron, icon, names, portrait, tile } from './art'
import { motionReduced, prefs, save } from './preferences'
import { defaultTray, elements, items } from './types'
import type { Difficulty, Item } from './types'
import { changeScene, closePanel, get, many, on, panel, popup, stage } from './ui'
import { joinTable, startSolo } from './match'

import { randomItems, readLeaderboard } from './campaign'
import type { CampaignItem } from './campaign'
import { sound } from './sound'
import './cast.css'
import './credits.css'
import './inlay.css'
import './gauge.css'
import './table.css'
import './felt.css'
import './options.css'

const itemNames: Record<Item, string> = {
  potion: 'Healing Potion',
  charm: 'Lucky Charm',
  void: 'Void Die',
  feather: 'Revive Feather',
}
const itemsText: Record<Item, string> = {
  potion: 'Restore up to 20 HP.',
  charm: 'Raise the next three ordinary rolls to at least 3.',
  void: 'Spend Void on landing to clear both sides’ dice.',
  feather: 'Automatically revive with 10 HP.',
}
const bios = [
  'The fox trusts his own arithmetic.',
  'The raven counts your mistakes.',
  'The hare has outrun death twice.',
  'The badger keeps a meticulous ledger.',
]
const difficulties: Difficulty[] = ['easy', 'normal', 'hard']

function characterPreviews(cards: HTMLElement[], select: (id: number) => void): void {
  let pending: { card: HTMLElement; timer: ReturnType<typeof setTimeout> } | undefined
  const cancel = (card?: HTMLElement) => {
    if (!pending || (card && card !== pending.card)) return
    clearTimeout(pending.timer)
    pending = undefined
  }
  cards.forEach((card, id) => {
    const dwell = () => {
      cancel()
      pending = {
        card,
        timer: setTimeout(() => {
          pending = undefined
          const dialog = card.closest('dialog')
          if (card.isConnected && (!dialog || dialog.open)) sound.previewAnimal(id)
        }, 130),
      }
    }
    card.onpointerenter = (event) => {
      if (event.pointerType === 'mouse') dwell()
    }
    card.onpointerleave = () => cancel(card)
    card.onfocus = () => {
      if (card.matches(':focus-visible')) dwell()
    }
    card.onblur = () => cancel(card)
    card.onclick = () => {
      cancel()
      sound.previewAnimal(id)
      select(id)
    }
  })
}

function updateTitle() {
  const label = document.getElementById('track')
  if (!label) return
  const control = get<HTMLButtonElement>('#next-track', panel)
  const caption = get('small', control)
  const title = sound.title()
  const changed = label.title && label.title !== title
  caption.textContent = prefs.music ? 'Now playing' : 'Music off · Play next'
  control.ariaLabel = prefs.music ? 'Next track' : 'Turn music on and play next track'
  control.setAttribute('aria-description', (prefs.music ? 'Now playing. ' : 'Selected. ') + title)
  if (label.title === title) return
  label.title = title
  label.setAttribute('aria-label', title)
  label.textContent = sound.title(true)
  if (changed && !motionReduced()) {
    for (const effect of label.getAnimations()) if (effect.id === 'score-title') effect.cancel()
    label.animate([{ opacity: .48, translate: '0 2px' }, { opacity: 1, translate: '0 0' }],
      { id: 'score-title', duration: 450, easing: 'ease-out' })
  }
}
window.addEventListener('rolluminati-track', updateTitle)

export function settings(back: () => void, gallery?: () => void, online = false) {
  sound.latch(true)
  function show() {
    let leaving = false
    const leave = (after = back) => {
      if (leaving) return
      leaving = true
      sound.latch(false)
      after()
    }
    const close = () => leave()
    popup(
      'Settings',
      `<div class="stack options">
      <label class="level" for="cpu-difficulty"><span>CPU difficulty</span><output id="skill"></output><input type="range" min="0" max="2" step="1" id="cpu-difficulty" aria-label="CPU difficulty" value="${difficulties.indexOf(prefs.difficulty)}"></label>
      ${(['music', 'effects', 'ambience', 'hints', 'reduce'] as const).map((key, i) => `<button class="row switch" role="switch" aria-checked="${prefs[key]}" id="${key === 'music' ? 'music-switch' : key}">${['Music', 'Sound effects', 'Ambience', 'Hints', 'Reduced motion'][i]}<i></i></button>`).join('')}
      <button class="row playlist" id="next-track" aria-label="Next track"><span><small>Now playing</small><span id="track"></span></span>${icon('next')}</button>
      ${
        gallery
          ? `<button class="row" id="gallery">Art &amp; playing tables ${icon('next')}</button>
      <div class="options-footer">
        <button class="text-btn" id="settings-rules">Read the rules</button>
        <button class="text-btn" id="credits">Music &amp; credits</button>
      </div>`
          : '<button id="settings-rules" class="action minor-enamel">Read the rules</button>'
      }
      <button id="done" class="action">Done</button></div>`,
      close,
      `Build ${buildNumber}`,
    )
    const level = get<HTMLInputElement>('#cpu-difficulty')
    const updateLevel = () => {
      const skill = difficulties[level.valueAsNumber]
      get('#skill').textContent = skill
      level.setAttribute('aria-valuetext', skill)
    }
    if (online) get('.level', panel).hidden = true
    level.oninput = () => {
      prefs.difficulty = difficulties[level.valueAsNumber]
      updateLevel()
      save()
      sound.unlock()
      sound.control('notch')
    }
    updateLevel()
    updateTitle()
    function returnTo(selector: '#settings-rules' | '#credits') {
      const scroll = panel.scrollTop
      return () => {
        show()
        panel.scrollTop = scroll
        const button = get(selector, panel)
        button.focus({preventScroll:true})
        // A rotating phone or a newly expanded toolbar may have reduced
        // the available height while the reader was in the child panel.
        const reveal = () => {
          if (!panel.open || document.activeElement !== button) return observer.disconnect()
          const bounds = panel.getBoundingClientRect()
          const target = button.getBoundingClientRect()
          if (target.bottom > bounds.bottom - 6) panel.scrollTop += target.bottom - bounds.bottom + 6
          else if (target.top < bounds.top + 6) panel.scrollTop -= bounds.top + 6 - target.top
        }
        // Browser chrome and font loading can resize the panel independently.
        const observer = new ResizeObserver(reveal)
        observer.observe(panel)
        observer.observe(button)
        observer.observe(get('article', panel))
        button.addEventListener('blur', () => observer.disconnect(), { once: true })
        reveal()
      }
    }
    on('#settings-rules', () => rulebook(returnTo('#settings-rules'), 'settings'), panel)
    on('#next-track', () => {
      if (!prefs.music) {
        prefs.music = true
        save()
        get('#music-switch', panel).setAttribute('aria-checked', 'true')
      }
      sound.nextTrack()
      updateTitle()
    })
    on('#done', close)
    for (const key of ['music', 'effects', 'ambience', 'hints', 'reduce'] as const)
      on(
        key === 'music' ? '#music-switch' : '#' + key,
        () => {
          prefs[key] = !prefs[key]
          save()
          if (key === 'music') updateTitle()
          get(key === 'music' ? '#music-switch' : '#' + key, panel).setAttribute(
            'aria-checked',
            String(prefs[key]),
          )
        },
        panel,
      )
    if (gallery) {
      on('#gallery', () => leave(gallery))
      on('#credits', () => {
        const restore = returnTo('#credits')
        popup(
          'The credits',
          `<section class="credits" aria-labelledby="heading">
            <div class="players-cut" aria-hidden="true">${[2,0,1,3].map(portrait).join('')}</div>
            <dl>
              <div><dt>Original idea</dt><dd>Dillon</dd></div>
              <div><dt>Art direction</dt><dd>Dillon</dd></div>
              <div><dt>Tailor to the raven</dt><dd>Dillon</dd></div>
              <div><dt>Understudy for the moon</dt><dd>Dillon</dd></div>
              <div><dt>Yelling at the machines</dt><dd>Coalbucket</dd></div>
              <div><dt>Everything else</dt><dd>Dillon</dd></div>
            </dl>
            <p title="Duel results on this device">${prefs.wins} wins · ${prefs.losses} losses</p>
            <p class="postscript">The fox has requested a recount.</p>
            ${fleuron}
            <p class="colophon">Alexander Holm’s <a href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noopener">Salamander Grand Piano</a> · <a class="licence" href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a><br>
            Kenney · <a href="https://versilian-studios.com/vsco-community/" target="_blank" rel="noopener">Versilian Studios</a> · CC0<br>
            Art with OpenAI · Google Fonts</p>
            <a class="libretto" href="${publicAsset('credits.txt')}" target="_blank" rel="noopener">All music, sources and licences</a>
            <button class="action minor-enamel" id="return">Settings</button>
          </section>`,
          restore,
        )
        on('#return', restore)
      })
    }
  }
  show()
}

export function showScores(back: () => void) {
  const entries = readLeaderboard()
  popup(
    'Leaderboard',
    `<div class="stack score-book"><p>Endless · On this device</p>
    ${entries.length ? '<ol class="scores"></ol>' : '<p>Defeat the fourth challenger to enter Endless.</p>'}
    <button class="action" id="done">Done</button></div>`,
    back,
  )
  for (const entry of entries) {
    const row = document.createElement('li')
    const name = document.createElement('span')
    const points = document.createElement('strong')
    name.textContent = entry.name
    points.textContent = String(entry.score)
    row.append(name, points)
    get('.scores').append(row)
  }
  on('#done', back)
}

export function loadout(back: () => void, accepted = back, previous = prefs.tray) {
  const draft = [...previous]
  let selected = 0
  popup(
    'Your dice',
    `<p>Choose a slot, then a die. Generic dice block elemental contact.</p>
    <div class="edit-grid"></div>
    <div class="eyebrow" id="slot-label"></div>
    <div class="palette">${elements.map((e) => `<button data-pick="${e}">${tile(e)}${e}</button>`).join('')}</div>
    <div class="matchup" role="status" aria-live="polite" aria-atomic="true"></div>
    <div class="tray-reset"><button class="action minor-enamel" id="reset">Reset tray</button><button class="action minor-enamel" id="shuffle">Shuffle</button></div>
    <button class="action primary" id="save">Save dice</button>`,
    back,
    'Eight dice · Five elements',
  )
  const guide = get('.matchup', panel)
  const grid = get('.edit-grid', panel)
  const label = get('#slot-label', panel)
  const slots = draft.map((_, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.onclick = () => {
      selected = i
      render()
      button.focus()
    }
    grid.append(button)
    return button
  })
  function render(preview = draft[selected]) {
    // Preserve the brass shimmer and focus on every unchanged slot.
    slots.forEach((button, i) => {
      const die = draft[i]
      if (button.dataset.element !== die) {
        button.dataset.element = die
        button.setAttribute('aria-label', `Slot ${i + 1}, ${die}`)
        button.innerHTML = tile(die)
      }
      button.setAttribute('aria-pressed', String(i === selected))
    })
    showMatchup(guide, preview)
    label.textContent = `Slot ${selected + 1} · ${draft[selected]}`
  }
  render()
  elements.forEach((e) => {
    const pick = get('[data-pick="' + e + '"]', panel)
    const preview = () => showMatchup(guide, e)
    pick.onfocus = preview
    pick.onblur = () => showMatchup(guide, draft[selected])
    pick.onpointerenter = event => {
      if (event.pointerType !== 'touch') preview()
    }
    pick.onpointerleave = event => {
      if (event.pointerType === 'touch') return
      const activePick = document.activeElement?.getAttribute('data-pick')
      const focused = elements.find(element => activePick === element)
      showMatchup(guide, focused ?? draft[selected])
    }
    pick.onclick = () => {
      draft[selected] = e
      selected = (selected + 1) % draft.length
      render(e)
    }
  })
  on('#reset', () => {
    draft.splice(0, draft.length, ...starter(prefs.animal).tray)
    selected = 0
    render()
  })
  on('#shuffle', () => {
    draft.splice(
      0,
      draft.length,
      ...defaultTray.map(() => elements[Math.floor(Math.random() * elements.length)]),
    )
    selected = 0
    render()
  })
  on('#save', () => {
    prefs.tray = draft
    save()
    accepted()
  })
}

export function itemSelection(
  back: () => void,
  initial = prefs.inventory,
  apply: (values: Item[]) => void = (values) => {
    prefs.inventory = values
    save()
    back()
  },
  title = 'Your items',
) {
  const draft = [...initial]
  popup(
    title,
    `<p>Tap again to remove an item. A wager prize needs a free slot.</p><div class="stack item-list">
  ${items.map((item) => `<button class="row" data-item="${item}"><i class="token" aria-hidden="true"></i><span><strong>${itemNames[item]}</strong><small>${itemsText[item]}</small></span></button>`).join('')}</div>
  <button class="action minor-enamel" id="random-items">Random items</button>
  <button class="action primary" id="save">Save items</button>`,
    back,
  )
  const choices = items.map(item => {
    const button = get<HTMLButtonElement>(`.item-list button[data-item="${item}"]`, panel)
    button.onclick = () => {
      const index = draft.indexOf(item)
      if (index >= 0) draft.splice(index, 1)
      else draft.push(item)
      render()
    }
    return { item, button }
  })
  function render() {
    for (const { item, button } of choices) {
      const index = draft.indexOf(item)
      const selected = index >= 0
      const duplicate = selected && draft.lastIndexOf(item) !== index
      get('small', button).textContent = duplicate ? 'Two copies. Tap to remove one.' : itemsText[item]
      button.disabled = draft.length >= 2 && !selected
      button.ariaPressed = String(selected)
    }
  }
  render()
  on('#random-items', () => {
    draft.splice(0, draft.length, ...randomItems())
    render()
  }, panel)
  on('#save', () => apply(draft), panel)
}

export function campaignItemSelection(
  back: () => void,
  owned: readonly CampaignItem[],
  carried: number,
  apply: (slots: number[]) => void,
  title: string,
) {
  const selected = new Set(owned.slice(0, carried).map((_, slot) => slot))
  const scroll = owned.length > 3 ? ' campaign-item-scroll' : ''
  popup(
    title,
    `${owned.length ? `<p>Equip up to two items. Unequipped items stay in reserve.</p>
      <div class="stack item-list${scroll}">
        ${owned.map(({ item, charges }, slot) => `<button class="row" data-item="${item}" data-slot="${slot}">
          <i class="token" aria-hidden="true"></i><span><strong>${itemNames[item]}</strong>
          <small>${charges ? `${charges} ${charges === 1 ? 'charge' : 'charges'} left` : itemsText[item]}</small></span></button>`).join('')}
      </div>` : '<p>Your inventory is empty. Win a wager to earn an item.</p>'}
      <button class="action primary" id="save">Save items</button>`,
    back,
  )
  const choices = panel.querySelectorAll<HTMLButtonElement>('.item-list button[data-slot]')
  function render() {
    choices.forEach((button, slot) => {
      button.ariaPressed = String(selected.has(slot))
      button.disabled = selected.size >= 2 && !selected.has(slot)
    })
  }
  choices.forEach((button, slot) => {
    button.onclick = () => {
      if (selected.has(slot)) selected.delete(slot)
      else if (selected.size < 2) selected.add(slot)
      render()
    }
  })
  render()
  on('#save', () => apply([...selected]), panel)
}

export function setup(online: boolean, home: () => void, replacing = false, initialCampaign = true) {
  const kit =
    () => `<button class="row" id="edit-dice" aria-label="Edit dice"><span>Dice</span><span class="mini-tray">${prefs.tray.map(tile).join('')}</span>${icon('edit')}</button>
    <button class="row" id="edit-items" aria-label="Edit items">${prefs.inventory.length ? 'Items' : 'Select items'} <span>${prefs.inventory.join(' · ')}</span>${icon('edit')}</button>`
  // Keep the enamel seats that still hold the same die. Replacing the
  // entire tray replays all eight entrances and interrupts keyboard focus.
  function syncTray() {
    const button = get('#edit-dice')
    const row = get('.mini-tray', button)
    prefs.tray.forEach((element, index) => {
      const seat = row.children[index]
      if (!seat.classList.contains(element)) seat.outerHTML = tile(element)
    })
    button.setAttribute('aria-description', prefs.tray.join(', '))
  }
  if (online) {
    const again = () => setup(true, home)
    popup(
      'Private duel',
      `<div class="stack"><div role="group" aria-label="Your duelist" class="room-players">${names.map((name, i) => `<button class="animal" aria-pressed="${prefs.animal === i}">${portrait(i)}<strong>${name}</strong></button>`).join('')}</div>${kit()}
      <button class="action primary" id="create">Create room</button><p>Or enter a friend’s room code.</p>
      <form class="join"><input aria-label="Room code" type="text" autocomplete="off" placeholder="ABC123" maxlength="6" minlength="6" pattern="[A-Za-z0-9]{6}" required><button class="action">Join room</button></form></div>`,
      () => closePanel(),
      'Two players · Live',
    )
    syncTray()
    const roomPlayers = many('.room-players .animal')
    characterPreviews(roomPlayers, (i) => {
      chooseAnimal(prefs, i)
      save()
      syncTray()
      get('#edit-items').innerHTML = (prefs.inventory.length ? 'Items' : 'Select items') +
        `<span>${prefs.inventory.join(' · ')}</span>${icon('edit')}`
      roomPlayers.forEach((card, id) => (card.ariaPressed = String(id === i)))
    })
    on('#edit-dice', () => loadout(again))
    on('#edit-items', () => itemSelection(again))
    on('#create', () => joinTable(home, again))
    get('form.join').onsubmit = (e) => {
      e.preventDefault()
      joinTable(home, again, get<HTMLInputElement>('.join input').value.trim().toUpperCase())
    }
    return
  }
  closePanel()
  sound.stage('cast')
  let side: 'animal' | 'opponent' = 'animal'
  let campaign = initialCampaign
  let cpuKit: 'personality' | 'mirror' | 'random' | Item[] = 'personality'
  const cpuKitName = () => Array.isArray(cpuKit) ? 'Manual' :
    cpuKit === 'mirror' ? 'Mirror player' : cpuKit === 'random' ? 'Random' : 'Duelist’s own'
  stage.innerHTML = `<section class="casting" aria-labelledby="cast-title">
    <living-felt class="felt" data-cloth="eclipse" aria-hidden="true"></living-felt>
    <living-felt class="felt" data-cloth="glass" aria-hidden="true"></living-felt>
    <div class="company">
      <header class="cast-head"><button class="back" id="back-home" aria-label="Main menu">${icon('back')}</button>
        <h1 id="cast-title" tabindex="-1">Choose your duelist</h1>
        <button id="cast-sky" aria-label="Switch to ${prefs.cover === 'vitrail' ? 'night' : 'day'}"></button>
      </header>
      <div class="roles" role="group" aria-label="Choosing for"><button id="animal"><span>You</span> <b></b></button><i>vs</i><button id="opponent"><span>CPU</span> <b></b></button></div>
      <div class="cast">${names.map((name, i) => `<button class="animal" style="--seat:${i}">${portrait(i)}<strong>${name}</strong><small>${bios[i]}</small></button>`).join('')}</div>
      <div class="segmented" style="--notch:${difficulties.indexOf(prefs.difficulty)}" aria-label="CPU difficulty" role="group">${difficulties.map((d) => `<button aria-pressed="${prefs.difficulty === d}" data-level="${d}">${d}</button>`).join('')}</div>
      <div class="kit"></div>
      <button class="action primary" id="begin">${replacing ? 'Replace saved duel' : 'Begin duel'}</button>
    </div></section>`
  const root = get('.casting')
  get('.kit').innerHTML = kit() + '<button id="mode" class="row"></button>'
  let modeLabel = ''
  let kitItems = ''
  function refreshKit() {
    closePanel()
    syncTray()
    const mode = campaign ? 'Campaign' : 'Exhibition'
    if (modeLabel !== mode) {
      modeLabel = mode
      const choice = get('#mode')
      choice.ariaLabel = 'Game mode · ' + mode
      choice.innerHTML = icon('trophy') + mode
    }
    const itemsKey = mode + prefs.inventory.join(',')
    if (kitItems === itemsKey) return
    kitItems = itemsKey
    const button = get('#edit-items')
    button.ariaLabel = campaign ? 'Stage items' : 'Edit items'
    button.removeAttribute('title')
    if (campaign) {
      button.innerHTML = 'Stage items'
    } else if (prefs.inventory.length) {
      const badge = (item?: Item) => item ? `<i class="kit-badge" data-gift="${item}" aria-hidden="true"></i>` : ''
      const label = prefs.inventory.length === 1 ? itemNames[prefs.inventory[0]].toLowerCase() : prefs.inventory.join(' · ')
      button.innerHTML = `${badge(prefs.inventory[0])}<span>${label}</span>${badge(prefs.inventory[1])}`
      button.title = prefs.inventory.map(i => itemNames[i]).join(' · ')
    } else button.innerHTML = 'Select items <span></span>' + icon('edit')
  }
  on('#edit-dice', () => loadout(refreshKit))
  on('#mode', modes)
  on('#edit-items', () => {
    if (!campaign) return itemSelection(refreshKit)
    popup(
      'Stage items',
      `<div class="stage-guide"><p>Start with a Lucky Charm. Win wagers to earn more items.</p>
        <p>Unspent items and Charm charges carry across rounds and challengers. Equip up to two items before the next duel and keep the rest in reserve.</p>
        <button class="action" id="done">Done</button></div>`,
      refreshKit,
    )
    on('#done', refreshKit)
  })
  function choose(mode: boolean) {
    campaign = mode
    if (mode) side = 'animal'
    refreshKit()
    show()
    get('#mode').focus({ preventScroll: true })
  }
  function cpuLoadout() {
    const current = cpuKit === 'personality'
      ? `${names[prefs.opponent]} · ${starter(prefs.opponent).inventory.map(i => itemNames[i]).join(' · ')}`
      : Array.isArray(cpuKit) ? cpuKit.map(i => itemNames[i]).join(' · ') || 'None' : cpuKitName()
    popup(
      'CPU items',
      `<div class="stack"><p>${current}</p><button class="action primary" id="personality">Duelist’s own</button>
      <button class="action" id="mirror">Mirror player</button>
      <button class="action" id="random">Random</button><button class="action" id="manual">Manual</button></div>`,
      modes,
    )
    on('#personality', () => {
      cpuKit = 'personality'
      choose(false)
    })
    on('#mirror', () => {
      cpuKit = 'mirror'
      choose(false)
    })
    on('#random', () => {
      cpuKit = 'random'
      choose(false)
    })
    on('#manual', () =>
      itemSelection(
        cpuLoadout,
        Array.isArray(cpuKit) ? cpuKit : [],
        (values) => {
          cpuKit = values
          choose(false)
        },
        'CPU items',
      ),
    )
  }
  function modes() {
    popup(
      'Game mode',
      `<div class="stack modes">
      <button class="action primary" id="campaign">Campaign</button>
      <p>Defeat three challengers and your own reflection to reach Endless. Each win adds your remaining HP to your score. A loss ends the run.</p>
      <button class="action" id="exhibition">Exhibition</button>
      <p>Face a rival of your choice. Pick both starting kits for a single duel.</p>
      <button class="row" id="cpu-items">CPU items <span>${cpuKitName()} ${icon('next')}</span></button>
      <button class="action minor-enamel" id="leaderboard">Leaderboard</button></div>`,
      refreshKit,
    )
    on('#exhibition', () => choose(false))
    on('#campaign', () => choose(true))
    on('#cpu-items', cpuLoadout)
    on('#leaderboard', () => showScores(modes))
  }
  refreshKit()
  const cards = many('.animal')
  function show() {
    for (const key of ['animal', 'opponent'] as const) {
      const tab = get('#' + key)
      tab.ariaPressed = String(key === side)
      const label = get('b', tab)
      const name = campaign && key === 'opponent' ? 'Drawn' : names[prefs[key]]
      if (label.textContent === name) continue
      const replacingName = !!label.textContent
      for (const animation of label.getAnimations()) {
        if (animation.id === 'cast-name') animation.cancel()
      }
      label.textContent = name
      if (replacingName && !motionReduced()) {
        label.animate([
          { opacity: .58, translate: '0 1px', textShadow: '0 0 5px #ffe0a278' },
          { opacity: 1, translate: '0 0', textShadow: '0 2px 3px #100900' },
        ], { id: 'cast-name', duration: 380, easing: 'cubic-bezier(.2,.72,.24,1)' })
      }
    }
    get('#cast-title').textContent = side === 'animal' ? 'Choose your duelist' : 'Choose your rival'
    cards.forEach((card, i) => {
      card.ariaPressed = String(prefs[side] === i)
      const player = prefs.animal === i
      const rival = !campaign && prefs.opponent === i
      card.dataset.role = player && rival
        ? (side === 'animal' ? 'player' : 'cpu')
        : player ? 'player' : rival ? 'cpu' : ''
    })
  }
  show()
  on('#animal', () => {
    side = 'animal'
    show()
  })
  on('#opponent', () => {
    if (campaign) return modes()
    side = 'opponent'
    show()
  })
  characterPreviews(cards, (i) => {
    if (side === 'animal') {
      chooseAnimal(prefs, i)
      refreshKit()
    } else prefs.opponent = i
    save()
    show()
  })
  many('[data-level]').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        prefs.difficulty = difficulties[i]
        save()
        get('.segmented').style.setProperty('--notch', String(i))
        many('[data-level]').forEach((b) => (b.ariaPressed = String(b === btn)))
      }),
  )
  const toggle = get<HTMLButtonElement>('#cast-sky')
  toggle.onclick = () => {
    const day = prefs.cover !== 'vitrail'
    toggle.disabled = true
    toggle.ariaLabel = day ? 'Switch to night' : 'Switch to day'
    sound.cue(day ? 'daybreak' : 'eclipse')
    prefs.cover = day ? 'vitrail' : 'nocturne'
    prefs.field = day ? 'glass' : 'eclipse'
    save()
    setTimeout(() => (toggle.disabled = false), motionReduced() ? 100 : 3600)
  }
  on('#begin', () => {
    const inventory = cpuKit === 'personality' ? starter(prefs.opponent).inventory : cpuKit === 'mirror' ? prefs.inventory : cpuKit === 'random' ? randomItems() : cpuKit
    changeScene(() => startSolo(home, undefined, inventory, campaign))
  })
  on('#back-home', () => changeScene(home))
  root.addEventListener('keydown', (e) => {
    if (!panel.open && e.key === 'Escape') {
      e.preventDefault()
      home()
    }
  })
  get('#cast-title').focus({ preventScroll: true })
}
