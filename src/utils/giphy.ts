import type { GifItem } from '../types/types'

export const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

/** resolves once the image is in the browser cache (or failed), so a card can open with it already drawn */
export const preloadImage = (src: string) =>
  new Promise<void>((resolve) => {
    const img = new Image()
    img.onload = () => resolve()
    img.onerror = () => resolve()
    img.src = src
  })

/** width / height of the GIF, or square when GIPHY left the size out */
export const gifAspectRatio = (gif: Pick<GifItem, 'originalWidth' | 'originalHeight'>) =>
  gif.originalWidth > 0 && gif.originalHeight > 0 ? gif.originalWidth / gif.originalHeight : 1

/** natural size of an image once it has loaded (it's then in the browser cache), or null if it couldn't */
const loadImageSize = (src: string) =>
  new Promise<{ width: number; height: number } | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve(null)
    img.src = src
  })

/** GIPHY ids are letters and digits; anything else in a shared link is broken or made up */
const GIF_ID_PATTERN = /^[A-Za-z0-9]+$/

const cdnUrl = (id: string, file: string) => `https://media.giphy.com/media/${id}/${file}`

/**
 * A shared link's GIF straight from GIPHY's CDN, for when looking it up through the API failed (quota, key,
 * GIPHY down): the id alone gives its media URLs, and the image its size. 'GIF_NOT_FOUND' when the CDN has
 * no such GIF: it answers 404 with a placeholder image an <img> would happily show, so the status is checked
 * first. null when the CDN can't be reached either. Without the API there's no title and no rating check.
 */
export const gifFromCdn = async (id: string): Promise<GifItem | 'GIF_NOT_FOUND' | null> => {
  if (!GIF_ID_PATTERN.test(id)) {
    return 'GIF_NOT_FOUND'
  }
  const previewUrl = cdnUrl(id, '200w.gif')
  try {
    const head = await fetch(previewUrl, { method: 'HEAD' })
    if (head.status === 404) {
      return 'GIF_NOT_FOUND'
    }
    if (!head.ok) {
      return null
    }
  } catch {
    return null
  }
  const size = await loadImageSize(previewUrl)
  if (!size) {
    return null
  }
  return {
    id,
    title: '공유받은 GIF',
    previewUrl,
    originalUrl: cdnUrl(id, 'giphy.gif'),
    originalWidth: size.width,
    originalHeight: size.height,
  }
}

/**
 * Searches ask GIPHY for G-rated GIFs only, but a lookup by id takes no rating, so a link made by hand
 * could point at anything. 'y' is stricter than 'g'; a GIF with no rating at all is let through.
 */
export const isAllowedRating = (rating: unknown) => !rating || rating === 'g' || rating === 'y'

const normalizeTitle = (title: string) => {
  const cleaned = title.replace(/ GIF$/i, '').trim()
  return cleaned.length > 0 ? cleaned : 'Untitled'
}

export const mapGifs = (items: any[], highQualityPreview = false): GifItem[] =>
  items
    .map((item) => ({
      id: item.id,
      title: normalizeTitle(item.title || 'Untitled'),
      previewUrl: highQualityPreview
        ? item.images?.fixed_width?.url || item.images?.fixed_width_downsampled?.url
        : item.images?.fixed_width_downsampled?.url || item.images?.fixed_width?.url,
      originalUrl: item.images?.original?.url,
      originalWidth: Number(item.images?.original?.width) || 0,
      originalHeight: Number(item.images?.original?.height) || 0,
    }))
    .filter((item) => item.previewUrl && item.originalUrl)
