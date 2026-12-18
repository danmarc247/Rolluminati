import { publicAsset } from './public-assets'

// Centre and radii on the original engraving. Each aperture is stationary:
// a wing cannot carry the neighbouring brass orbit along on its return stroke.
type Part = [string, number, number, number, number]
const prints: Record<string, Part[]> = {
  eclipse: [
    ['bloom',108,85,101,80], ['bud',1459,51,43,43], ['bud',1436,134,25,32],
    ['bloom',95,921,75,58], ['bloom',1490,922,81,62],
    ['head',317,49,31,22], ['jaw',329,57,12,6], ['wing',273,40,31,18], ['paw',320,89,16,19],
    ['head',1291,49,27,24], ['wing',1363,47,51,26], ['paw',1317,131,14,20],
    ['head',181,783,32,20], ['jaw',195,794,11,6], ['ear',143,767,31,13],
    ['paw',181,830,20,19], ['head',376,947,25,20], ['jaw',386,964,13,6],
    ['head',1401,789,26,24], ['jaw',1390,801,13,11], ['wing',1480,761,47,34],
    ['paw',1400,870,16,15], ['paw',1394,844,12,14], ['head',1322,854,21,13],
    ['paw',1338,872,11,8],
  ],
  'eclipse-mobile': [
    ['bloom',78,48,69,46], ['bloom',834,56,71,51], ['bud',68,197,18,26],
    ['bloom',83,1645,68,55], ['bloom',826,1655,69,59], ['bud',858,576,31,39],
    ['wing',23,487,22,34], ['wing',65,541,40,33], ['head',779,1583,24,16],
    ['ear',763,1571,20,12], ['shell',821,1563,30,26],
  ],
  glass: [
    ['bloom',211,79,119,72], ['bloom',1375,79,119,72],
    ['bloom',205,911,107,72], ['bloom',1380,911,107,72],
    ['bud',70,332,54,43], ['bud',1515,332,54,43],
    ['wing',746,57,46,23], ['wing',840,57,46,23],
    ['wing',746,918,46,24], ['wing',840,918,46,24],
    ['wing',94,459,35,23], ['wing',1494,459,35,23],
  ],
  'glass-mobile': [
    ['bloom',89,51,70,50], ['bloom',783,69,73,55],
    ['bloom',73,1739,68,64], ['bloom',775,1761,72,56],
    ['wing',799,369,23,17], ['wing',842,342,20,21],
    ['bud',70,137,19,30], ['bud',808,199,21,29],
  ],
  herbal: [
    ['bloom',165,99,120,99], ['bloom',1411,109,91,87],
    ['bloom',165,864,89,83], ['bloom',1408,864,112,95],
    ['wing',50,66,34,32], ['wing',1530,66,34,32],
    ['wing',51,927,34,32], ['wing',1530,927,34,32],
  ],
}

// Reconstruct only tiny pieces of the CSS nine-slice, once per size. The
// compositor then moves each engraving without a JS animation loop.
class LivingFelt extends HTMLElement {
  private size = new ResizeObserver(() => this.fit())
  private orientation = matchMedia('(orientation: portrait)')
  private motion = matchMedia('(prefers-reduced-motion: reduce)')
  private preference = new MutationObserver(() => this.fit())
  private revision = 0
  private key = ''
  connectedCallback() {
    this.size.observe(this)
    this.orientation.addEventListener('change', this.fit)
    this.motion.addEventListener('change', this.fit)
    this.preference.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  }
  disconnectedCallback() {
    this.size.disconnect()
    this.preference.disconnect()
    this.orientation.removeEventListener('change', this.fit)
    this.motion.removeEventListener('change', this.fit)
    this.revision++
    this.key = ''
  }
  private fit = async () => {
    const field = this.dataset.cloth!
    const portrait = this.orientation.matches
    const name = field + (portrait && field !== 'herbal' ? '-mobile' : '')
    const {width:w, height:h} = this.getBoundingClientRect()
    const corner = parseFloat(getComputedStyle(this).borderImageWidth)
    const quiet = this.motion.matches || document.documentElement.classList.contains('still')
    const key = [name,w,h,corner,quiet].join('/')
    if (key === this.key) return
    this.key = key
    const revision = ++this.revision
    this.replaceChildren()
    if (quiet || !w || !h || !prints[name]) return
    const image = new Image()
    image.src = publicAsset('art/' + name + '.webp')
    try { await image.decode() } catch { return }
    if (revision !== this.revision || !this.isConnected) return
    const cover = portrait && field === 'herbal'
    const scale = Math.max(w/image.width,h/image.height)
    function axis(length:number, span:number) {
      const cuts = [0,180,length-180,length]
      const edges = cover ? cuts.map(n => (span-length*scale)/2+n*scale) : [0,corner,span-corner,span]
      const project = (n:number) => {
        const i = n < 180 ? 0 : n < length-180 ? 1 : 2
        return edges[i]+(n-cuts[i])*(edges[i+1]-edges[i])/(cuts[i+1]-cuts[i])
      }
      return {cuts,edges,project}
    }
    const X = axis(image.width,w), Y = axis(image.height,h)
    const group = document.createDocumentFragment()
    prints[name].forEach(([part,x,y,rx,ry],i) => {
      const l = X.project(x-rx), top = Y.project(y-ry)
      const width = X.project(x+rx)-l, height = Y.project(y+ry)-top
      if (l+width < 0 || top+height < 0 || l>w || top>h) return
      const slot = document.createElement('span')
      slot.dataset.etch = part
      const art = document.createElement('canvas')
      const dpr = Math.min(2,devicePixelRatio)
      art.width = Math.ceil(width*dpr)
      art.height = Math.ceil(height*dpr)
      const ctx = art.getContext('2d')
      if (!ctx) return
      ctx.scale(art.width/width,art.height/height)
      ctx.translate(-l,-top)
      for (let a=0;a<3;a++) for (let b=0;b<3;b++) {
        if (X.edges[a+1]<=l || X.edges[a]>=l+width || Y.edges[b+1]<=top || Y.edges[b]>=top+height) continue
        ctx.drawImage(image,X.cuts[a],Y.cuts[b],X.cuts[a+1]-X.cuts[a],Y.cuts[b+1]-Y.cuts[b],
          X.edges[a],Y.edges[b],X.edges[a+1]-X.edges[a],Y.edges[b+1]-Y.edges[b])
      }
      slot.style.cssText = `left:${l}px;top:${top}px;width:${width}px;height:${height}px;--beat:${(part==='head'?4.6:part==='bloom'?10:7)+i*1.71%4}s;--phase:-${i*2.37+.7}s;--pivot:${x>image.width/2?'79%':'21%'}`
      slot.append(art)
      group.append(slot)
    })
    this.append(group)
  }
}
if (!customElements.get('living-felt')) customElements.define('living-felt',LivingFelt)
