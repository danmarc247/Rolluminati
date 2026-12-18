import { icon, rewardName } from './art'
import type { Gem, Side } from './types'
import './recap.css'

export function gemOwner(gem: Gem, me: Side, online: boolean) {
  if (gem.winner === null) return gem.tied ? 'Tie' : '–'
  return gem.winner === me ? 'You' : online ? 'Rival' : 'CPU'
}

// A wager can transfer its prize. The timeline always records control.
export function recapGems(gems: Gem[], me: Side, online = false) {
  const resolved = gems.filter(g => g.grade !== 'unrevealed')
  if (!resolved.length) return ''
  const rival = online ? 'Rival' : 'CPU'
  const mine = resolved.filter(g => g.winner === me).length
  const theirs = resolved.filter(g => g.winner === 1 - me).length
  const last = resolved[5]
  const receipt = last && last.winner !== null && last.damage > 0
    ? `<p class="last-hit">Gem 6 · ${gemOwner(last, me, online)} dealt ${last.damage} damage</p>`
    : ''
  const tie = resolved.find(g => g.tied)
  const key = [
    tie ? `Tie · ${tie.damage} damage each` : '',
    resolved.some(g => !g.tied && g.winner === null) ? '0–0 · No damage' : '',
  ].filter(Boolean)
  const entries = resolved.map((g, index) => {
    const owner = gemOwner(g, me, online)
    const result = g.winner === null ? (g.tied ? 'Tied' : 'Unclaimed') : owner + ' claimed'
    const split = g.control[me] + '–' + g.control[1 - me]
    const neutral = 10 - g.control[0] - g.control[1]
    const outcome = g.tied ? `, ${g.damage} damage each` : g.winner === null ? ', no damage' : ''
    const label = `Gem ${index + 1} · ${rewardName[g.reward]} · ${result} · You ${g.control[me]}s, ${rival} ${g.control[1 - me]}s, neutral ${neutral}s${outcome}`
    return `<li data-owner="${owner}" style="--step:${index}" aria-label="${label}" title="${label}">
      <span class="jewel ${g.reward}">${icon(g.reward)}</span>
      <b>${owner}</b>
      <i class="split-rail" aria-hidden="true" style="--mine:${g.control[me] * 10}%;--theirs:${g.control[1-me] * 10}%"></i>
      <span>${split}</span></li>`
  }).join('')
  return `<section class="round-record" aria-label="Gem control">
    <div><b>You ${mine}</b>Gems claimed<b>${rival} ${theirs}</b></div>
    ${receipt}
    <ol role="list" aria-label="Seconds controlled by you and ${rival}">${entries}</ol>
    <span>Seconds in control · You – ${rival}</span>
    ${key.length ? `<small class="split-key">${key.map(text => `<span>${text}</span>`).join('')}</small>` : ''}
  </section>`
}
