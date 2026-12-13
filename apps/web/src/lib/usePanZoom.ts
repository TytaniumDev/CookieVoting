import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  FIT_VIEW,
  isZoomed,
  panView,
  pinchView,
  settleView,
  zoomAt,
  type FramePoint,
  type ZoomView,
} from './panZoom.ts'

export interface PanZoom {
  /** How the picture is zoomed and panned; see `ZoomView`. */
  view: ZoomView
  /** Whether it's zoomed in past fit. */
  zoomed: boolean
  /** Back to fit. */
  reset: () => void
}

/** Safari's own pinch events (not in TypeScript's DOM types). */
interface GestureEvent extends UIEvent {
  scale: number
  clientX: number
  clientY: number
}

type Gesture =
  | { kind: 'pinch'; start: ZoomView; from: FramePoint; distance: number }
  | { kind: 'pan'; start: ZoomView; client: { x: number; y: number } }

interface Client {
  clientX: number
  clientY: number
}

/**
 * Pinch-to-zoom and drag-to-pan for an element, such as a map. Two fingers zoom and pan;
 * once zoomed in, one finger or the mouse drags it around. On a laptop a trackpad pinch
 * (or Ctrl + scroll) zooms. While it fits, one finger and the plain scroll wheel still
 * scroll the page, so it never traps someone scrolling past it.
 *
 * Touch is handled with touch events rather than pointer events: the page has to stay
 * scrollable with one finger, and only a non-passive `touchstart` can claim a two-finger
 * pinch from the browser (which would otherwise zoom the whole page) reliably on both
 * Android and iPhone.
 */
export function usePanZoom<T extends Element>(
  ref: RefObject<T | null>,
  { maxScale = 8 }: { maxScale?: number } = {},
): PanZoom {
  const [view, setView] = useState<ZoomView>(FIT_VIEW)
  // The listeners are native (React's touch and wheel listeners are passive, so they can't
  // preventDefault) and set up once, so they read the latest view through a ref.
  const latest = useRef(view)
  const apply = useCallback((next: ZoomView) => {
    latest.current = next
    setView(next)
  }, [])
  const reset = useCallback(() => apply(FIT_VIEW), [apply])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let gesture: Gesture | null = null
    let touching = false

    function toFrame({ clientX, clientY }: Client): FramePoint {
      const rect = el!.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }
      return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height }
    }

    function startPinch(a: Client, b: Client) {
      gesture = {
        kind: 'pinch',
        start: latest.current,
        from: toFrame({
          clientX: (a.clientX + b.clientX) / 2,
          clientY: (a.clientY + b.clientY) / 2,
        }),
        distance: Math.max(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), 1),
      }
    }

    function startPan(c: Client) {
      gesture = { kind: 'pan', start: latest.current, client: { x: c.clientX, y: c.clientY } }
    }

    function pinchTo(a: Client, b: Client) {
      if (gesture?.kind !== 'pinch') return
      const to = toFrame({
        clientX: (a.clientX + b.clientX) / 2,
        clientY: (a.clientY + b.clientY) / 2,
      })
      const ratio = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / gesture.distance
      apply(pinchView(gesture.start, gesture.from, to, ratio, maxScale))
    }

    function panTo(c: Client) {
      if (gesture?.kind !== 'pan') return
      const rect = el!.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      apply(
        panView(
          gesture.start,
          (c.clientX - gesture.client.x) / rect.width,
          (c.clientY - gesture.client.y) / rect.height,
          maxScale,
        ),
      )
    }

    function end() {
      gesture = null
      apply(settleView(latest.current))
    }

    // Starts whatever the fingers now on it should do: pinch with two, pan with one once
    // zoomed in, and otherwise leave it to the browser (one finger scrolls the page).
    function fromTouches(e: TouchEvent) {
      const [a, b] = [e.touches[0], e.touches[1]]
      if (a && b) startPinch(a, b)
      else if (a && isZoomed(latest.current)) startPan(a)
      else gesture = null
    }

    const onTouchStart = (e: TouchEvent) => {
      touching = true
      fromTouches(e)
      if (gesture) e.preventDefault()
    }
    const onTouchMove = (e: TouchEvent) => {
      // Not cancelable once the browser has started scrolling the page: that's its gesture.
      if (!gesture || !e.cancelable) return
      e.preventDefault()
      const [a, b] = [e.touches[0], e.touches[1]]
      if (gesture.kind === 'pinch' && a && b) pinchTo(a, b)
      else if (gesture.kind === 'pan' && a) panTo(a)
    }
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length > 0
      if (!gesture) return
      // A finger lifted: carry on from here with the ones still down, so nothing jumps.
      if (e.touches.length > 0) fromTouches(e)
      if (e.touches.length === 0 || !gesture) end()
    }

    // The mouse (and a pen) drag a zoomed picture.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0 || !isZoomed(latest.current)) return
      e.preventDefault()
      el.setPointerCapture?.(e.pointerId)
      startPan(e)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') panTo(e)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && gesture?.kind === 'pan') end()
    }

    // A trackpad pinch arrives as Ctrl + wheel (Chrome, Firefox, Edge). A plain wheel is
    // left alone so it scrolls the page.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      // Lines and pages (deltaMode 1 and 2) are roughly 16 and 400 pixels.
      const pixels = e.deltaY * ([1, 16, 400][e.deltaMode] ?? 1)
      apply(settleView(zoomAt(latest.current, Math.exp(-pixels / 100), toFrame(e), maxScale)))
    }

    // Safari sends its own pinch events: on an iPhone they'd zoom the whole page (the touch
    // events above do the zooming), and on a Mac trackpad they're the only pinch there is.
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      if (touching) return
      const g = e as GestureEvent
      gesture = { kind: 'pinch', start: latest.current, from: toFrame(g), distance: 1 }
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      if (touching || gesture?.kind !== 'pinch') return
      const g = e as GestureEvent
      apply(pinchView(gesture.start, gesture.from, gesture.from, g.scale, maxScale))
    }
    const onGestureEnd = (e: Event) => {
      e.preventDefault()
      if (!touching && gesture?.kind === 'pinch') end()
    }

    const active = { passive: false }
    const listeners: [string, (e: never) => void, AddEventListenerOptions?][] = [
      ['touchstart', onTouchStart, active],
      ['touchmove', onTouchMove, active],
      ['touchend', onTouchEnd],
      ['touchcancel', onTouchEnd],
      ['pointerdown', onPointerDown],
      ['pointermove', onPointerMove],
      ['pointerup', onPointerUp],
      ['pointercancel', onPointerUp],
      ['wheel', onWheel, active],
      ['gesturestart', onGestureStart, active],
      ['gesturechange', onGestureChange, active],
      ['gestureend', onGestureEnd, active],
    ]
    for (const [type, listener, options] of listeners) {
      el.addEventListener(type, listener as EventListener, options)
    }
    return () => {
      for (const [type, listener] of listeners) {
        el.removeEventListener(type, listener as EventListener)
      }
    }
  }, [ref, maxScale, apply])

  return { view, zoomed: isZoomed(view), reset }
}
