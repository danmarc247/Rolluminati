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
  const entries = resolved.map((g, index) => {
    const owner = gemOwner(g, me, online)
    const result = g.winner === null ? (g.tied ? 'Tied' : 'Unclaimed') : owner + ' claimed'
    const split = g.control[me] + '–' + g.control[1 - me]
    const label = `Gem ${index + 1} · ${rewardName[g.reward]} · ${result} · You ${g.control[me]}s, ${rival} ${g.control[1 - me]}s`
    return `<li data-owner="${owner}" style="--step:${index}" aria-label="${label}" title="${label}">
      <span class="jewel ${g.reward}">${icon(g.reward)}</span>
      <b>${owner}</b><span>${split}</span></li>`
  }).join('')
  return `<section class="round-record" aria-label="Gem control">
    <div><b>You ${mine}</b>Gems claimed<b>${rival} ${theirs}</b></div>
    <ol role="list" aria-label="Seconds controlled by you and ${rival}">${entries}</ol>
    <span>Seconds in control · You – ${rival}</span>
  </section>`
}
