/**
 * Usage events for Umami (its script is added to index.html by vite.config.ts when VITE_UMAMI_* are set).
 * Only what happened is sent: search terms, GIF ids and API keys never are.
 */
type AnalyticsEvent =
  /** a search ran; key: whose GIPHY key, cached: answered from this device's cache without a call */
  | 'search'
  /** the page was opened from a shared KakaoTalk link (?send=<id>) */
  | 'share_open'
  /** the KakaoTalk share sheet was opened for a GIF (the visitor may still cancel it there) */
  | 'share_send'
  /** the GIPHY Developers link in Settings' "how to get a key" was clicked */
  | 'key_guide_click'
  /** a personal GIPHY key passed the check and was saved */
  | 'key_saved'

type EventData = Record<string, string | number | boolean>

type Umami = { track: (event: string, data?: EventData) => void }

declare global {
  interface Window {
    umami?: Umami
  }
}

const MAX_PENDING = 20
// events from before the async script has loaded (e.g. a shared link's first render), sent once it has
const pending: [AnalyticsEvent, EventData | undefined][] = []
let isWaiting = false

const flush = () => {
  const umami = window.umami
  if (!umami) {
    return
  }
  for (const [event, data] of pending.splice(0)) {
    umami.track(event, data)
  }
}

export const trackEvent = (event: AnalyticsEvent, data?: EventData) => {
  // analytics must never break the app: blocked scripts and tracker errors are ignored
  try {
    if (window.umami) {
      window.umami.track(event, data)
      return
    }
    const script = document.querySelector<HTMLScriptElement>('script[data-website-id]')
    if (!script) {
      // not configured
      return
    }
    if (pending.length < MAX_PENDING) {
      pending.push([event, data])
    }
    if (!isWaiting) {
      isWaiting = true
      script.addEventListener('load', flush, { once: true })
    }
  } catch {
    // ignore
  }
}
