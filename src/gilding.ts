// Extract one small alpha stencil per painted inscription on image load.
// No text rendering approximation. Both the internal shading and the reflection
// on the brass follow the calligrapher's strokes, including the flourishes.
import './gilding.css'

export function gild(plate: HTMLImageElement, day: boolean) {
  const box = document.createElement('span')
  box.className = 'calligraphy ' + (day ? 'ink' : 'leaf')
  box.ariaHidden = 'true'
  const ribbon = document.createElement('i')
  box.append(ribbon)
  plate.closest('picture')!.append(box)

  let source = ''
  let uri = ''
  function prepare() {
    if (!plate.isConnected || !plate.naturalWidth || source === plate.currentSrc) return
    const wide = plate.naturalWidth > plate.naturalHeight
    const [left, top, right, bottom] = wide
      ? [0.47, 0.045, 0.989, 0.378]
      : day
        ? [0.112, 0.043, 0.904, 0.17]
        : [0.064, 0.033, 0.953, 0.17]
    const w = right - left,
      h = bottom - top
    const stencil = document.createElement('canvas')
    stencil.width = Math.min(780, Math.round(plate.naturalWidth * w))
    stencil.height = Math.round((((stencil.width * h) / w) * plate.naturalHeight) / plate.naturalWidth)
    const ctx = stencil.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const src = plate.currentSrc
    source = src
    const width = plate.naturalWidth,
      height = plate.naturalHeight
    ctx.drawImage(
      plate,
      left * width,
      top * height,
      width * w,
      height * h,
      0,
      0,
      stencil.width,
      stencil.height,
    )
    const alpha = ctx.getImageData(0, 0, stencil.width, stencil.height)
    const data = alpha.data
    for (let i = 0; i < data.length; i += 4) {
      // Gilt is pale ochre. The day inscription is Prussian blue against ivory.
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2]
      const coverage = day
        ? Math.min((125 - r) / 78, (b - r + 18) / 45, (158 - g) / 62)
        : Math.min((r - 97) / 105, (g - 76) / 75, (b - 31) / 44)
      data[i + 3] = 255 * Math.max(0, Math.min(1, coverage))
      data[i] = data[i + 1] = data[i + 2] = 255
    }
    ctx.putImageData(alpha, 0, 0)
    stencil.toBlob((blob) => {
      stencil.width = stencil.height = 1
      if (!blob || !box.isConnected || src !== source) return
      if (uri) URL.revokeObjectURL(uri)
      uri = URL.createObjectURL(blob)
      box.style.cssText = `left:${left * 100}%;top:${top * 100}%;width:${w * 100}%;height:${h * 100}%;mask-image:url("${uri}");-webkit-mask-image:url("${uri}");`
      box.classList.add('engraved')
    })
  }
  plate.addEventListener('load', prepare)
  if (plate.complete) prepare()
  const scene = plate.closest('.cover')!
  const observer = new MutationObserver(() => {
    if (box.isConnected) return
    observer.disconnect()
    if (uri) URL.revokeObjectURL(uri)
    plate.removeEventListener('load', prepare)
  })
  observer.observe(scene.parentElement!, { childList: true })
}
