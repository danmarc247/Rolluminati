import { PaintClock } from './paint-clock'
import { recapGems } from './recap'
import { act, advance, createCpu, createGame } from './engine'
import { connectRoom } from './network'
import { starter, chooseAnimal } from './loadouts'
import { prefs, save } from './preferences'
import { advanceCampaign, createCampaign, createCampaignDuel, equipCampaignItems, saveCampaignScore } from './campaign'
import type { CampaignEquipment, CampaignRun } from './campaign'
import { settings, campaignItemSelection, loadout, setup, showScores } from './setup'
import { changeScene, closePanel, get, on, panel, popup } from './ui'
import { sound } from './sound'
import { Board } from './board'
import { elements, traySize, roundDuration } from './types'
import type { Action, Item, Pair, Side, State } from './types'
import { names, portrait } from './art'
import { parseSoloSnapshot, soloSaveKey as key } from './snapshot'
import type { Snapshot } from './snapshot'

export function savedDuel(): Snapshot | null {
  try {
    return parseSoloSnapshot(localStorage.getItem(key), names.length)
  } catch {
    return null
  }
}

type Room = ReturnType<typeof connectRoom>
type Exit = () => void
function cpuTray() {
  return Array.from({ length: traySize }, () => elements[Math.floor(Math.random() * elements.length)])
}

function startChallenger(home: Exit, run: CampaignRun, equipped?: CampaignEquipment) {
  play(
    {
      campaign: run,
      state: createCampaignDuel(run, [prefs.tray, cpuTray()], Math.random, equipped),
      cast: [run.player, run.opponent],
      level: prefs.difficulty,
    },
    home,
    0,
  )
}

export function startSolo(
  home: Exit,
  saved?: Snapshot,
  cpuItems: Item[] = starter(prefs.opponent).inventory,
  campaign = false,
) {
  if (saved) {
    // Restore the editor's owner without replacing the live inventory or earned dice.
    chooseAnimal(prefs, saved.cast[0])
    return play(saved, home, 0)
  }
  if (campaign) return startChallenger(home, createCampaign(prefs.animal))
  play(
    {
      state: createGame([prefs.tray, starter(prefs.opponent).tray], Math.random, [prefs.inventory, cpuItems]),
      cast: [prefs.animal, prefs.opponent],
      level: prefs.difficulty,
    },
    home,
    0,
  )
}

export function joinTable(home: Exit, back: Exit, code?: string) {
  let side: Side = 0
  let match: ReturnType<typeof play> | undefined
  let latest: State | undefined
  let closedMessage: string | undefined
  let waiting = true
  const exit = () => {
    waiting = false
    room.close()
    back()
  }
  function showClosed(message: string) {
    match?.stop()
    home()
    popup(
      'Room closed',
      '<p class="dialog-message" id="reason"></p><button class="action" id="retry">Private duel</button>',
    )
    get('#reason').textContent = message
    on('#retry', back)
  }
  popup('Private duel', '<p>Connecting to the table…</p>', exit)
  const room = connectRoom({
    code,
    animal: prefs.animal,
    tray: prefs.tray,
    items: prefs.inventory,
    onRoom(id, player) {
      side = player
      if (player === 1) return
      popup(
        'Your room',
        `<div class="stack"><p>Share this code with a friend on the same server.</p>
         <strong class="room-code" id="room-code">${id}</strong>
         <button id="copy" class="action">Copy code</button><p>Waiting for your rival…</p></div>`,
        exit,
        'Private duel',
      )
      const copy = get<HTMLButtonElement>('#copy', panel)
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(id)
          if (copy.isConnected) copy.textContent = 'Copied'
        } catch {
          if (copy.isConnected) copy.textContent = 'Select the code above'
        }
      }
    },
    onStart(cast) {
      const previous = match
      match = undefined
      latest = undefined
      changeScene(() => {
        if (!waiting) return
        previous?.stop(false)
        if (closedMessage !== undefined) return showClosed(closedMessage)
        const state = createGame([prefs.tray, prefs.tray])
        match = play({ state, cast, level: 'normal' }, home, side, room)
        if (latest) match.receive(latest)
        latest = undefined
      })
    },
    onState(state) {
      if (match) match.receive(state)
      else latest = state
    },
    onClose(message) {
      if (match?.finished()) {
        match.updateRematch(message)
        return
      }
      closedMessage = message
      changeScene(() => showClosed(message))
    },
  })
}

function play(game: Snapshot, home: Exit, me: Side, room?: Room) {
  closePanel()
  let s = game.state,
    ended = false,
    paused = false,
    live = false,
    closed = false
  sound.stage('table')
  let cpu = createCpu(game.level)
  const initialRound = s.round
  // Resolution updates this array in place before the engine deals a new one.
  const roundGems = s.gems
  const startingItems = s.inventory[1].slice()
  const run = game.campaign
  let outcomeCounted = s.phase === 'over'
  const mode = run
    ? run.mode === 'campaign'
      ? 'Campaign ' + (run.stage + 1) + ' of 4'
      : 'Endless ' + (run.endlessWins + 1)
    : ''
  function launch(next: Exit) {
    if (closed) return
    changeScene(() => {
      stop()
      next()
    })
  }

  const board = new Board(me, game.cast, !!room, action, menu, togglePause, game.hand)
  if (mode) get('#count .eyebrow').textContent = mode
  let acknowledgingWager = false
  let preparedRound = initialRound
  let frame = 0,
    last = performance.now(),
    countdown = 3000,
    shown = -1,
    savedAt = 0
  const hudClock = new PaintClock()
  const listeners = new AbortController()
  const opts = { signal: listeners.signal }
  const idleSaves = typeof window.requestIdleCallback === 'function'
  let pendingSave: number | undefined
  function cancelSave() {
    if (pendingSave === undefined) return
    if (idleSaves) window.cancelIdleCallback(pendingSave)
    else window.clearTimeout(pendingSave)
    pendingSave = undefined
  }
  function store() {
    cancelSave()
    if (room || ended || closed) return true
    savedAt = performance.now()
    try {
      game.hand = board.handLayout(s.round)
      localStorage.setItem(key, JSON.stringify(game))
      return true
    } catch {
      return false
    }
  }
  function queueSave() {
    if (pendingSave !== undefined) return
    const saveLatest = () => {
      pendingSave = undefined
      store()
    }
    // Let the board paint before serializing a routine snapshot. Forced
    // saves still cancel this job and write current state synchronously.
    pendingSave = idleSaves
      ? window.requestIdleCallback(saveLatest, { timeout: 500 })
      : window.setTimeout(saveLatest, 40)
  }
  function stop(closeRoom = true) {
    closed = true
    cancelSave()
    listeners.abort()
    cancelAnimationFrame(frame)
    board.destroy()
    if (closeRoom) room?.close()
    sound.suspend(false)
    sound.intensity(0.08)
    closePanel()
  }
  function leave() {
    launch(home)
  }
  function resume() {
    closePanel()
    paused = false
    board.setPaused(false)
    board.holdFlight(!live || s.phase !== 'play')
    last = performance.now()
    hudClock.reset()
    sound.suspend(false)
    if (!room) frame = requestAnimationFrame(loop)
  }
  function freeze() {
    paused = true
    board.holdFlight(true)
    board.setPaused(true)
    cancelAnimationFrame(frame)
    sound.suspend(true)
    return store()
  }
  function togglePause() {
    if (room || ended || closed || panel.open) return
    if (paused) resume()
    else freeze()
  }
  function menu() {
    if (ended || closed) return
    if (room) {
      popup(
        'Duel menu',
        `<div class="stack"><p>The clock is still running. Leaving ends the duel for both players.</p>
        <button id="resume" class="action primary">Keep playing</button><button class="action" id="options">Settings</button><button id="leave" class="action">Leave duel</button></div>`,
        () => closePanel(),
      )
      on('#resume', () => closePanel())
      on('#options', () => settings(menu, undefined, true))
      on('#leave', leave)
      return
    }
    const saved = freeze()
    popup(
      'Duel paused',
      `<div class="stack">
       <button class="action primary" id="resume">Resume</button>
       <button class="action" id="options">Settings</button>
       ${saved ? '<button class="action minor-enamel" id="save-exit">Save &amp; exit</button>' : '<p>Device storage is unavailable. You can continue playing here.</p>'}
       <button class="action minor-enamel" id="discard">Abandon duel</button>
    </div>`,
      resume,
      `Round ${s.round} · Gem ${s.segment + 1}`,
    )
    on('#resume', resume)
    on('#options', () => {
      prefs.difficulty = game.level
      settings(() => {
        if (game.level !== prefs.difficulty) {
          game.level = prefs.difficulty
          cpu = createCpu(game.level)
        }
        menu()
      })
    })
    if (saved) on('#save-exit', leave)
    on('#discard', () => {
      popup(
        'Abandon duel?',
        '<div class="stack"><p>This removes the current save.</p><button class="action" id="cancel">Keep duel</button><button id="abandon" class="action primary">Abandon</button></div>',
        menu,
      )
      on('#cancel', menu)
      on('#abandon', () => {
        try {
          localStorage.removeItem(key)
        } catch {}
        leave()
      })
    })
  }
  function prepareIntermission() {
    if (preparedRound === s.round) return
    preparedRound = s.round
    s.trays[1] = cpuTray()
  }
  function intermission() {
    paused = true
    cancelAnimationFrame(frame)
    board.settleRound(roundGems, s.hp)
    prepareIntermission()
    store()
    sound.accent('round')
    sound.intensity(0.18)
    sound.roundScore()
    const next = () => launch(() => play(game, home, me))
    function recap() {
      popup(
        'End of round ' + initialRound,
        `<div class="stack">
        <p>You · ${s.hp[me]} HP &nbsp; / &nbsp; ${names[game.cast[1 - me]]} · ${s.hp[1 - me]} HP</p>
        ${recapGems(roundGems, me)}
        <button class="action primary" id="keep-dice">Continue with dice</button>
        <button class="action" id="new-dice">Select new dice</button>
        <button class="action minor-enamel" id="round-save">Save &amp; exit</button></div>`,
        null,
        mode,
      )
      on('#keep-dice', next)
      on('#new-dice', () =>
        loadout(
          recap,
          () => {
            s.trays[0] = [...prefs.tray]
            store()
            next()
          },
          s.trays[0],
        ),
      )
      on('#round-save', () => {
        if (store()) leave()
        else get('#round-save').textContent = 'Storage unavailable'
      })
    }
    recap()
  }
  let rematchMessage: string | undefined
  function updateRematch(message: string) {
    rematchMessage = message
    const button = panel.querySelector<HTMLButtonElement>('#private-rematch')
    if (button && panel.open) {
      button.disabled = true
      const status = get('#rematch-status', panel)
      status.hidden = false
      status.textContent = message
    }
  }
  function recordResult() {
    if (outcomeCounted) return
    outcomeCounted = true
    if (s.winner === me) prefs.wins++
    else prefs.losses++
    save()
  }
  function finish() {
    cancelSave()
    const won = s.winner === me
    const canContinue = !room && run && won
    if (canContinue) store()
    ended = true
    closePanel()
    if (room && s.winner === null) {
      sound.stage('result')
      sound.intensity(0.2)
      setTimeout(() => {
        if (closed) return
        popup(
          'Draw',
          `<div class="stack outcome">
          <p>Both duelists were knocked out in round ${s.round}.</p>
          <strong>${s.hp[me]} HP &nbsp;·&nbsp; ${s.hp[1 - me]} HP</strong>
          ${recapGems(s.gems, me, true)}
          <button class="action primary" id="private-rematch">Rematch</button>
          <p id="rematch-status" role="status" hidden></p>
          <button class="action" id="exit">Main menu</button></div>`,
          leave,
          'Knockout',
        )
        on('#private-rematch', () =>
          updateRematch(room.rematch() ? 'Waiting for your rival…' : 'The room is closed.'),
        )
        if (rematchMessage !== undefined) updateRematch(rematchMessage)
        on('#exit', leave)
      }, 850)
      return
    }
    if (!room && !canContinue) {
      try {
        localStorage.removeItem(key)
      } catch {}
    }
    recordResult()
    sound.stage('result')
    sound.cue(won ? 'victory' : 'defeat')
    sound.intensity(won ? 0.88 : 0.2)
    const winner = game.cast[s.winner!]
    const next = run ? advanceCampaign(run, s) : null
    const endlessLoss = next?.mode === 'endless' && !won
    function outcome() {
      if (closed) return
      const label = !next
        ? 'Rematch'
        : !won
          ? 'Restart campaign'
          : next.mode === 'campaign'
            ? 'Next challenger'
            : run?.mode === 'campaign'
              ? 'Begin Endless'
              : 'Continue Endless'
      popup(
        won ? 'Victory' : 'Defeat',
        `<div class="stack outcome">${portrait(winner)}
        <p>${names[winner]} wins in round ${s.round}.</p>
        <strong>${s.hp[me]} HP &nbsp;·&nbsp; ${s.hp[1 - me]} HP</strong>
        ${recapGems(s.gems, me, Boolean(room))}
        ${next && won ? `<p class="campaign-progress">+${s.hp[me]} points for your remaining HP. ${next.mode === 'campaign'
          ? `Next up, ${next.stage === 3 ? 'your reflection' : names[next.opponent]}. Both duelists start at 100 HP.`
          : 'Your rival draws two items at random. Both duelists start at 100 HP.'}</p>` : ''}
        ${next ? `<p>Score · ${next.score}${next.mode === 'endless' ? ` &nbsp; Endless wins · ${next.endlessWins}` : ''}</p>` : ''}
        ${
          endlessLoss
            ? `<form id="name-entry"><input id="score-name" maxlength="20" required aria-label="Your name" placeholder="Your name" autocomplete="off">
          <button class="action primary" id="enter-score">Save score</button><small id="score-error" role="status"></small></form>`
            : ''
        }
        ${room ? '' : `<button class="action ${endlessLoss ? '' : 'primary'}" id="again">${label}</button>`}
        ${won && next ? '<button class="action minor-enamel" id="change-dice">Select new dice</button>' : ''}
        <button class="action" id="exit">Main menu</button></div>`,
        leave,
        mode || 'Knockout',
      )
      get('.outcome .portrait').dataset.face = '1'
      if (endlessLoss && next) {
        get<HTMLFormElement>('#name-entry').onsubmit = (e) => {
          e.preventDefault()
          const name = get<HTMLInputElement>('#score-name').value.trim()
          if (!name) {
            get('#score-error').textContent = 'Enter a name.'
            return
          }
          if (!saveCampaignScore(next, name)) {
            get('#score-error').textContent = 'Storage unavailable.'
            return
          }
          showScores(leave)
        }
      }
      const again = () => {
        if (!next) {
          const trays: Pair<State['trays'][0]> = [s.trays[0].slice(0, traySize), cpuTray()]
          const state = createGame(trays, Math.random, [prefs.inventory, startingItems])
          return launch(() => play({ state, cast: game.cast, level: game.level }, home, 0))
        }
        if (!won) return launch(() => setup(false, home, false, true))
        campaignItemSelection(
          outcome,
          next.reserve,
          s.inventory[0].length,
          slots => {
            const equipped = equipCampaignItems(next, slots)
            launch(() => startChallenger(home, equipped.run, { charges: equipped.charges, previousRound: s.round }))
          },
          next.mode === 'endless' ? 'Endless items' : 'Challenger items',
        )
      }
      if (won && next) on('#change-dice', () => loadout(outcome, again))
      if (!room) on('#again', again)
      on('#exit', leave)
    }
    setTimeout(outcome, 850)
  }
  function render() {
    if (!room && s.round !== initialRound) {
      intermission()
      return
    }
    board.paint(s, live)
    if (!ended && s.phase === 'over') finish()
  }
  function beforeWager() {
    const wager = s.wager
    if (!wager) return
    return {
      board: { ...s },
      wager: { ...wager, rolls: [...wager.rolls] },
      hp: [...s.hp],
      event: s.events.at(-1)?.id ?? 0,
    }
  }
  function acknowledgeResult(before: ReturnType<typeof beforeWager>) {
    if (!before || s.wager) return false
    acknowledgingWager = true
    cancelAnimationFrame(frame)
    const wager = before.wager
    const events = s.events.filter((event) => event.id > before.event)
    const passed = events.some((event) => event.kind === 'pass')
    const stolen = events.find((event) => event.kind === 'stolen')
    const hit = events.find((event) => event.kind === 'hit')
    const damage = hit?.amount ?? 0
    const prize = events.find((event) => event.kind === 'prize')?.item
    const finalRoll = events.find((event) => event.kind === 'roll' && event.side === wager.turn)?.amount
    const rolls = finalRoll === undefined ? wager.rolls : [...wager.rolls, finalRoll]
    const rollTotal = rolls.reduce((sum, roll) => sum + roll, 0)
    const revived = events.find((event) => event.kind === 'item' && event.item === 'feather')
    const hitSide = hit?.side === 1 ? 0 : 1
    const target = hitSide === me ? 'Your HP' : names[game.cast[hitSide]] + '’s HP'
    const owner = wager.owner === me ? 'You' : names[game.cast[wager.owner]]
    const stealer = stolen?.side === me ? 'You' : names[game.cast[1 - me]]
    const prizeNames = {
      potion: 'Healing Potion',
      feather: 'Revive Feather',
      charm: 'Lucky Charm',
      void: 'Void Die',
    }
    let title = 'Wager won'
    let detail = `${owner} won the wager and dealt ${damage} HP damage.`
    let itemWon = !passed
    if (passed) {
      title = 'Safe Strike'
      detail = `${owner} dealt ${damage} HP damage. No prize.`
    } else if (stolen) {
      title = 'Wager stolen'
      detail = `${stealer} stole the wager. No damage was dealt.`
    } else if (wager.phase === 'steal-turn') {
      title = 'Steal failed'
      detail = 'Neither duelist took damage or won the item.'
      itemWon = false
    }
    // Keep the old gem and any airborne die on screen through the result.
    board.paint({
      ...before.board,
      hp: s.hp,
      inventory: s.inventory,
      events: s.events,
      wager: null,
    }, live)
    if (s.round !== initialRound) prepareIntermission()
    if (run && s.phase === 'over' && s.winner === me) recordResult()
    store()
    popup(
      title,
      `<div class="stack wager-receipt">
        <p>${detail}</p>
        ${rolls.length ? `<p>${rolls.join(' + ')}${rolls.length > 1 ? ' = ' + rollTotal : ''} · Target ${wager.target}${wager.bank ? ' · Bank ' + wager.bank : ''}</p>` : ''}
        ${damage ? `<strong>${target} · ${before.hp[hitSide]} → ${s.hp[hitSide]}</strong>` : ''}
        ${revived ? '<p>Revive Feather restored 10 HP.</p>' : ''}
        ${itemWon ? `<p>${prize ? 'Prize won · ' + prizeNames[prize] : 'Inventory full. The item was left behind.'}</p>` : ''}
        <button id="wager-continue" class="action primary">Continue</button></div>`,
      null,
      'Wager result',
    )
    const next = get<HTMLButtonElement>('#wager-continue')
    next.onkeydown = (event) => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
    }
    next.onclick = () => {
      if (!acknowledgingWager || closed) return
      acknowledgingWager = false
      if (s.round === initialRound) closePanel()
      last = performance.now()
      hudClock.reset()
      render()
      if (!paused && !ended) frame = requestAnimationFrame(loop)
    }
    next.focus({ preventScroll: true })
    return true
  }
  function action(a: Action) {
    if (paused || acknowledgingWager || ended || closed || panel.open) return
    if (
      !live &&
      (room || s.phase !== 'play' || a.type !== 'throw' || s.elapsed !== 0 || s.spent[me].length >= 3)
    )
      return
    if (room) {
      if (a.type === 'throw') sound.cue('click')
      room.send(a)
      return
    }
    const before = beforeWager()
    if (act(s, me, a)) {
      if (a.type === 'throw') sound.cue('click')
      if (acknowledgeResult(before)) return
      render()
      store()
    }
  }
  function loop(now: number) {
    if (paused || acknowledgingWager || ended || closed) return
    let dt = Math.max(0, now - last)
    last = now
    if (!live) {
      countdown = Math.max(0, countdown - dt)
      // A fresh numeric lead-in is a reservation window for both players.
      // No die lands and no gem gains time until play starts.
      if (!room && !s.elapsed && countdown > 0) {
        const serial = s.spent[1].length
        const actionCount = s.events.length
        cpu(s, dt, countdown)
        if (serial !== s.spent[1].length || s.events.length !== actionCount) render()
      }
      const n = Math.ceil(countdown / 1000)
      if (n !== shown) {
        shown = n
        board.countdown(n)
        if (n || !room) sound.cue(n ? 'tick' : 'start')
      }
      if (!n && !room) {
        live = true
        render()
        store()
      }
    } else if (!room) {
      while (dt > 0 && s.phase !== 'over') {
        const step = Math.min(50, dt, s.phase === 'play' ? roundDuration - s.elapsed : dt)
        advance(s, step)
        if (s.round !== initialRound) {
          intermission()
          return
        }
        const before = beforeWager()
        cpu(s, step)
        if (acknowledgeResult(before)) return
        if (s.round !== initialRound) {
          intermission()
          return
        }
        dt -= step
      }
      if (hudClock.step(now) !== undefined || s.phase === 'over') {
        render()
      } else if (s.phase === 'play') board.progress(s)
      if (now - savedAt >= 1000) queueSave()
    }
    if (!paused && !ended && (!live || !room)) frame = requestAnimationFrame(loop)
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (panel.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        e.preventDefault()
        if (!room && e.key.toLowerCase() === 'p') togglePause()
        else menu()
        return
      }
      if (paused) return
      if (/^[1-9]$/.test(e.key)) board.throwAt(Number(e.key) - 1)
      if (e.key.toLowerCase() === 'r') action({ type: s.wager?.phase === 'offer' ? 'wager' : 'roll' })
      if (e.key.toLowerCase() === 'h') action({ type: s.wager?.phase === 'offer' ? 'cash-out' : 'hold' })
    },
    opts,
  )
  if (!room) {
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden && !paused && !acknowledgingWager) menu()
      },
      opts,
    )
    window.addEventListener('pagehide', store, opts)
  }
  render()
  store()
  frame = requestAnimationFrame(loop)
  return {
    stop,
    finished: () => ended,
    updateRematch,
    receive(state: State) {
      if (closed || ended) return
      s = state
      if (!live) {
        live = true
        board.countdown(0)
        sound.cue('start')
        cancelAnimationFrame(frame)
      }
      render()
    },
  }
}
