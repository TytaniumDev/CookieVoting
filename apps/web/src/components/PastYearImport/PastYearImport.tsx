import type { PastEventImport } from '@cookie-voting/shared'
import { Alert } from '../Alert/Alert.tsx'
import { Button } from '../Button/Button.tsx'
import { buttonClasses } from '../Button/buttonClasses.ts'
import { Card } from '../Card/Card.tsx'
import { ProgressBar } from '../ProgressBar/ProgressBar.tsx'

export interface PastYearImportProps {
  /** The import file chosen so far, once it has been read and checked. */
  file: PastEventImport | null
  /** Why the chosen file can't be used, or why the import failed. */
  error?: string | null
  /** 0..1 while the photos upload; null when not importing. */
  progress?: number | null
  onChooseFile: (file: File) => void
  onImport: () => void
}

/**
 * Turns a past year's Google Form into an event (owner, 2026-12-14): pick the import file,
 * check what's in it, then import. The admin boxes and tags the cookies afterwards.
 */
export function PastYearImport({
  file,
  error = null,
  progress = null,
  onChooseFile,
  onImport,
}: PastYearImportProps) {
  const importing = progress !== null
  const voteCount = file?.responses.length ?? 0
  return (
    <Card tone="festive" className="mx-auto max-w-md space-y-4">
      <h1 className="text-3xl">Import a past year</h1>
      <p className="text-ink-muted">
        Choose the import file made from an old Google Form. Each question becomes a category with
        its photo, and every response counts as a vote.
      </p>
      {!importing && (
        <label
          className={`cursor-pointer focus-within:outline-2 focus-within:outline-focus ${buttonClasses({ variant: file ? 'outline' : 'primary', fullWidth: true })}`}
        >
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const chosen = e.target.files?.[0]
              e.target.value = ''
              if (chosen) onChooseFile(chosen)
            }}
          />
          {file ? 'Choose another file' : 'Choose import file'}
        </label>
      )}
      {error && (
        <Alert tone="danger" title="Couldn't import">
          {error}
        </Alert>
      )}
      {file && (
        <section aria-label="What will be imported" className="space-y-2">
          <h2 className="text-2xl">{file.name}</h2>
          <p className="text-ink-muted">
            {new Date(file.heldAt).toLocaleDateString(undefined, { dateStyle: 'long' })} ·{' '}
            {voteCount} {voteCount === 1 ? 'vote' : 'votes'}
          </p>
          <ul className="space-y-1">
            {file.categories.map((category, index) => (
              <li key={index} className="flex items-baseline justify-between gap-3">
                <span className="font-bold">{category.name}</span>
                <span className="text-sm text-ink-muted">
                  {category.labels.length} cookies ({category.labels[0]}–{category.labels.at(-1)})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {importing ? (
        <ProgressBar
          label="Uploading photos"
          value={Math.round(progress * 100)}
          max={100}
          valueText={`${Math.round(progress * 100)}%`}
        />
      ) : (
        file && (
          <Button size="lg" fullWidth onClick={onImport}>
            Import {file.name}
          </Button>
        )
      )}
    </Card>
  )
}
