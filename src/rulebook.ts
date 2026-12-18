import playerRules from '../README.md?player-rules'
import { fleuron } from './art'
import { motionReduced } from './preferences'
import { get, on, panel, popup } from './ui'
import './rulebook.css'

// Only the marked player chapters are shared with the README. Escape the prose
// before adding the two supported inline/block treatments.
const chapters = playerRules
  .split(/^### /m)
  .filter(Boolean)
  .map((chapter) => {
    const [title, ...blocks] = chapter.trim().split(/\r?\n\s*\r?\n/)
    return { title, blocks }
  })

function prose(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}

function block(text: string) {
  if (!text.startsWith('|')) return `<p>${prose(text)}</p>`
  const [header, , ...body] = text.split(/\r?\n/)
  const row = (line: string, head = false) => {
    const cells = line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((cell) => prose(cell.trim()))
    return (
      '<tr>' +
      cells.map((cell) => (head ? `<th scope="col">${cell}</th>` : `<td>${cell}</td>`)).join('') +
      '</tr>'
    )
  }
  return `<table aria-label="Gem payouts"><thead>${row(header, true)}</thead><tbody>${body.map((line) => row(line)).join('')}</tbody></table>`
}

export function rulebook(back: () => void, destination: 'practice' | 'settings' = 'practice') {
  const links = chapters
    .map(
      ({ title }, i) =>
        `<button type="button" data-chapter="${i}"><span>${i + 1}</span>${prose(title)}</button>`,
    )
    .join('')
  const entries = chapters
    .map(
      ({ title, blocks }) =>
        `<section>${fleuron}<h3 tabindex="-1">${prose(title)}</h3>${blocks.map(block).join('')}</section>`,
    )
    .join('')
  popup(
    'Rulebook',
    `<div class="rule-pages" tabindex="0" role="region" aria-label="Rules of play">
    <p class="rule-strategy"><strong>Before you throw</strong> Compare the rival’s die lifetimes with yours. The small number beside each die shows seconds left. If their strongest die expires first, you may be able to save a throw.</p>
    <nav aria-label="Chapters">${links}</nav>${entries}${fleuron}
  </div>
  <div class="rule-foot"><button id="rule-index" type="button">Contents</button>
    <button id="rule-back" type="button" class="action minor-enamel">${destination === 'settings' ? 'Settings' : 'To practice'}</button></div>`,
    back,
    'How to play',
    true,
  )
  const pages = get('.rule-pages', panel)
  const jump = (node: HTMLElement, top = node.offsetTop - 8) => {
    node.focus({ preventScroll: true })
    pages.scrollTo({ top, behavior: motionReduced() ? 'instant' : 'smooth' })
  }
  const headings = pages.querySelectorAll('h3')
  pages.querySelectorAll<HTMLButtonElement>('[data-chapter]').forEach((link, index) => {
    link.onclick = () => jump(headings[index])
  })
  on('#rule-index', () => jump(get('nav button', pages), 0), panel)
  on('#rule-back', back, panel)
}
