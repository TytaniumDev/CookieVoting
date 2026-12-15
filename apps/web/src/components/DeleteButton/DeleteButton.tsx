import type { ButtonHTMLAttributes } from 'react'

export interface DeleteButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /** What it deletes, for screen readers, e.g. "Delete Decorating Contest". */
  'aria-label': string
}

/** A 44 px trash-can button that opens a delete confirmation. Sits beside a `RenameButton`. */
export function DeleteButton({ className = '', ...props }: DeleteButtonProps) {
  return (
    <button
      type="button"
      className={`grid size-11 shrink-0 place-items-center rounded-control text-danger transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus ${className}`}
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
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
      </svg>
    </button>
  )
}
