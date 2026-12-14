import { buttonClasses } from '../Button/buttonClasses.ts'
import { Card } from '../Card/Card.tsx'
import { ProgressBar } from '../ProgressBar/ProgressBar.tsx'

export interface PlatePhotoUploadProps {
  /** While photos upload: which one (from 1), how many, and how far through it (0..1). */
  progress?: { current: number; total: number; fraction: number } | null
  onFiles: (files: File[]) => void
  /**
   * `card` (the default) for an event with no photos yet; `tab` to sit at the end of the
   * photo tabs as "+ Add photos".
   */
  variant?: 'card' | 'tab'
}

function FileInput({ label, onFiles }: { label: string } & Pick<PlatePhotoUploadProps, 'onFiles'>) {
  return (
    <input
      type="file"
      aria-label={label}
      accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
      multiple
      className="sr-only"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])]
        e.target.value = ''
        if (files.length > 0) onFiles(files)
      }}
    />
  )
}

/**
 * Uploads plate photos, several at once, e.g. straight from the phone that took them.
 * A photo can be one category's plate, one artist's plate or a mix; each cookie on it is
 * tagged next.
 */
export function PlatePhotoUpload({
  progress = null,
  onFiles,
  variant = 'card',
}: PlatePhotoUploadProps) {
  const percent = progress
    ? Math.round(((progress.current - 1 + progress.fraction) / progress.total) * 100)
    : 0
  const label = progress && `Uploading photo ${progress.current} of ${progress.total}`

  if (variant === 'tab') {
    return progress ? (
      <p
        role="status"
        className="flex h-13 items-center rounded-control border-2 border-border px-3 font-bold whitespace-nowrap text-ink-muted"
      >
        {label}… {percent}%
      </p>
    ) : (
      <label className="flex h-13 cursor-pointer items-center rounded-control border-2 border-dashed border-border-strong px-3 font-bold whitespace-nowrap text-ink focus-within:outline-2 focus-within:outline-focus hover:bg-surface-muted">
        <FileInput label="Add photos" onFiles={onFiles} />
        <span aria-hidden="true">+&nbsp;Add photos</span>
      </label>
    )
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-2xl">Plate photos</h2>
      <p className="text-ink-muted">
        Photograph each plate, then upload them all at once. A photo can be one category’s plate,
        one artist’s plate or a mix: you tag each cookie next.
      </p>
      {progress ? (
        <ProgressBar label={label!} value={percent} max={100} valueText={`${percent}%`} />
      ) : (
        <label
          className={`${buttonClasses({ variant: 'primary' })} cursor-pointer focus-within:outline-2 focus-within:outline-focus`}
        >
          <FileInput label="Upload plate photos" onFiles={onFiles} />
          <span aria-hidden="true">Upload plate photos</span>
        </label>
      )}
    </Card>
  )
}
