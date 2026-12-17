import './daylight.css'
import { publicAsset } from './public-assets'

// The inner lips of the three metal castings, traced on the original atlas.
// An independent piece of coloured glass sits just under each lip in daylight.
const wells = {
  solo: {
    crop: '2 1023 240',
    outline:
      'M61 159Q87 112 142 97C222 109 265 121 392 58L796 58C876 58 891 28 952 73Q1010 128 963 159L921 154L904 168L922 172L889 204Q802 214 362 212C277 212 264 174 145 206Q106 152 81 153Z',
    colors: ['#681115', '#ff6935', '#be2318', '#901424', '#ce281e', '#ff8956'],
  },
  duel: {
    crop: '249 1023 223',
    outline:
      'M91 408C72 374 148 303 280 307C436 309 556 248 601 305C662 345 875 295 947 291Q916 314 902 368Q878 454 807 444C745 394 610 455 470 450C320 446 220 403 119 415L116 409Z',
    colors: ['#03394d', '#20dcd1', '#008b99', '#025b82', '#036a8b', '#00bfbb'],
  },
  learn: {
    crop: '475 1023 221',
    outline:
      'M20 618Q14 551 87 525Q132 514 158 531Q174 520 227 531C411 558 660 496 883 529L948 547Q1000 570 976 611Q958 645 896 655Q865 660 865 641Q844 650 875 666L863 674Q801 626 704 664Q635 686 604 646Q586 682 488 665Q433 640 370 660Q311 682 288 643Q258 683 194 659Q123 620 60 651Q31 654 20 618Z',
    colors: ['#a95515', '#fff3aa', '#f7be49', '#ffe4a0', '#fac868', '#f99432'],
  },
}
export function daylightFace(name: keyof typeof wells) {
  const { crop, outline, colors } = wells[name]
  const id = 'glass-' + name
  return `<svg class="day-face" aria-hidden="true" focusable="false" viewBox="0 ${crop}" preserveAspectRatio="none">
    <defs>
      <radialGradient id="${id}" cy=".53" r=".72">
        ${[4, 3, 2, 1, 5, 0].map((n, i) => `<stop offset="${[0, 0.34, 0.57, 0.74, 0.88, 1][i]}" stop-color="${colors[n]}"/>`).join('')}
      </radialGradient>
      <clipPath id="${id}-lip"><path d="${outline}"/></clipPath>
    </defs>
    <g clip-path="url(#${id}-lip)">
      <path d="${outline}" fill="url(#${id})"/>
      <image href="${publicAsset('art/lilies.webp')}" x="0" y="0" width="1024" height="819" preserveAspectRatio="none" opacity=".51" style="mix-blend-mode:soft-light"/>
      <path d="${outline}" fill="none" stroke="#481600" stroke-opacity=".28" stroke-width="15"/>
      <path d="${outline}" fill="none" stroke="#ffe497" stroke-opacity=".68" stroke-width="4"/>
    </g>
  </svg>`
}
