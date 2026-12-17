// Each corner is a rotation of the ivory generic token (top, left, right).
// Vertices follow the rim clockwise from the back, then the three lower corners.
export const corners = [[5,1,4],[1,3,2],[4,2,6],[3,5,6]]
export const pips = ['', '4', '08', '048', '0268', '02468', '023568']
export const plates: Record<string,number[][]> = {
  opening: [
    [350,766,404,781,370,812,314,796,319,850,373,865,406,837],
    [453,815,511,830,476,863,415,846,415,900,475,918,511,891],
    [574,766,613,802,568,822,525,785,518,837,560,865,606,842],
    [467,441,493,450,473,465,446,458,448,484,474,492,498,479]],
  'opening-mobile': [
    [341,899,389,911,356,942,305,928,309,974,357,992,392,963],
    [438,944,493,960,457,988,401,972,404,1020,458,1037,493,1009],
    [550,901,590,931,546,949,505,918,500,964,539,992,582,974],
    [477,649,500,655,481,670,457,663,458,686,482,694,503,682]],
  vitrail: [
    [369,788,423,800,387,832,330,819,333,873,388,885,423,856],
    [462,840,526,854,491,888,425,874,425,931,489,946,525,913],
    [600,784,647,817,596,840,551,804,548,856,590,887,637,868]],
  'vitrail-mobile': [
    [327,946,380,959,346,988,289,976,291,1030,346,1042,381,1014],
    [416,999,480,1014,443,1049,378,1032,378,1088,442,1106,479,1073],
    [530,942,578,975,528,997,481,961,479,1014,521,1042,569,1020]],
  affiche: [
    [377,785,424,797,384,830,329,817,334,865,386,884,425,847],
    [466,840,525,854,487,887,425,873,426,929,485,949,524,910],
    [599,782,648,825,595,841,550,803,550,853,593,879,639,863]],
  'affiche-mobile': [
    [382,1004,417,1013,389,1046,329,1032,337,1075,388,1095,416,1063],
    [463,1052,518,1066,480,1095,420,1081,420,1134,477,1154,516,1123],
    [588,1000,629,1034,581,1054,543,1018,548,1065,580,1093,624,1076]],
  midnight: [
    [351,765,405,779,372,813,314,796,316,850,373,868,405,837],
    [454,814,511,833,474,861,411,845,413,901,472,919,511,891],
    [568,765,612,798,566,818,524,785,518,837,560,869,604,849],
    [466,441,493,449,474,464,444,457,449,485,474,495,497,481]],
  'midnight-mobile': [
    [340,901,389,914,357,942,304,929,306,975,357,993,390,966],
    [439,942,493,961,459,987,400,972,403,1021,458,1037,493,1015],
    [550,900,589,931,546,948,505,917,501,964,540,992,582,975],
    [475,648,500,655,481,670,455,662,457,686,482,696,502,683]],
}
plates.vespers = [
  [445,493,480,481,471,516,431,525,457,553,494,541,503,510],
  [385,537,421,555,392,589,357,568,367,591,400,608,425,579],
  [465,605,495,642,456,661,430,624,425,645,448,679,482,662]]
plates['vespers-mobile'] = [
  [425,705,458,694,449,722,413,732,436,759,469,749,479,722],
  [372,742,405,759,382,787,348,770,358,790,388,805,408,778],
  [437,799,466,832,432,850,405,818,401,836,427,867,456,851]]

const faces = [[0,1,2,3],[3,2,5,4],[2,1,6,5]]
let serial = 0
export function ivory(stem: string, width: number, height: number) {
  const id = 'ivory' + ++serial
  const bright = /vitrail|affiche/.test(stem)
  const colors = bright
    ? [['#ffeabb','#fff3cc','#e2ae6b'],['#ebb977','#ffdfa0','#b97c41'],['#bc793b','#e2a966','#85502d']]
    : [['#d89657','#ffcf88','#b5763d'],['#a86232','#d89654','#80411d'],['#804421','#b97538','#5c2c14']]
  const gradients = [...colors,['#130903','#241408','#694125']].map(([a,b,c],i) =>
    `<linearGradient id="${id}-${i}" x2=".28" y2="1"><stop stop-color="${a}"/><stop offset=".42" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`).join('')
  const dice = plates[stem].map((points,k) => {
    const sides = faces.map((face,i) => {
      const [a,b,c,d] = face.map(j => [points[j*2],points[j*2+1]])
      // Bilinear projection follows perspective even on the tumbling Vespers dice.
      const at = (u:number,v:number) => a.map((n,j) =>
        (1-v)*(n*(1-u)+b[j]*u)+v*(d[j]*(1-u)+c[j]*u))
      const xy = (u:number,v:number) => at(u,v).map(x=>x.toFixed(2)).join(' ')
      const rim = `M${xy(.15,.038)} Q${xy(.038,.038)} ${xy(.038,.17)} L${xy(.038,.83)} Q${xy(.038,.962)} ${xy(.17,.962)} L${xy(.83,.962)} Q${xy(.962,.962)} ${xy(.962,.83)} L${xy(.962,.17)} Q${xy(.962,.038)} ${xy(.83,.038)}Z`
      const holes = [...pips[corners[k][i]]].map(cell => {
        const u=.235+.265*(+cell%3), v=.235+.265*Math.floor(+cell/3)
        const center=at(u,v)
        const matrix=[...at(u+.111,v).map((n,j)=>n-center[j]), ...at(u,v+.111).map((n,j)=>n-center[j]), ...center]
        return `<circle r="1" transform="matrix(${matrix.map(n=>n.toFixed(2)).join(' ')})" fill="url(#${id}-3)" stroke="#ffdb92" stroke-opacity=".48" stroke-width=".09"/>`
      }).join('')
      return `<path d="${rim}" fill="url(#${id}-${i})"/><path d="${rim}" fill="url(#${id}-grain)"/>${holes}`
    }).join('')
    return `<g data-faces="${corners[k].join('')}">${sides}</g>`
  }).join('')
  return `<svg aria-hidden="true" class="ivory-dice" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"><defs>${gradients}
    <pattern id="${id}-grain" width="17" height="19" patternUnits="userSpaceOnUse">
      <path d="M1 4l3 2 2 5m-2 -5 5 -1m6 11 -3 2" stroke="#693712" opacity=".23" stroke-width=".45" fill="none"/>
      <path d="M3 16h1M13 8h.6M11 2h.4" stroke="#662b0d" stroke-width="1.2" opacity=".33"/>
    </pattern></defs>${dice}</svg>`
}

export function mountIvory(image: HTMLImageElement) {
  const picture = image.closest('picture')!
  let rendered = ''
  const draw = () => {
    const stem = image.currentSrc.split('/').pop()?.split('.')[0]
    if (!stem || !plates[stem] || !image.naturalWidth || stem === rendered) return
    rendered = stem
    picture.querySelector('.ivory-dice')?.remove()
    picture.insertAdjacentHTML('beforeend', ivory(stem, image.naturalWidth, image.naturalHeight))
  }
  image.addEventListener('load',draw)
  if (image.complete) draw()
}
