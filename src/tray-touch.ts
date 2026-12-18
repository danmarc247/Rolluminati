// Some browsers synthesize a click when a short drag ends on its starting
// button, especially at a scroll boundary. Keep native panning and snapping.
export function guardTraySwipes(tray: HTMLElement) {
  let touch: { id: number; x: number; y: number; moved: boolean } | undefined
  let suppressUntil = 0

  tray.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return
    suppressUntil = 0
    touch = event.pointerType === 'touch'
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      : undefined
  }, { passive: true })

  function track(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    const dx = Math.abs(event.clientX - touch.x)
    const dy = Math.abs(event.clientY - touch.y)
    if (dx >= 12 && dx > dy) touch.moved = true
    if (event.type === 'pointermove') return
    if (touch.moved || event.type === 'pointercancel') suppressUntil = event.timeStamp + 500
    touch = undefined
  }
  tray.addEventListener('pointermove', track, { passive: true })
  tray.addEventListener('pointerup', track, { passive: true })
  tray.addEventListener('pointercancel', track, { passive: true })
  tray.addEventListener('click', event => {
    // Keyboard and assistive activation have no click count.
    if (event.detail && event.timeStamp < suppressUntil) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, true)
}

// Keep practice and combat on the same brass position scale.
export function trayTrack(tray: HTMLElement, track: HTMLElement, align?: () => void) {
  const thumb = track.querySelector('i')!
  return () => {
    const { scrollLeft, scrollWidth, clientWidth } = tray
    align?.()
    track.hidden = scrollWidth <= clientWidth
    if (track.hidden) return
    track.classList.toggle('more-left', scrollLeft > 1)
    track.classList.toggle('more-right', scrollWidth - clientWidth - scrollLeft > 1)
    thumb.style.width = 100 * clientWidth / scrollWidth + '%'
    thumb.style.transform = 'translateX(' + 100 * Math.max(0, Math.min(scrollWidth - clientWidth, scrollLeft)) / clientWidth + '%)'
  }
}
