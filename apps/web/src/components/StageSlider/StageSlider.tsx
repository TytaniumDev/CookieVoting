import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface StageSliderStop<Id extends string = string> {
  id: Id
  label: string
  /** False when the slider can't move here from the current stop. */
  allowed?: boolean
}

export interface StageSliderProps<Id extends string = string> {
  /** The stops, left to right. */
  stops: readonly StageSliderStop<Id>[]
  /** The stop the handle rests on. */
  value: Id
  /** Called when the handle is dropped on (or arrowed to) another allowed stop. */
  onChange: (id: Id) => void
  label: string
  disabled?: boolean
  className?: string
}

/** Where stop `index` of `count` sits across the track, 0 to 1: the centre of its column. */
function stopPosition(index: number, count: number): number {
  return (index + 0.5) / count
}

/**
 * A row of stages joined by a track, with a handle that has to be dragged from one to
 * the next (or moved with the arrow keys). Tapping a stage does nothing, so a change is
 * always deliberate; the caller can still ask for confirmation in `onChange`.
 */
export function StageSlider<Id extends string>({
  stops,
  value,
  onChange,
  label,
  disabled = false,
  className = '',
}: StageSliderProps<Id>) {
  const track = useRef<HTMLDivElement>(null)
  /** Where the handle is while being dragged, 0 to 1 across the track; null at rest. */
  const [drag, setDrag] = useState<number | null>(null)
  const count = stops.length
  const index = Math.max(
    0,
    stops.findIndex((stop) => stop.id === value),
  )
  const first = stopPosition(0, count)
  const last = stopPosition(count - 1, count)
  const position = drag ?? stopPosition(index, count)

  function moveTo(target: number) {
    const stop = stops[target]
    if (!stop || target === index || stop.allowed === false) return
    onChange(stop.id)
  }

  function fractionAt(clientX: number): number {
    const rect = track.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return position
    return Math.min(last, Math.max(first, (clientX - rect.left) / rect.width))
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    setDrag(stopPosition(index, count))
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (drag === null) return
    setDrag(fractionAt(e.clientX))
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (drag === null) return
    const nearest = Math.round(fractionAt(e.clientX) * count - 0.5)
    setDrag(null)
    moveTo(nearest)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    const target =
      step !== undefined ? index + step : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : null
    if (target === null) return
    e.preventDefault()
    moveTo(target)
  }

  const current = stops[index]
  return (
    <div className={`select-none ${className}`}>
      <div ref={track} className="relative h-11">
        {/* The track runs between the first and last stops. */}
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-muted"
          style={{ left: `${first * 100}%`, right: `${(1 - last) * 100}%` }}
        />
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary ${drag === null ? 'transition-[width]' : ''}`}
          style={{ left: `${first * 100}%`, width: `${(position - first) * 100}%` }}
        />
        {stops.map((stop, i) => (
          <span
            key={stop.id}
            aria-hidden="true"
            className={`absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 ${
              i <= index ? 'border-primary bg-primary' : 'border-border-strong bg-surface'
            }`}
            style={{ left: `${stopPosition(i, count) * 100}%` }}
          />
        ))}
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={index + 1}
          aria-valuetext={current?.label}
          aria-disabled={disabled || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
          onKeyDown={onKeyDown}
          className={`absolute top-0 grid size-11 -translate-x-1/2 touch-none place-items-center rounded-full border-2 border-on-primary bg-primary text-on-primary shadow-raised ${
            disabled
              ? 'opacity-60'
              : drag === null
                ? 'cursor-grab transition-[left]'
                : 'cursor-grabbing'
          }`}
          style={{ left: `${position * 100}%` }}
        >
          {/* A grip, so it reads as something to drag rather than press. */}
          <span aria-hidden="true" className="flex gap-0.5">
            <span className="h-4 w-0.5 rounded-full bg-current" />
            <span className="h-4 w-0.5 rounded-full bg-current" />
            <span className="h-4 w-0.5 rounded-full bg-current" />
          </span>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-1 grid text-center text-sm leading-tight"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        {stops.map((stop, i) => (
          <span
            key={stop.id}
            className={`px-1 text-balance ${i === index ? 'font-bold text-ink' : 'text-ink-muted'}`}
          >
            {stop.label}
          </span>
        ))}
      </div>
    </div>
  )
}
