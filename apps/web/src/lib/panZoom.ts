import { clamp } from '@cookie-voting/shared'

/** A point on a frame, as fractions of its width and height (0 to 1 across it). */
export interface FramePoint {
  x: number
  y: number
}

/**
 * How a picture is zoomed and panned inside its frame: scaled by `scale` from the frame's
 * top-left corner, then shifted by `x` and `y`, as fractions of the frame's width and
 * height. Fractions keep it independent of the frame's size on screen.
 */
export interface ZoomView {
  scale: number
  x: number
  y: number
}

/** The whole picture, fitting the frame. */
export const FIT_VIEW: ZoomView = { scale: 1, x: 0, y: 0 }

/** Below this scale, a finished gesture snaps back to fit. */
const SNAP_TO_FIT = 1.05

/** Keeps the scale between 1 and `maxScale`, and the picture covering the frame. */
export function clampView(view: ZoomView, maxScale: number): ZoomView {
  const scale = clamp(view.scale, 1, maxScale)
  return { scale, x: clamp(view.x, 1 - scale, 0), y: clamp(view.y, 1 - scale, 0) }
}

/** Whether the picture is zoomed in past fit. */
export function isZoomed(view: ZoomView): boolean {
  return view.scale > 1
}

/** Snaps an almost-fitting view back to fit, for when a gesture ends. */
export function settleView(view: ZoomView): ZoomView {
  return view.scale < SNAP_TO_FIT ? FIT_VIEW : view
}

/**
 * A two-finger gesture that started at `start`, with the fingers' midpoint at `from`, and
 * now has them `ratio` times as far apart with their midpoint at `to`. The part of the
 * picture that was under `from` follows the fingers to `to`, so pinching zooms on the
 * spot between them and moving both fingers pans.
 */
export function pinchView(
  start: ZoomView,
  from: FramePoint,
  to: FramePoint,
  ratio: number,
  maxScale: number,
): ZoomView {
  const scale = clamp(start.scale * ratio, 1, maxScale)
  const px = (from.x - start.x) / start.scale
  const py = (from.y - start.y) / start.scale
  return clampView({ scale, x: to.x - px * scale, y: to.y - py * scale }, maxScale)
}

/** Zooms by `factor`, keeping the part of the picture under `at` where it is. */
export function zoomAt(view: ZoomView, factor: number, at: FramePoint, maxScale: number): ZoomView {
  return pinchView(view, at, at, factor, maxScale)
}

/** Drags the picture by `dx` and `dy`, as fractions of the frame. */
export function panView(start: ZoomView, dx: number, dy: number, maxScale: number): ZoomView {
  return clampView({ ...start, x: start.x + dx, y: start.y + dy }, maxScale)
}
