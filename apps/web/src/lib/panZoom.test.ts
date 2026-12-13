import { describe, expect, it } from 'vitest'
import {
  clampView,
  FIT_VIEW,
  isZoomed,
  panView,
  pinchView,
  settleView,
  zoomAt,
  type FramePoint,
  type ZoomView,
} from './panZoom.ts'

const MAX = 8

/** Where a point of the picture is on the frame. */
function onFrame(view: ZoomView, picture: FramePoint): FramePoint {
  return { x: view.x + picture.x * view.scale, y: view.y + picture.y * view.scale }
}

describe('clampView', () => {
  it('keeps the scale between fit and the maximum', () => {
    expect(clampView({ scale: 0.5, x: 0, y: 0 }, MAX).scale).toBe(1)
    expect(clampView({ scale: 20, x: 0, y: 0 }, MAX).scale).toBe(MAX)
  })

  it('keeps the zoomed picture covering the frame', () => {
    expect(clampView({ scale: 2, x: 0.3, y: -5 }, MAX)).toEqual({ scale: 2, x: 0, y: -1 })
    expect(clampView({ scale: 1, x: -0.2, y: 0.2 }, MAX)).toEqual(FIT_VIEW)
  })
})

describe('pinchView', () => {
  it('zooms on the spot between the fingers', () => {
    const from = { x: 0.25, y: 0.75 }
    const view = pinchView(FIT_VIEW, from, from, 2, MAX)
    expect(view.scale).toBe(2)
    // The part of the map that was under the fingers is still under them.
    expect(onFrame(view, from)).toEqual(from)
  })

  it('pans with the fingers as they move', () => {
    const start = { scale: 2, x: -0.5, y: -0.5 }
    const view = pinchView(start, { x: 0.5, y: 0.5 }, { x: 0.6, y: 0.4 }, 1, MAX)
    expect(view.scale).toBe(2)
    expect(view.x).toBeCloseTo(-0.4)
    expect(view.y).toBeCloseTo(-0.6)
  })

  it('stops at fit and at the maximum', () => {
    const at = { x: 0.5, y: 0.5 }
    expect(pinchView(FIT_VIEW, at, at, 0.2, MAX)).toEqual(FIT_VIEW)
    expect(pinchView(FIT_VIEW, at, at, 100, MAX).scale).toBe(MAX)
  })
})

describe('zoomAt', () => {
  it('zooms in and back out about the same point', () => {
    const at = { x: 0.8, y: 0.1 }
    const zoomed = zoomAt(FIT_VIEW, 3, at, MAX)
    expect(onFrame(zoomed, at).x).toBeCloseTo(at.x)
    expect(onFrame(zoomed, at).y).toBeCloseTo(at.y)
    const back = zoomAt(zoomed, 1 / 3, at, MAX)
    expect(back.scale).toBeCloseTo(1)
    expect(back.x).toBeCloseTo(0)
    expect(back.y).toBeCloseTo(0)
  })
})

describe('panView', () => {
  it('drags a zoomed picture, but not past its edges', () => {
    const start = { scale: 3, x: -1, y: -1 }
    expect(panView(start, 0.25, -0.5, MAX)).toEqual({ scale: 3, x: -0.75, y: -1.5 })
    expect(panView(start, 5, -5, MAX)).toEqual({ scale: 3, x: 0, y: -2 })
  })

  it("doesn't move a picture that fits", () => {
    expect(panView(FIT_VIEW, 0.3, 0.3, MAX)).toEqual(FIT_VIEW)
  })
})

describe('isZoomed and settleView', () => {
  it('snaps an almost-fitting picture back to fit', () => {
    expect(isZoomed(FIT_VIEW)).toBe(false)
    const nearly = { scale: 1.02, x: -0.01, y: 0 }
    expect(isZoomed(nearly)).toBe(true)
    expect(settleView(nearly)).toEqual(FIT_VIEW)
    const zoomed = { scale: 2, x: -0.5, y: 0 }
    expect(settleView(zoomed)).toBe(zoomed)
  })
})
