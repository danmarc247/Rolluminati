// Some browsers synthesize a click when a short drag ends on its starting
// button, especially at a scroll boundary. Keep native panning and snapping.
export function guardTraySwipes(tray: HTMLElement) {
  let drag: { id: number; x: number; y: number; moved: boolean; mouse: boolean; start: number } | undefined
  let suppressUntil = 0

  tray.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return
    suppressUntil = 0
    const mouse = event.pointerType === 'mouse' && event.button === 0 && tray.scrollWidth > tray.clientWidth
    drag = mouse || event.pointerType === 'touch' || event.pointerType === 'pen'
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, mouse, start: mouse ? tray.scrollLeft : 0 }
      : undefined
  }, { passive: true })

  function track(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return
    // A click can leave the row before crossing the capture threshold.
    // Ignore later hover movement if release occurred outside the tray.
    if (drag.mouse && event.type === 'pointermove' && !(event.buttons & 1)) {
      tray.classList.remove('dragging')
      drag = undefined
      return
    }
    const dx = Math.abs(event.clientX - drag.x)
    const dy = Math.abs(event.clientY - drag.y)
    // With pan-x, an off-axis swipe may never receive pointercancel.
    // Keep a circular tap tolerance even if the finger returns to the die.
    // Mouse capture still belongs only to horizontal scrolling.
    const dragged = drag.mouse ? dx >= 12 && dx > dy : dx * dx + dy * dy >= 12 * 12
    if (!drag.moved && dragged) {
      drag.moved = true
      // Capture only after committing to a drag. A stationary click still
      // belongs to the original button, even when its art is the target.
      if (drag.mouse && event.type === 'pointermove' && event.buttons === 1) {
        tray.setPointerCapture(event.pointerId)
        tray.classList.add('dragging')
      }
    }
    if (drag.mouse && drag.moved && event.type === 'pointermove')
      tray.scrollLeft = drag.start + drag.x - event.clientX
    if (event.type === 'pointermove') return
    if (drag.moved || event.type === 'pointercancel') suppressUntil = event.timeStamp + 500
    if (drag.mouse) tray.classList.remove('dragging')
    drag = undefined
  }
  tray.addEventListener('pointermove', track, { passive: true })
  tray.addEventListener('pointerup', track, { passive: true })
  tray.addEventListener('pointercancel', track, { passive: true })
  tray.addEventListener('lostpointercapture', event => {
    if (drag?.mouse && event.target === tray) track(event)
  })
  tray.addEventListener('keydown', event => {
    // A held Enter must never spend the die that just received focus.
    if (event.repeat && event.key === 'Enter') event.preventDefault()
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const key = event.key
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
    const dice = [...tray.querySelectorAll<HTMLButtonElement>('button[data-slot]:enabled')]
    const index = dice.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    event.preventDefault()
    const next = key === 'Home' ? 0 : key === 'End' ? dice.length - 1
      : index + (key === 'ArrowLeft' ? -1 : 1)
    dice[next]?.focus()
  })
  tray.addEventListener('click', event => {
    // Keyboard and assistive activation have no click count.
    if (event.detail && event.timeStamp < suppressUntil) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, true)
}

// Keep practice and combat on the same brass position scale.
export function trayTrack(tray: HTMLElement, track: HTMLElement, align?: (fraction: number) => void) {
  const thumb = track.querySelector('i')!
  return () => {
    const { scrollLeft, scrollWidth, clientWidth } = tray
    // Use the same clamped position for the brass thumb and solo saves,
    // including elastic overscroll on iOS.
    const range = scrollWidth - clientWidth
    const position = Math.max(0, Math.min(range, scrollLeft))
    align?.(range > 0 ? position / range : 0)
    track.hidden = scrollWidth <= clientWidth
    if (track.hidden) return
    track.classList.toggle('more-left', scrollLeft > 1)
    track.classList.toggle('more-right', scrollWidth - clientWidth - scrollLeft > 1)
    thumb.style.width = 100 * clientWidth / scrollWidth + '%'
    thumb.style.transform = 'translateX(' + 100 * position / clientWidth + '%)'
  }
}
