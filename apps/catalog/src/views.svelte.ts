/**
 * The catalog's data views (@parasolui/views): the kit's own feature list as a source, and the saved
 * views over it. The views are kept in this browser (localStorage); the data (rows, page bodies and
 * pictures such as page covers) on disk through the dev server, so every browser sees it (kept.ts).
 * Reset the sample data starts it afresh.
 */
import { MemorySource, type MemoryRow, layoutOf, copyAs, newViewName } from '@parasolui/views'
import { groupBy, makeView, newId, setRefResolver, type Field, type Value, type ViewConfig } from '@parasolui/views/core'
import { FIELDS, SAMPLE_PARTS, sampleBodies, sampleRows } from '@parasolui/views/sample'
import { indexById as byId, kindOf } from './catalog-index'
import { keptGet, keptSet } from './kept'
import { toaster } from './toaster'

/** A ref to one of the catalog's own entries (a rule's checks): its name, and opening it. */
const entryRef = (id: string) => {
	const e = byId.get(id)
	return e ? { name: e.name, kind: kindOf(e.kind).one } : null
}
let openEntry: (id: string) => void = () => {}
/** The window says how an entry opens (ui.svelte.ts imports this file, so it can't be imported here). */
export const onOpenEntry = (open: (id: string) => void) => (openEntry = open)

const KEY = 'parasol-catalog:views'
/** The sample data as it was last changed (on disk, kept.ts). */
const DATA = 'views-data'
type KeptData = { fields: Field[]; rows: MemoryRow[]; bodies: Record<string, unknown> }

/**
 * A picture a row's page changes in place: drop, paste or pick one, or Remove it; the
 * MemorySource keeps it (putImage). A column in All features, after Picture; hidden in the other
 * starter views, so their layouts stay as they were.
 */
const SCREENSHOT: Field = { id: 'screenshot', name: 'Screenshot', type: 'image', readOnly: true, note: 'Drop, paste or upload an image on the row’s page' }
/** Each row's own page cover (pageCover): Add cover, Change and Reposition on its page; a column hidden until shown. */
const PAGE_COVER: Field = { id: 'pageCover', name: 'Page cover', type: 'image', readOnly: true, pageCover: true, note: 'The image across the top of the row’s page' }
/**
 * Each row's own page icon (pageIcon): before its title in every layout and over the title on
 * its page; a click on it opens the IconPicker, and the row's page has Add icon. Hidden until shown.
 */
const PAGE_ICON: Field = { id: 'pageIcon', name: 'Icon', type: 'text', pageIcon: true, note: 'The icon before the row’s title and on its page' }
const sampleFields = () => [...structuredClone(FIELDS), { ...SCREENSHOT }, { ...PAGE_COVER }, { ...PAGE_ICON }]
/** A few sample rows start with an icon, so the views show them (the rest get one from their page's Add icon). */
const SAMPLE_ICONS: Value[] = [
	{ type: 'icon', name: 'lucide:table', color: 'blue' },
	{ type: 'emoji', emoji: '🚀', label: 'Rocket' },
	{ type: 'icon', name: 'lucide:layout-grid', color: 'violet' },
	{ type: 'emoji', emoji: '🎨', label: 'Artist palette' },
]
const iconRows = (rows: MemoryRow[]) => rows.map((r, i) => (i < SAMPLE_ICONS.length ? { ...r, values: { ...r.values, [PAGE_ICON.id]: SAMPLE_ICONS[i] } } : r))
const hideScreenshot = (v: ViewConfig) => {
	if (!v.fields.some((p) => p.id === SCREENSHOT.id)) v.fields.push({ id: SCREENSHOT.id, hidden: true })
	return v
}
/** Shows the Screenshot column in All features, after Picture (or last). */
const showScreenshot = (v: ViewConfig) => {
	const list = v.fields.filter((p) => p.id !== SCREENSHOT.id)
	const at = list.findIndex((p) => p.id === 'picture')
	list.splice(at < 0 ? list.length : at + 1, 0, { id: SCREENSHOT.id, hidden: false })
	v.fields = list
	return v
}
/** Set once saved views have had the Screenshot column added to All features. */
const SCREENSHOT_SHOWN = `${KEY}:screenshot-shown`
/** The gallery whose rows open in a modal over it (ViewHost's rowIn="modal"). */
export const QUICK_LOOK = 'Quick look'

/**
 * A row's untyped data, as an app would get it from an API: the Quick look modal lists it under the
 * row's properties, each value drawn as what it is (ViewHost's `rowData`, @parasolui/views details).
 */
const OWNERS = ['data-views', 'ui-kit', 'page-editor', 'tokens', 'catalog']
const STAGES = ['in-review', 'shipped', 'drafted', 'needs-design']
export function quickLookData(id: string): Record<string, unknown> {
	const i = Number(id.replace(/\D/g, '')) || 0
	return {
		id,
		feature: 'shown already as the title, so left out',
		owners: [OWNERS[i % OWNERS.length], OWNERS[(i + 2) % OWNERS.length]],
		stage: STAGES[i % STAGES.length],
		tracker: `https://example.com/tracker/TRK-${100 + i}`,
		storyPoints: (i % 5) + 1,
		blocked: i % 4 === 0,
		summary: 'A longer note from the tracker, the kind of free text an API hands back with a record: it runs past a few lines in the modal’s narrow column, so it starts cut to four lines with Show all under it, and opens in full when that is pressed.',
	}
}

function quickLook(): ViewConfig {
	const v = makeView(FIELDS, { name: QUICK_LOOK, kind: 'gallery' })
	for (const p of v.fields) if (!['feature', 'picture', 'status', 'area'].includes(p.id)) p.hidden = true
	return hideScreenshot(v)
}

/** A calendar of the features by the day they were added (rule 100: named for what it shows, not "Calendar"). */
const BY_DAY = 'By day added'
const BY_DAY_ADDED = 'parasol-catalog-views-calendar-added'
function byDay(): ViewConfig {
	const v = makeView(FIELDS, { name: BY_DAY, kind: 'calendar' })
	v.calendar = { field: 'added' }
	// The properties an event shows under its title (the view's Properties page).
	for (const p of v.fields) if (!['feature', 'added', 'status', 'area'].includes(p.id)) p.hidden = true
	return hideScreenshot(v)
}

function starters(): ViewConfig[] {
	const field = (id: string) => FIELDS.find((f) => f.id === id) ?? null
	const show = (v: ViewConfig, ids: string[]) => {
		for (const p of v.fields) if (!ids.includes(p.id)) p.hidden = true
	}
	// The catalog's own table freezes its title column and shows as a list beside an open side peek, so
	// both settings have a view to try (a new view does neither until asked).
	const all = showScreenshot(makeView(FIELDS, { name: 'All features', frozen: 1, sidePeek: { show: 'list' } }))
	const byArea = makeView(FIELDS, { name: 'By area', sorts: [{ field: 'priority', dir: 'asc' }] })
	groupBy(byArea, field('area'))
	const list = makeView(FIELDS, { name: 'Feature list', kind: 'list' })
	show(list, ['feature', 'picture', 'status', 'area', 'priority', 'lands'])
	const cards = makeView(FIELDS, { name: 'Pictures', kind: 'gallery' })
	show(cards, ['feature', 'picture', 'status', 'priority', 'lands'])
	const board = makeView(FIELDS, { name: 'By status', kind: 'board' })
	groupBy(board, field('status'))
	board.gallery.cover = null
	show(board, ['feature', 'area', 'priority', 'lands'])
	return [all, byArea, list, cards, board, byDay(), quickLook()].map(hideScreenshot)
}

function load(): ViewConfig[] {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
		if (Array.isArray(saved) && saved.length) {
			// Views saved before the Screenshot column was shown get it once in All features.
			if (!localStorage.getItem(SCREENSHOT_SHOWN)) {
				saved.filter((v: ViewConfig) => v.name === 'All features').forEach(showScreenshot)
				localStorage.setItem(SCREENSHOT_SHOWN, '1')
			}
			// Starter views saved under a layout's bare name get their new names (rule 100: a view never reads as a layout).
			const RENAMED: Record<string, [string, string]> = { List: ['list', 'Feature list'], Gallery: ['gallery', 'Pictures'], Board: ['board', 'By status'] }
			for (const v of saved as ViewConfig[]) if (RENAMED[v.name]?.[0] === v.kind) v.name = RENAMED[v.name][1]
			// Views saved before the calendar was added get it once (deleting it later sticks).
			if (!localStorage.getItem(BY_DAY_ADDED)) {
				if (!saved.some((v: ViewConfig) => v.kind === 'calendar')) saved.push(byDay())
				localStorage.setItem(BY_DAY_ADDED, '1')
			}
			// Views saved before the Quick look gallery was added get it once.
			return saved.some((v: ViewConfig) => v.name === QUICK_LOOK) ? saved : [...saved, quickLook()]
		}
	} catch {
		// No saved views (or storage is off): start with the starters.
	}
	try {
		localStorage.setItem(BY_DAY_ADDED, '1')
		localStorage.setItem(SCREENSHOT_SHOWN, '1')
	} catch {
		// Storage is off: nothing to remember.
	}
	return starters()
}

/** The sample rows, with pages for some of them (cards can preview a page). */
function sampleSource() {
	const s = new MemorySource(sampleFields(), iconRows(sampleRows()))
	s.bodies = sampleBodies()
	return s
}

class Views {
	source = $state(sampleSource())
	all = $state(load())
	current = $state('')

	constructor() {
		this.current = this.all[0].id
	}

	get view(): ViewConfig {
		return this.all.find((v) => v.id === this.current) ?? this.all[0]
	}

	add(kind: ViewConfig['kind']) {
		const layout = layoutOf(kind)
		// Called after its layout, "Board" or "Board 2": its name from then on (rule 100).
		const v = makeView(this.source.fields, { name: newViewName(kind, this.all.map((x) => x.name)), kind })
		if (layout.grouped) groupBy(v, this.source.fields.find((f) => f.type === 'choice') ?? null)
		v.id = newId('view')
		this.all.push(v)
		this.current = v.id
		return v
	}
	duplicate(v: ViewConfig) {
		const copy = { ...structuredClone($state.snapshot(v)), id: newId('view'), name: `${v.name} copy` }
		this.all.push(copy)
		this.current = copy.id
	}
	duplicateAs(v: ViewConfig, kind: ViewConfig['kind']) {
		const copy = copyAs($state.snapshot(v) as ViewConfig, kind, this.source.fields, this.all.map((x) => x.name))
		this.all.splice(this.all.findIndex((x) => x.id === v.id) + 1, 0, copy)
		this.current = copy.id
	}
	remove(v: ViewConfig) {
		if (this.all.length < 2) return
		this.all = this.all.filter((x) => x.id !== v.id)
		if (this.current === v.id) this.current = this.all[0].id
	}
	select(id: string) {
		this.current = id
	}
	/** Undo after a delete (SavedViews.restore). */
	restore(v: ViewConfig, at: number) {
		this.all = this.all.toSpliced(at, 0, v)
	}
	resetSample() {
		this.source = sampleSource()
		void keptSet(DATA, null)
	}
	resetViews() {
		this.all = starters()
		this.current = this.all[0].id
	}
	/** Stands in for a CLI writing the file: a row's status changes, and the source loads it. */
	outsideChange() {
		const rows = $state.snapshot(this.source.data)
		const row = rows.find((r) => r.values.status !== 'done')
		if (!row) return
		row.values.status = 'done'
		this.source.load(rows)
		toaster.show({ title: `“${row.values.feature}” was marked done outside the app` })
	}
}

export const views = new Views()

/**
 * The sample data as it was left: loaded once, then saved after each change (a moment later, so a
 * drag or typing saves once). Fields added to the sample since are added to what was kept.
 */
let keptReady = false
void keptGet<KeptData>(DATA).then((kept) => {
	if (kept?.rows?.length && Array.isArray(kept.fields)) {
		const have = new Set(kept.fields.map((f) => f.id))
		// Data kept before the sample had pages gets the sample's pages.
		views.source.bodies = kept.bodies && Object.keys(kept.bodies).length ? kept.bodies : sampleBodies()
		views.source.load(kept.rows, [...kept.fields, ...sampleFields().filter((f) => !have.has(f.id))])
	}
	keptReady = true
})
let saveTimer: ReturnType<typeof setTimeout> | undefined
$effect.root(() => {
	$effect(() => {
		const source = views.source
		const save = () => {
			if (!keptReady || views.source !== source) return
			clearTimeout(saveTimer)
			saveTimer = setTimeout(() => void keptSet(DATA, $state.snapshot({ fields: source.fields, rows: source.data, bodies: source.bodies })), 300)
		}
		return source.subscribe(save)
	})
})

// What the Parts field's refs point at: a stand-in for an app's registry.
setRefResolver({
	resolve: (id) => SAMPLE_PARTS[id] ?? entryRef(id),
	open: (id) => (byId.has(id) ? openEntry(id) : toaster.show({ title: `Would open ${SAMPLE_PARTS[id]?.name ?? id}` })),
	search: (q) =>
		Object.entries(SAMPLE_PARTS)
			.filter(([, p]) => p.name.toLowerCase().includes(q.toLowerCase()))
			.map(([id, p]) => ({ id, ...p })),
	// The add menus offer "Reference to Part".
	linkable: () => ['part'],
	kindInfo: (kind) => (kind === 'part' ? { label: 'Part' } : null),
})

$effect.root(() => {
	$effect(() => {
		const json = JSON.stringify(views.all)
		try {
			localStorage.setItem(KEY, json)
		} catch {
			// Storage off: views last until reload.
		}
	})
})
