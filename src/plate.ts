// Both galleries have one portrait source and a landscape img. Rotation can
// invalidate an in-flight decode, even when both files are already cached.
export async function decodePlate(image: HTMLImageElement) {
  const source = image.closest('picture')?.querySelector('source')
  if (!source) return image.decode()
  const portrait = matchMedia(source.media)
  const expected = () => portrait.matches ? new URL(source.srcset, document.baseURI).href : image.src

  for (let attempt = 0; attempt < 3; attempt++) {
    const target = expected()
    try {
      await image.decode()
      if (target === expected() && image.currentSrc === target) return
    } catch (error) {
      // A failure of the intended print belongs to the caller. Keep the
      // current theme visible and allow an explicit retry.
      if (target === expected() && image.currentSrc === target) throw error
    }
    if (!image.isConnected) break
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  }
  throw new DOMException('Cover changed during decode', 'EncodingError')
}
