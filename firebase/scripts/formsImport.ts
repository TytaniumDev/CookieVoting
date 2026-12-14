/**
 * Builds a past-year import file (`PastEventImport`) from a Google Form and its responses,
 * for the admin "Import a past year" page (owner, 2026-12-14).
 *
 *   node scripts/formsImport.ts <form id> <responses.csv> <out.json> [--names "A,B,…"]
 *
 * The form's questions and photos come from its public page; the responses come from the
 * CSV its owner downloads (Responses → ⋮ → Download responses). Each multiple-choice
 * question with a photo becomes a category; other questions (free text) are left out.
 * `--names` renames the categories in order, for forms whose questions all share a title.
 * The output holds voters' answers, so keep it out of the repository.
 */
import type { ImportedCategory, PastEventImport } from '@cookie-voting/shared'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

/** One question on the form, in order. */
export interface FormQuestion {
  title: string
  /** Choice labels; empty for a free-text question. */
  options: string[]
}

export interface FormPage {
  title: string
  questions: FormQuestion[]
  /** The photos on the page, in order (Google shows one per photo question). */
  imageUrls: string[]
}

/** Reads the questions and photos out of a form's public `viewform` page. */
export function parseFormPage(html: string): FormPage {
  const data = /FB_PUBLIC_LOAD_DATA_ = (.*?);<\/script>/s.exec(html)?.[1]
  if (!data) throw new Error('No form data on the page: is the form public?')
  const form = JSON.parse(data) as [
    unknown,
    [unknown, unknown[] | null, ...unknown[]],
    unknown,
    string,
  ]
  const items = (form[1][1] ?? []) as [unknown, string, unknown, number, unknown[][] | null][]
  const questions = items
    // Section headers, images and the like have no answer field.
    .filter((item) => Array.isArray(item[4]))
    .map((item) => ({
      title: item[1].trim(),
      options: ((item[4]![0]![1] ?? []) as [string][]).map((option) => option[0]),
    }))
  const imageUrls = [
    ...html.matchAll(/<img[^>]+src="(https:\/\/docs\.google\.com\/forms-images-rt\/[^"]+)"/g),
  ].map((match) => match[1]!.replaceAll('&amp;', '&'))
  return { title: form[3], questions, imageUrls }
}

/** Parses CSV text (RFC 4180: quoted fields may hold commas, quotes and newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field !== '' || row.length > 0) rows.push([...row, field])
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

/**
 * The import file's categories and responses: the photo questions in form order, and each
 * CSV row's answers to them. CSV columns are the Timestamp, then every question in order.
 * Photos are passed in as data URLs, one per photo question.
 */
export function buildImport(
  page: FormPage,
  csv: string[][],
  photos: readonly string[],
  names: readonly string[] = [],
): PastEventImport {
  const photoQuestions = page.questions
    .map((question, column) => ({ question, column: column + 1 }))
    .filter(({ question }) => question.options.length > 0)
  if (photoQuestions.length !== photos.length) {
    throw new Error(`${photoQuestions.length} choice questions but ${photos.length} photos`)
  }
  const categories: ImportedCategory[] = photoQuestions.map(({ question }, index) => ({
    name: names[index]?.trim() || question.title,
    labels: question.options,
    photo: photos[index]!,
  }))
  const [, ...rows] = csv
  const responses = rows.map((row) =>
    photoQuestions.map(({ question, column }) => {
      const answer = row[column]?.trim() ?? ''
      return question.options.includes(answer) ? answer : null
    }),
  )
  const times = rows.map((row) => Date.parse(row[0] ?? '')).filter((t) => !Number.isNaN(t))
  if (times.length === 0) throw new Error('No response has a readable timestamp')
  return {
    version: 1,
    name: page.title.trim(),
    heldAt: new Date(Math.min(...times)).toISOString(),
    categories,
    responses,
  }
}

async function main(args: string[]) {
  const namesAt = args.indexOf('--names')
  const names = namesAt === -1 ? [] : (args.splice(namesAt, 2)[1] ?? '').split(',')
  const [formId, csvPath, outPath] = args
  if (!formId || !csvPath || !outPath) {
    throw new Error(
      'Usage: node scripts/formsImport.ts <form id> <responses.csv> <out.json> [--names "A,B"]',
    )
  }
  const response = await fetch(`https://docs.google.com/forms/d/${formId}/viewform`)
  if (!response.ok) throw new Error(`Couldn't load the form: HTTP ${response.status}`)
  const page = parseFormPage(await response.text())
  const photos = await Promise.all(
    page.imageUrls.map(async (url) => {
      const image = await fetch(url)
      if (!image.ok) throw new Error(`Couldn't load a photo: HTTP ${image.status}`)
      const type = image.headers.get('content-type') ?? 'image/jpeg'
      return `data:${type};base64,${Buffer.from(await image.arrayBuffer()).toString('base64')}`
    }),
  )
  const file = buildImport(page, parseCsv(await readFile(csvPath, 'utf8')), photos, names)
  await writeFile(outPath, JSON.stringify(file))
  console.log(
    `${file.name}: ${file.categories.map((c) => c.name).join(', ')}; ${file.responses.length} responses → ${outPath}`,
  )
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.argv.slice(2))
}
