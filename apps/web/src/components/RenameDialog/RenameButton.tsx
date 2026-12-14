import type { ButtonHTMLAttributes } from 'react'

export interface RenameButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /** What it renames, for screen readers, e.g. "Rename Decorating Contest". */
  'aria-label': string
  /** `bar` for the red app bar; `surface` for cards. */
  tone?: 'surface' | 'bar'
}

const toneClasses = {
  surface: 'text-primary hover:bg-surface-muted focus-visible:outline-focus',
  bar: 'text-on-primary hover:bg-on-primary/15 focus-visible:outline-focus-inverse',
}

/** A 44 px pencil button that opens a `RenameDialog`. */
export function RenameButton({ tone = 'surface', className = '', ...props }: RenameButtonProps) {
  return (
    <button
      type="button"
      className={`grid size-11 shrink-0 place-items-center rounded-control transition-colors focus-visible:outline-2 ${toneClasses[tone]} ${className}`}
      {...props}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" />
      </svg>
    </button>
  )
}
