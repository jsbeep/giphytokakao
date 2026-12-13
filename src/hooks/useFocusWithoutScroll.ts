import { useRef, type TouchEvent } from 'react'

/** a touch that moved further than this was a drag (e.g. the sheet's header), not a tap on the field */
const TAP_SLOP_PX = 10

/**
 * Tapping a field inside a fixed layer (the sheet, a modal) makes iOS Safari scroll the page to show it above the
 * keyboard, even when it's already in view, dragging the whole screen up. A tap here focuses the field itself
 * with preventScroll instead, so the page never moves. Once the field has focus, taps are left alone (caret moves).
 * Spread the returned handlers onto the <input>.
 */
export const useFocusWithoutScroll = <T extends HTMLInputElement | HTMLTextAreaElement>() => {
  const startRef = useRef<{ x: number; y: number } | null>(null)

  const onTouchStart = (event: TouchEvent<T>) => {
    const touch = event.touches[0]
    startRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  const onTouchEnd = (event: TouchEvent<T>) => {
    const field = event.currentTarget
    const start = startRef.current
    const touch = event.changedTouches[0]
    startRef.current = null
    if (!start || !touch || document.activeElement === field) {
      return
    }
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TAP_SLOP_PX) {
      return
    }
    // stop the browser's own tap-to-focus (and its scroll into view); focusing here is still the user's gesture,
    // so the keyboard comes up
    event.preventDefault()
    field.focus({ preventScroll: true })
  }

  return { onTouchStart, onTouchEnd }
}
