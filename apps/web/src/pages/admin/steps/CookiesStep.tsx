import {
  cookieBakers,
  labelQuestion,
  plateName,
  type Cookie,
  type EventPlate,
} from '@cookie-voting/shared'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert } from '../../../components/Alert/Alert.tsx'
import { Button } from '../../../components/Button/Button.tsx'
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx'
import { CookieMenu, type CookieMenuChoice } from '../../../components/CookieMenu/CookieMenu.tsx'
import { CookiePreviews } from '../../../components/CookiePreviews/CookiePreviews.tsx'
import {
  PlateEditor,
  type CookieTag,
  type TapToSelect,
} from '../../../components/PlateEditor/PlateEditor.tsx'
import {
  PlatePhotoUpload,
  type PlatePhotoUploadProps,
} from '../../../components/PlatePhotoUpload/PlatePhotoUpload.tsx'
import { PlateTabs } from '../../../components/PlateTabs/PlateTabs.tsx'
import { Spinner } from '../../../components/Spinner/Spinner.tsx'
import { TagChips } from '../../../components/TagChips/TagChips.tsx'
import { TaggingProgress } from '../../../components/TaggingProgress/TaggingProgress.tsx'
import { WholePhoto, WholePhotoChip } from '../../../components/WholePhoto/WholePhoto.tsx'
import { useCookieFinder } from '../../../lib/cookieFinder/useCookieFinder.ts'
import { useBakers, type Category, type Setup } from '../../../lib/data.ts'
import { useShowError } from '../../../lib/errors.ts'
import { useMediaQuery, WIDE } from '../../../lib/useMediaQuery.ts'
import {
  addPlate,
  assignBaker,
  assignCategory,
  deletePlate,
  saveCookies,
  setCookieLabel,
  setPlateBaker,
  setPlateCategory,
} from '../../../lib/mutations.ts'
import { storePlatePhoto } from '../../../lib/storage.ts'
import { countTags, cookiesTagged, plateTagging } from './plateTagging.ts'

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/**
 * Upload the plate photos, then box every cookie on each and tag it with its artist and
 * category in one go. A photo can be one category's plate, one artist's plate or mixed
 * (`WholePhoto`, owner decision 2026-12-12): whatever the whole photo is, every cookie
 * gets. On one artist's or one category's plate, a chip row asks for the rest: tapping a
 * cookie boxes it and tags it with the highlighted chip, then the highlight moves on
 * (`plateTagging`). On a mixed photo, tapping a cookie boxes it and opens its menu to
 * pick the baker, then the category (owner decision 2026-12-13). Ticks count the whole
 * event, not just this photo. The photo only changes when the admin says so.
 *
 * Wide screens (owner decision 2026-12-13) put the photos in a column down the left and
 * two centred rows over everything (`TaggingProgress`): every baker with their cookie
 * count, and the categories the selected baker has a cookie in, so a missing cookie
 * shows. What the whole photo is starts each row, and Delete sits on the selected photo.
 */
export function CookiesStep({
  eventId,
  categories,
  plates,
  setup,
}: {
  eventId: string
  categories: readonly Category[]
  plates: readonly EventPlate[]
  setup: Setup | null
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const showError = useShowError()
  const bakers = useBakers()
  const finder = useCookieFinder()
  const wide = useMediaQuery(WIDE)
  const tapToSelect: TapToSelect =
    finder.status === 'ready'
      ? { status: 'ready', find: (photo, point) => finder.finder.find(photo, point) }
      : finder
  // Without ?plate, open the first photo still to do and stay there: boxing its first
  // cookie mustn't send the admin to the next photo.
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  // The chip the admin tapped to go next, on this photo, until they tag a cookie.
  const [picked, setPicked] = useState<{
    plateId: string
    baker: string | null
    category: string | null
  } | null>(null)
  // The baker whose categories the wide-screen rows show on a mixed photo: the last one
  // tapped or tagged, kept from photo to photo.
  const [viewBaker, setViewBaker] = useState<string | null>(null)
  const [upload, setUpload] = useState<PlatePhotoUploadProps['progress']>(null)
  const [deleting, setDeleting] = useState<EventPlate | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  function run(action: () => Promise<unknown>) {
    return action().catch((e: unknown) => showError("That didn't save", e))
  }

  // One at a time, so a phone on slow Wi-Fi finishes each photo before starting the
  // next. A photo is only added once it's stored, so an upload cut short leaves nothing.
  async function uploadPhotos(files: File[]) {
    const first = Math.max(-1, ...plates.map((p) => p.order)) + 1
    for (const [i, file] of files.entries()) {
      setUpload({ current: i + 1, total: files.length, fraction: 0 })
      const photo = await storePlatePhoto(eventId, file, (fraction) =>
        setUpload({ current: i + 1, total: files.length, fraction }),
      )
      const id = await addPlate(eventId, first + i, photo)
      // The first new photo opens, ready to box.
      if (i === 0) goTo(id)
    }
  }
  const onFiles = (files: File[]) =>
    void run(() => uploadPhotos(files)).finally(() => setUpload(null))

  const noCategories =
    categories.length === 0 ? (
      <Alert tone="warning" title="No categories yet">
        <Link to="?step=categories">Add the categories</Link> so each cookie can go in one. You can
        box cookies meanwhile.
      </Alert>
    ) : null

  if (plates.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="sr-only">Cookies</h2>
        <PlatePhotoUpload progress={upload} onFiles={onFiles} />
        {noCategories}
      </div>
    )
  }
  if (bakers.status === 'loading') return <Spinner layout="section" label="Loading artists" />
  if (bakers.status === 'error') {
    return (
      <Alert tone="danger" title="Couldn't load artists">
        {bakers.error.message}
      </Alert>
    )
  }

  const rosterIds = new Set(setup?.bakerIds ?? [])
  const roster = bakers.data
    .filter((b) => rosterIds.has(b.id))
    .map((b) => ({ id: b.id, name: b.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const bakerName = new Map(roster.map((b) => [b.id, b.name]))
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const allBakers = cookieBakers(setup)
  const photoBakerOf = (plate: EventPlate) => {
    const id = setup?.plateBakers?.[plate.id]
    return id !== undefined && bakerName.has(id) ? id : null
  }
  const photoCategoryOf = (plate: EventPlate) =>
    plate.categoryId && categoryName.has(plate.categoryId) ? plate.categoryId : null
  const hasBaker = (cookie: Cookie) => bakerName.has(allBakers[cookie.id] ?? '')
  const hasCategory = (plate: EventPlate, cookie: Cookie) =>
    categoryName.has(plate.cookieCategories[cookie.id] ?? '')
  // Tags across the whole event, so ticks show what a baker or category already has.
  const eventCookieIds = plates.flatMap((p) => p.cookies.map((c) => c.id))
  const eventCategories: Record<string, string> = Object.assign(
    {},
    ...plates.map((p) => p.cookieCategories),
  )
  const plateDone = (p: EventPlate) =>
    p.cookies.length > 0 && p.cookies.every((c) => hasBaker(c) && hasCategory(p, c))

  const opening =
    plates.find((p) => p.id === pinnedId) ?? plates.find((p) => !plateDone(p)) ?? plates[0]!
  if (pinnedId === null) setPinnedId(opening.id)
  const plate = plates.find((p) => p.id === searchParams.get('plate')) ?? opening
  const index = plates.indexOf(plate)
  const nextPlate = plates[index + 1]
  const name = plateName(index)

  const photoBaker = photoBakerOf(plate)
  const photoCategory = photoCategoryOf(plate)
  const pickedHere = picked?.plateId === plate.id ? picked : null
  const tagging = plateTagging({
    rosterIds: roster.map((b) => b.id),
    categoryIds: categories.map((c) => c.id),
    cookieIds: eventCookieIds,
    bakers: allBakers,
    categories: eventCategories,
    photoBaker,
    photoCategory,
    pickedBaker: pickedHere?.baker ?? null,
    pickedCategory: pickedHere?.category ?? null,
  })
  const askBaker = tagging.asksBaker && roster.length > 0
  const askCategory = tagging.asksCategory && categories.length > 0

  // The chips tick what's already tagged anywhere in the event: on one category's plate,
  // who has a cookie in it; on one artist's plate, which categories they have one in.
  const bakerCounts = countTags(
    cookiesTagged(eventCookieIds, eventCategories, photoCategory),
    allBakers,
  )
  const categoriesOf = (bakerId: string, except?: string) =>
    countTags(
      cookiesTagged(eventCookieIds, allBakers, bakerId).filter((id) => id !== except),
      eventCategories,
    )
  const categoryCounts = photoBaker ? categoriesOf(photoBaker) : new Map<string, number>()

  // The wide-screen rows: the suggested baker on one category's photo, else the one
  // tapped, the whole photo's, or the last one tagged, so the rows always show someone.
  const shownBaker =
    (askBaker && !tagging.picksFromMenu ? tagging.baker : null) ??
    pickedHere?.baker ??
    photoBaker ??
    (bakerName.has(viewBaker ?? '') ? viewBaker : null) ??
    // Nothing to go on yet: whoever baked this photo's first tagged cookie, or the first.
    plate.cookies.map((c) => allBakers[c.id]).find((id) => id && bakerName.has(id)) ??
    roster[0]?.id ??
    null
  const eventBakerCounts = countTags(eventCookieIds, allBakers)
  const shownCategoryCounts = shownBaker ? categoriesOf(shownBaker) : new Map<string, number>()
  // Categories are picked from chips only on one artist's photo, for that baker.
  const picksCategory = askCategory && !tagging.picksFromMenu && shownBaker === photoBaker

  const tags: Record<string, CookieTag> = Object.fromEntries(
    plate.cookies.map((cookie) => {
      const baker = bakerName.get(allBakers[cookie.id] ?? '')
      const category = categoryName.get(plate.cookieCategories[cookie.id] ?? '')
      // Only what varies on this photo; what the whole photo is goes without saying. A photo
      // imported from a Google Form shows each cookie's label, to check against the photo.
      const shown = [
        plate.cookieLabels?.[cookie.id],
        tagging.asksBaker && baker,
        tagging.asksCategory && category,
      ].filter((part): part is string => !!part)
      const needsLabel = plate.formLabels !== undefined && !plate.cookieLabels?.[cookie.id]
      const needs = [
        needsLabel &&
          (labelQuestion(plate.formLabels!) === 'Which number?' ? 'a number' : 'a letter'),
        askBaker && !baker && 'an artist',
        askCategory && !category && 'a category',
      ].filter((part): part is string => !!part)
      const tag: CookieTag = {
        name: shown.join(' · '),
        ...(needs.length > 0 && {
          needs: `needs ${needs.join(' and ')}`,
          prompt:
            needs.length > 1
              ? 'Tap to tag'
              : needsLabel
                ? labelQuestion(plate.formLabels!)
                : !baker
                  ? 'Who made this?'
                  : 'Which category?',
        }),
      }
      return [cookie.id, tag]
    }),
  )
  const untagged = (has: (c: Cookie) => boolean) => plate.cookies.filter((c) => !has(c)).length
  const noBaker = askBaker ? untagged(hasBaker) : 0
  const noCategory = askCategory ? untagged((c) => hasCategory(plate, c)) : 0

  function save(next: Cookie[], base: readonly Cookie[]) {
    void run(() => saveCookies(eventId, plate.id, base, next))
  }
  function tagBaker(cookieId: string, bakerId: string) {
    // The rows follow the baker just tagged.
    setViewBaker(bakerId)
    setPicked((p) => (p ? { ...p, baker: null } : p))
    void run(() => assignBaker(eventId, cookieId, bakerId))
  }
  function pickBaker(baker: string) {
    setViewBaker(baker)
    setPicked({ plateId: plate.id, baker, category: pickedHere?.category ?? null })
  }
  const pickCategory = (category: string) =>
    setPicked({ plateId: plate.id, baker: pickedHere?.baker ?? null, category })
  const tagCategory = (cookieId: string, categoryId: string) =>
    void run(() => assignCategory(eventId, plate.id, cookieId, categoryId))

  function goTo(plateId: string) {
    setPicked(null)
    // A history entry, so Back returns to the photo before (like the steps).
    setSearchParams((params) => {
      params.set('plate', plateId)
      return params
    })
  }

  // Warnings need reading, so they get a row; the usual prompt floats on the photo.
  const warnings = [
    !tagging.picksFromMenu && askBaker && tagging.baker === null && noBaker > 0 && (
      <Alert
        key="baker"
        tone="warning"
        title={`${noBaker} ${plural(noBaker, 'cookie needs', 'cookies need')} a baker`}
      >
        Tap {plural(noBaker, 'it', 'each one')} to choose who made it.
      </Alert>
    ),
    !tagging.picksFromMenu && askCategory && tagging.category === null && noCategory > 0 && (
      <Alert
        key="category"
        tone="warning"
        title={`${noCategory} ${plural(noCategory, 'cookie needs', 'cookies need')} a category`}
      >
        Tap {plural(noCategory, 'it', 'each one')} to choose its category.
      </Alert>
    ),
  ].filter(Boolean)
  const whose = tagging.baker ? `${bakerName.get(tagging.baker)}’s ` : ''
  const which = askCategory && tagging.category ? `${categoryName.get(tagging.category)} ` : ''
  const nextUp = (askBaker && tagging.baker) || (askCategory && tagging.category)
  const allTagged = plate.cookies.length > 0 && noBaker === 0 && noCategory === 0
  const banner =
    roster.length === 0 ||
    categories.length === 0 ||
    warnings.length > 0 ? null : tagging.picksFromMenu ? (
      allTagged ? (
        <p className="rounded-full bg-success px-4 py-1.5 font-bold text-on-success shadow-raised">
          <span aria-hidden="true">✓ </span>Every cookie is tagged
        </p>
      ) : (
        <p className="rounded-full bg-primary px-4 py-1.5 font-bold text-on-primary shadow-raised">
          <span aria-hidden="true">👆 </span>Tap a cookie to tag it
        </p>
      )
    ) : nextUp ? (
      <p
        className={`rounded-full px-4 py-1.5 font-bold shadow-raised ${
          askBaker ? 'bg-primary text-on-primary' : 'bg-secondary text-on-secondary'
        }`}
      >
        <span aria-hidden="true">👆 </span>Tap {whose}
        {which}cookie
      </p>
    ) : (askBaker || askCategory) && plate.cookies.length > 0 ? (
      <p className="rounded-full bg-success px-4 py-1.5 font-bold text-on-success shadow-raised">
        <span aria-hidden="true">✓ </span>
        {askBaker
          ? `Everyone has a ${categoryName.get(photoCategory ?? '')} cookie`
          : `${bakerName.get(photoBaker ?? '')} has a cookie in every category`}
      </p>
    ) : null

  function menuFor(cookie: Cookie, close: () => void, remove: () => void) {
    const bakerOf = allBakers[cookie.id]
    const categoryOf = plate.cookieCategories[cookie.id]
    const choices: CookieMenuChoice[] = []
    // With several things to pick, the menu stays open until the cookie has them all.
    const closeIfDone = (answered: CookieMenuChoice) =>
      choices.every((c) => c === answered || c.value !== null) && close()
    if (plate.formLabels) {
      // An imported photo: the label written by this cookie ties it to its old votes.
      const labels = plate.cookieLabels ?? {}
      const choice: CookieMenuChoice = {
        question: labelQuestion(plate.formLabels),
        options: plate.formLabels.map((label) => ({
          id: label,
          name: label,
          count: Object.entries(labels).some(([id, l]) => id !== cookie.id && l === label)
            ? 1
            : undefined,
        })),
        caption: '✓ On another cookie: they swap',
        value: labels[cookie.id] ?? null,
        onChange: (label) => {
          void run(() => setCookieLabel(eventId, plate.id, cookie.id, label))
          closeIfDone(choice)
        },
        empty: '',
        tone: 'label',
      }
      choices.push(choice)
    }
    if (tagging.asksBaker) {
      const choice: CookieMenuChoice = {
        question: 'Who made it?',
        options: roster,
        value: bakerName.has(bakerOf ?? '') ? bakerOf! : null,
        onChange: (id) => {
          tagBaker(cookie.id, id)
          closeIfDone(choice)
        },
        empty: 'Add artists to the event first.',
        tone: 'baker',
      }
      choices.push(choice)
    }
    if (tagging.asksCategory) {
      // Ticks show the categories this cookie's baker already has a cookie in, anywhere.
      const bakerId = photoBaker ?? (bakerName.has(bakerOf ?? '') ? bakerOf! : null)
      const theirs = bakerId ? categoriesOf(bakerId, cookie.id) : new Map<string, number>()
      const choice: CookieMenuChoice = {
        question: 'Which category?',
        options: categories.map((c) => ({ id: c.id, name: c.name, count: theirs.get(c.id) })),
        caption: bakerId ? `✓ ${bakerName.get(bakerId)} has one already` : undefined,
        value: categoryName.has(categoryOf ?? '') ? categoryOf! : null,
        onChange: (id) => {
          tagCategory(cookie.id, id)
          closeIfDone(choice)
        },
        empty: 'Add categories first.',
        tone: 'category',
      }
      choices.push(choice)
    }
    // Boxes show no numbers, so the menu speaks of "this cookie".
    const title = 'This cookie'
    const heading =
      choices.length !== 1
        ? title
        : plate.formLabels
          ? labelQuestion(plate.formLabels)
          : tagging.asksBaker
            ? 'Who made this cookie?'
            : 'Which category is this cookie?'
    return (
      <CookieMenu
        title={title}
        heading={heading}
        choices={choices}
        onDelete={remove}
        onClose={close}
      />
    )
  }

  const setCategory = (id: string | null) => {
    setPicked(null)
    void run(() => setPlateCategory(eventId, plate, id))
  }
  const setBaker = (id: string | null) => {
    setPicked(null)
    void run(() => setPlateBaker(eventId, plate, id))
  }
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }))
  const showChips = !wide && !tagging.picksFromMenu

  return (
    // Wide screens: the rows over everything, then the photo column beside the photo.
    <div className="max-lg:space-y-3 lg:grid lg:grid-cols-[7rem_minmax(0,1fr)] lg:gap-x-4 lg:gap-y-2">
      <h2 className="sr-only">Cookies</h2>
      {wide && (
        <TaggingProgress
          className="lg:col-span-2"
          bakers={roster.map((b) => ({ ...b, count: eventBakerCounts.get(b.id) ?? 0 }))}
          categories={categories.map((c) => ({
            id: c.id,
            name: c.name,
            count: shownCategoryCounts.get(c.id) ?? 0,
          }))}
          baker={shownBaker}
          onSelectBaker={pickBaker}
          nextCategory={picksCategory ? tagging.category : null}
          onSelectCategory={picksCategory ? pickCategory : undefined}
          bakerLead={
            <WholePhotoChip kind="baker" options={roster} value={photoBaker} onChange={setBaker} />
          }
          categoryLead={
            <WholePhotoChip
              kind="category"
              options={categoryOptions}
              value={photoCategory}
              onChange={setCategory}
            />
          }
        />
      )}
      <div className="relative">
        <PlateTabs
          rail
          plates={plates.map((p, i) => ({
            id: p.id,
            name: plateName(i),
            photo: p.photo,
            done: plateDone(p),
          }))}
          selected={plate.id}
          onSelect={goTo}
          onDelete={wide ? () => setDeleting(plate) : undefined}
          trailing={<PlatePhotoUpload variant="tab" progress={upload} onFiles={onFiles} />}
        />
      </div>
      <div className="space-y-3">
        {!wide && (
          <WholePhoto
            categories={categoryOptions}
            bakers={roster}
            category={photoCategory}
            baker={photoBaker}
            onCategoryChange={setCategory}
            onBakerChange={setBaker}
            onDelete={() => setDeleting(plate)}
          />
        )}
        <div aria-live="polite" className="space-y-2 empty:hidden">
          {noCategories}
          {roster.length === 0 && (
            <Alert tone="warning" title="No artists yet">
              <Link to="?step=bakers">Add the event's artists</Link> to tag each cookie. You can box
              cookies meanwhile.
            </Alert>
          )}
          {warnings}
        </div>
        {showChips && askCategory && (
          <TagChips
            label="Categories"
            tone="category"
            chips={categories.map((c) => ({
              id: c.id,
              name: c.name,
              count: categoryCounts.get(c.id) ?? 0,
            }))}
            active={tagging.category}
            onSelect={pickCategory}
          />
        )}
        {showChips && askBaker && (
          <TagChips
            label="Artists"
            tone="baker"
            chips={roster.map((b) => ({ ...b, count: bakerCounts.get(b.id) ?? 0 }))}
            active={tagging.baker}
            onSelect={pickBaker}
          />
        )}
        {/* Beside the photo on wide screens, so a box that cuts a cookie off shows. The
            previews are as wide as the photo column, so the photo sits in the middle. */}
        <div className="lg:flex lg:gap-4">
          <PlateEditor
            key={plate.id}
            photo={plate.photo}
            cookies={plate.cookies}
            onChange={save}
            tapToSelect={tapToSelect}
            label={`${name} plate`}
            // Leaves room for the Next button under the photo.
            spaceBelow={84}
            banner={<div aria-live="polite">{banner}</div>}
            tags={askBaker || askCategory || plate.formLabels ? tags : undefined}
            onCreate={(cookie) => {
              const category = askCategory ? tagging.category : photoCategory
              const baker = askBaker ? tagging.baker : photoBaker
              if (category !== null) tagCategory(cookie.id, category)
              if (baker !== null) tagBaker(cookie.id, baker)
              // A tapped chip is used up.
              setPicked(null)
              // A mixed photo, nothing left to suggest, or an imported photo (which label is
              // written by it): open its menu so the admin picks.
              return (
                plate.formLabels !== undefined ||
                (askBaker && baker === null) ||
                (askCategory && category === null)
              )
            }}
            renderMenu={(cookie, { close, remove }) => menuFor(cookie, close, remove)}
            className="lg:min-w-0 lg:flex-1"
          />
          <CookiePreviews
            photo={plate.photo}
            cookies={plate.cookies}
            captions={Object.fromEntries(Object.entries(tags).map(([id, tag]) => [id, tag.name]))}
            className="mt-3 lg:mt-0 lg:w-28 lg:shrink-0"
          />
        </div>
        <div className="flex justify-end">
          {nextPlate ? (
            <Button
              variant={plateDone(plate) ? 'primary' : 'secondary'}
              onClick={() => goTo(nextPlate.id)}
            >
              Next photo →
            </Button>
          ) : (
            <Button
              variant={plateDone(plate) ? 'primary' : 'secondary'}
              onClick={() => setSearchParams({ step: 'bonus' })}
            >
              Next: Bonus →
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting ? plateName(plates.indexOf(deleting)) : 'photo'}?`}
        confirmLabel="Delete"
        tone="danger"
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          setDeleteBusy(true)
          void run(() => deletePlate(eventId, deleting)).finally(() => {
            setDeleteBusy(false)
            setDeleting(null)
            setPinnedId(null)
          })
        }}
      >
        Its cookies are deleted too, with their artists and categories.
      </ConfirmDialog>
    </div>
  )
}
