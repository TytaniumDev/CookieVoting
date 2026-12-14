import { parsePastEventImport, type PastEventImport } from '@cookie-voting/shared'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PastYearImport } from '../../components/PastYearImport/PastYearImport.tsx'
import { errorMessage } from '../../lib/errors.ts'
import { importPastEvent } from '../../lib/importPastEvent.ts'
import { reportError } from '../../lib/monitoring.ts'

/** Imports a past year's Google Form as an event, then opens it to add bakers and tag cookies. */
export function ImportPastYearPage() {
  const navigate = useNavigate()
  const [file, setFile] = useState<PastEventImport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)

  async function choose(chosen: File) {
    setError(null)
    try {
      setFile(parsePastEventImport(JSON.parse(await chosen.text())))
    } catch (err) {
      setFile(null)
      setError(
        err instanceof SyntaxError ? "This file isn't a past-year import file." : errorMessage(err),
      )
    }
  }

  async function runImport() {
    if (!file) return
    setError(null)
    setProgress(0)
    try {
      const eventId = await importPastEvent(file, setProgress)
      // In place of this page, so Back goes to the events.
      void navigate(`/admin/events/${eventId}`, { replace: true })
    } catch (err) {
      reportError(err, 'import-past-year')
      setError(errorMessage(err))
      setProgress(null)
    }
  }

  return (
    <PastYearImport
      file={file}
      error={error}
      progress={progress}
      onChooseFile={(chosen) => void choose(chosen)}
      onImport={() => void runImport()}
    />
  )
}
