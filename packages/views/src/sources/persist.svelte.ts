/**
 * Keeps a MemorySource's edits across visits, in localStorage (or any storage like it).
 *
 *   const { source } = persistSource(new MemorySource(FIELDS, seedRows), { key: 'pokedex:journal', version: 1 })
 *
 * The seed comes from code: the source is made with it, then what was saved under `key` replaces
 * it. Every change after that saves (fields, rows and row pages). `only: ['favorite']` saves just
 * those fields' values and lays them over the seed's rows by id, for data the app builds itself
 * (fetched rows with one field the person sets): new seed rows and fields then show as they come.
 * Rows fetched after this call can start empty and arrive with `source.load(rows)`: the saved
 * values are laid over them as they load, and kept for rows that haven't arrived yet.
 *
 *   const { source } = persistSource(new MemorySource(FIELDS, []), { key: 'artworks', only: ['favorite'] })
 *   source.load(await fetchArtworks())   // each row's saved `favorite` is back
 *
 * `only: 'settings'` saves just the properties' settings (a page cover's height, options' order and
 * colors, number and date formats, names), for an app whose rows are in its own database. Only what
 * differs from the fields the source was made with is saved, setting by setting, so the app's next
 * version still changes the rest. Settings of a property the app no longer has are kept in the store,
 * unused, and come back with it. Properties added or deleted aren't saved: their values are in the app's
 * rows, so they're the app's to keep. Wait for `ready` before drawing, so the first paint has them.
 *
 *   const { source, ready } = persistSource(new MemorySource(FIELDS, rows), { key: 'notes', only: 'settings', store })
 *   await ready
 *
 * `version` is the shape of what's saved. Data of an older version goes to `migrate(saved, from)`,
 * which returns it in this version's shape, or null to drop it and start from the seed. Data saved before
 * there was a version (or by other code) comes as `from` 0.
 *
 * Saved data that can't be used is never written over: it isn't JSON, a newer version of the app saved
 * it, `migrate` threw or there is none. `unreadable` and `error` say so, nothing is saved, and closing the
 * tab asks once something changed. Show that instead of the seed, which looks like an empty app (SaveNotice
 * does): the person can reload, or `startAgain()`, which keeps the old data as a copy.
 *
 * Two tabs (or two visits) can have it open: a save puts this tab's changes into what's saved by then, cell by
 * cell and page by page, and each takes in what the other saved. Where both changed the same cell, the last one stays;
 * the same block of a page, this tab's stays and the other page is in `copies`.
 *
 * Storage that's full or blocked never breaks the source: it keeps working in memory, `error` and `onError` say
 * why, the save is tried again, and closing the tab asks first.
 *
 * `store` keeps it somewhere else instead: a file or a database through your app's own code (an
 * Electron app's main process over IPC, a server). It answers later, so the source shows the seed
 * until `ready`; edits made before then are laid over what the store had. Saves wait for a quiet
 * moment (`saveAfter`, 1.5 s at most), go one at a time, and are tried again until they're through. With nothing saved yet, `load`
 * answers null: one that throws or rejects means the data couldn't be read (`unreadable` is `'store'`).
 *
 *   const { source, ready } = persistSource(new MemorySource(FIELDS, []), {
 *   	key: 'tasks',
 *   	store: { load: (key) => window.api.load(key), save: (key, saved) => window.api.save(key, saved) },
 *   })
 *
 * `save` gets the whole source, so before each one `load` is asked again and what others saved is merged in. Tabs
 * of one browser take turns. Two devices can't: one that saves between the other's `load` and `save` is written over. A store
 * that can check and write in one step gets `version` and `saveOver`: then nothing is loaded before a save, and nobody writes over
 * anyone. Where people (or devices) share a source, or it's large, give the store `saveChanges`, which gets only what
 * changed (`rowStore`, `@parasolui/views/row-store`, is one that's ready made), or use `QuerySource`.
 *
 * A tab closed before the store confirmed loses nothing: as the page leaves, the
 * changes it hasn't confirmed also go to localStorage (`@parasolui/ui/unsaved`), and the next
 * visit lays them over what the store has. Only what changed
 * is kept there (the rows and pages touched), never the whole source. What can't go in (its row was deleted
 * since, or its page was changed later) is kept in `copies`.
 *
 * Every page has to be in the source (`bodies`), since one that isn't there counts as deleted. A source
 * that reads its pages when they open (it has `loadBody` or `bodyLoaded`) throws here; `only: 'settings'`
 * keeps no pages, so it takes one. For pages read as they're opened, give the store `loadBody`, or use `QuerySource`.
 *
 * Before the page goes away on purpose (a reload into a new version), `await flush()`: it sends what
 * is still waiting for that quiet moment and settles once the store has it. When someone signs out, `await clear()`.
 */
import { untrack } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import { sameValue, setOwn } from '@parasolui/ui/merge-values'
import { errorText } from '@parasolui/ui/sync'
import { askBeforeLeaving, changeTime, keepUnsaved, KeptCopies, onPageLeave, SaveLine, type Change, type KeptUnsaved } from '@parasolui/ui/unsaved'
import type { DataSource, Field, SourceChange, Value } from '../core/model'
import { setPage, type MemoryRow, type MemorySource } from './memory.svelte'
import { changedSettings, settingText, withSettings, type SavedSettings, type SkipSetting } from './field-settings'
import { changesOf, isSaved, isUnread, layOver, mark, mergeSaved, shapeOf, UNREAD, withChanges, type Left, type Lost, type SavedChange, type SavedSource, type Stored } from './saved-source'
import { changedInPlace, movesOf, putPart, readAgain, readsBack, rowDiffers, textAgain, textOf, type InPlace, type Moves, type Part as Told, type SavedText } from './saved-parts'

export type { SavedChange, SavedSource } from './saved-source'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** A store's own name for one save: a number that goes up, a text made up for each, an ETag. */
export type StoreVersion = string | number
/** What a store answers `loadSince` with. */
export type ChangesSince = { changes: SavedChange[]; version: StoreVersion }

/** Where `store` keeps a source: your app's own code, which may answer later. `saved` is plain JSON. */
export type SourceStore = {
	/** What was saved under `key`, or null when there's nothing yet. Throws or rejects only when it can't be read: nothing is saved over it then. Asked again before each `save`. */
	load(key: string): Promise<unknown> | unknown
	/** Keeps `saved` under `key`, whole: hand all of it back from `load`. Throws or rejects when it isn't kept, and it's tried again. */
	save(key: string, saved: unknown): Promise<void> | void
	/**
	 * Saves only what changed, each to its own row, so nothing anyone else saved is written over. Once something is saved in this `version`'s shape, it's called instead of `save`.
	 * All or none, in order; `load` still answers with everything, in the shape `save` got (`v` with it). A store with `version` is
	 * also told when and by which tab, and hands the last one back as `at` and `by` from `load`.
	 *
	 * With `version` it may answer, and then two devices that change the same page, or both delete a row, at the same moment keep both: `over` is the version
	 * the changes were made over. While that's still what's kept, save them and answer with the new version. When it isn't, answer null with nothing
	 * changed (or only where someone changed the same since, as `rowStore` does): what others saved is merged in and it's asked again. The check and the write have to be one step.
	 * Have `saveOver` too: `save` answers with no version, so without it everything is loaded again before the first changes after one.
	 */
	saveChanges?(key: string, changes: SavedChange[], save?: { at: number; by: string; over?: StoreVersion }): Promise<StoreVersion | null | void> | StoreVersion | null | void
	/**
	 * With `saveOver` or `loadSince`: the name of what's kept under `key` now, null when nothing is. Every save by anyone gives it another, and
	 * one that was used never comes back, also after `remove`. It's asked before `load`, never after, so a save between the two is noticed.
	 */
	version?(key: string): Promise<StoreVersion | null> | StoreVersion | null
	/**
	 * `save`, but only while what's kept is still `version` (null: nothing is). Answers with the new version, or null, with nothing changed, when it's
	 * another one by now: then what others saved is merged in and it's asked again. With this, a save needs no `load` before it, and two
	 * devices never write over each other. The check and the write have to be one step (`update … where version = ?`, a request with `If-Match`):
	 * where a save by someone else can land between them, leave this out, and everything is loaded before each save.
	 */
	saveOver?(key: string, saved: unknown, version: StoreVersion | null): Promise<StoreVersion | null> | StoreVersion | null
	/**
	 * With `saveChanges`: every change made since `version`, by this tab or anyone, in the order they were made, and the version they lead to; null when the
	 * store can't tell any more. A tab that hears another one saved asks for these, not for everything.
	 */
	loadSince?(key: string, version: StoreVersion): Promise<ChangesSince | null> | ChangesSince | null
	/**
	 * With `saveChanges` and `version`: one row's page as it's kept now, or null when it has none, so that `load` may leave the pages out and each is read when it's
	 * opened (or copied, or shown as a preview). A row that `load` gave no page for isn't one without a page then, it's one whose page isn't known: this is asked before
	 * anyone types in it, and nothing is ever saved for a page that wasn't read or written here. Throws or rejects when it can't be read: the open page says so.
	 * A page stays until its row is in neither the rows nor the trash. Not with a list of fields in `only`.
	 */
	loadBody?(key: string, row: string): Promise<unknown> | unknown
	/** Forgets what's under `key` (for `clear`). */
	remove?(key: string): Promise<void> | void
}

/**
 * Why what's saved can't be used: `damaged` (cut short, or not a source), `newer` (a later version of the
 * app saved it), `older` (an earlier one did, and there's no `migrate`), `migrate` (it threw, or gave back something else),
 * `store` (it couldn't be reached: `load` failed, or the browser blocks storage).
 */
export type Unreadable = 'damaged' | 'newer' | 'older' | 'migrate' | 'store'

export type PersistOptions = {
	/** The storage key. Give it the app's prefix (`pokedex:journal`). */
	key: string
	/** The shape of what's saved; bump it when that changes, and give `migrate` for what's saved already. Defaults to 1. */
	version?: number
	/** Turns saved data of an older version, `from` (0: saved without a version), into this version's shape; null drops it for good. */
	migrate?: (saved: unknown, from: number) => SavedSource | null
	/** Save only these fields' values, over the seed's rows (by id), or only the properties' `'settings'`, over the source's fields. Missing: save everything. */
	only?: string[] | 'settings'
	/** With `only: 'settings'`: true for a setting the app keeps itself (options that are its own table's rows), which is neither saved nor restored. */
	skip?: SkipSetting
	/** Where to keep it; defaults to localStorage. null keeps nothing. */
	storage?: StorageLike | null
	/** Keep it in your app's own store instead of `storage` (a file, SQLite over IPC, a server). */
	store?: SourceStore
	/** With `store`: how long (ms) after the last change it's sent. 300 unless given; typing without a pause is sent every 1.5 s. */
	saveAfter?: number
	/** Called when what's saved can't be read (nothing is saved then), and when saving starts failing (again if it fails after working once more). */
	onError?: (error: unknown) => void
}

export type PersistedSource<S extends MemorySource> = {
	source: S
	/** Whether saved data replaced the seed. */
	readonly restored: boolean
	/** Settles once saved data is back (at once without `store`), or couldn't be read: check `error` before drawing the app. */
	ready: Promise<void>
	/** The last failure to read or save, until that works: null then. Reactive. */
	readonly error: unknown
	/** Why what's saved can't be used, or null. While it's set nothing is saved, and the source shows the seed. Reactive. */
	readonly unreadable: Unreadable | null
	/** What's saved, as it is, while it's `unreadable` (for a download). Null when it couldn't be reached. */
	readonly raw: unknown
	/** Something isn't confirmed saved yet. Reactive. */
	readonly unsaved: boolean
	/** Versions of rows and pages that couldn't go in, kept until discarded. SaveNotice shows them. */
	readonly copies: KeptCopies
	/** Saves now (each change already does). */
	save(): void
	/**
	 * Sends any change that hasn't been saved and settles once it's kept: with `store`, when the store
	 * has it. Nothing to save settles at once. Rejects with the store's error when the save fails, after
	 * `error` and `onError` have it; the change stays here, and calling it again tries again. A change
	 * made after `store` couldn't be read is never sent: it rejects with that error.
	 */
	flush(): Promise<void>
	/**
	 * After `unreadable`: saves what's here in place of it, once the old data is in `copies`. False (and nothing changes)
	 * when there's no room in this browser to keep it.
	 */
	startAgain(): boolean
	/**
	 * Forgets what's saved, `copies` and what closed tabs left, also a save on its way (await it when signing out); the source keeps its
	 * data, and the next change saves again.
	 */
	clear(): Promise<void>
	/** Sends what isn't saved once more, then stops saving. */
	stop(): void
}

/** How long (ms) nothing is saved before it's looked at whether the app changed something in place, for how long at a time, and how long between those times. */
const [LOOK_AFTER, LOOK_FOR, LOOK_AGAIN] = [1000, 4, 16]

/** Whether what's changed in place in one of two rows is changed in the other. */
const sharesValues = (a: MemoryRow, b: MemoryRow) => a.values === b.values || Object.keys(a.values).some((f) => typeof a.values[f] === 'object' && a.values[f] !== null && a.values[f] === b.values[f])

/** What's saved, read: nothing, a source, or why it can't be used. */
type Read = { none: true } | { stored: Stored } | { why: Unreadable; error: unknown }
/** A version of the source, and the save it came from. */
type Version = { state: SavedSource; at: number; by?: string }
/** What a tab tells the others of a save: with `part`, what it changed in the save it was made `over`. */
type Said = Pick<Stored, 'v' | 'at' | 'by' | 'seen'> & { over: { at: number; by: string }; part: Told; version?: StoreVersion | null }

const parsed = (raw: unknown): Stored => raw as Stored

/** A copy of plain data, as `$state.snapshot` makes it in several times the time (it looks out for things that hold themselves). */
function copyOf<T>(v: T): T {
	if (v === null || typeof v !== 'object') return v
	if (Array.isArray(v)) return v.map(copyOf) as T
	if (Object.getPrototypeOf(v) !== Object.prototype) return $state.snapshot(v) as T
	const out: Record<string, unknown> = {}
	for (const key of Object.keys(v)) setOwn(out, key, copyOf((v as Record<string, unknown>)[key]))
	return out as T
}
const copyPages = (pages: Record<string, unknown>, ids = Object.keys(pages)) => {
	const out: Record<string, unknown> = {}
	for (const id of ids) setOwn(out, id, copyOf(pages[id]))
	return out
}

/** Keeps `source` as the comment at the top of this file says. Throws for a source that reads its pages on demand, unless `only` is `'settings'`. */
export function persistSource<S extends MemorySource>(source: S, options: PersistOptions): PersistedSource<S> {
	const { key, version = 1, migrate, skip, onError, store, saveAfter = 300 } = options
	const justSettings = options.only === 'settings'
	const only = Array.isArray(options.only) ? options.only : undefined
	const late = source as DataSource
	if (!justSettings && (late.bodyLoaded || late.loadBody))
		throw new Error(
			`[@parasolui/views] persistSource (key "${key}") can't keep a source that reads its pages when they open (it has ${late.loadBody ? 'loadBody' : 'bodyLoaded'}): a page that isn't loaded would be saved as deleted. Load every page before this call and leave loadBody and bodyLoaded out, give the store loadBody, use only: 'settings', or use QuerySource.`,
		)
	/** Pages are read as they're opened. */
	const lazy = !!store?.loadBody && !justSettings
	if (lazy && (only || !store!.saveChanges || !store!.version))
		throw new Error(`[@parasolui/views] persistSource (key "${key}"): a store with loadBody needs saveChanges and version too, and can't be used with a list of fields in \`only\`.`)
	/** With `lazy`: rows whose page the store may have and this tab hasn't read. The text says why, where that failed. */
	const unread = new SvelteMap<string, string | null>()
	/** With `lazy`: rows whose page was asked for in this visit (an editor may have it), or that were added in it. */
	const pagesUsed = new Set<string>()
	/** This open tab. */
	const me = Math.random().toString(36).slice(2)
	const shipped = source.fields.map((f) => f.id)
	let restored = false
	let unreadable = $state.raw<Unreadable | null>(null)
	let raw: unknown = null
	/** Something changed here that no save has confirmed. */
	let unsaved = $state(false)
	/** A save is on its way. */
	let sending = $state(false)
	const copies = new KeptCopies(key)
	let storage: StorageLike | null = null
	let blocked: unknown = null
	try {
		// Reading localStorage itself throws where the browser blocks it.
		storage = store ? null : options.storage === undefined ? (globalThis.localStorage ?? null) : options.storage
	} catch (e) {
		blocked = e
	}

	/** Saved data in this version's shape, or why it can't be. */
	const readSaved = (from: unknown): Read => {
		if (from == null) return { none: true }
		const v = typeof from === 'object' && typeof parsed(from).v === 'number' ? parsed(from).v : 0
		if (v > version) return { why: 'newer', error: new Error('This data was saved by a newer version of the app.') }
		let saved: unknown = from
		if (v < version) {
			if (!migrate) return { why: 'older', error: new Error('This data was saved by an older version of the app, and there’s no `migrate` for it.') }
			try {
				saved = migrate(structuredClone(from), v)
			} catch (error) {
				return { why: 'migrate', error }
			}
			if (saved === null) return { none: true }
		}
		if (!isSaved(saved) || !!saved.settings !== justSettings) return { why: v < version ? 'migrate' : 'damaged', error: new Error('This data isn’t in a shape the app knows.') }
		const { at, by, seen } = parsed(from)
		return { stored: { ...saved, v: version, at, by, seen } }
	}

	// With `only`: the saved values by row id. Rows that arrive later (a fetch that lands after this
	// call, `source.load(rows)`) get them too, and a row not loaded yet keeps its saved values, so a
	// save before the fetch lands never drops them.
	let kept = new Map<string, Record<string, Value>>()
	/** With `only`: rows the person changed (one that only loaded is no change of theirs). */
	const touched = new Set<string>()
	if (only) {
		const load = source.load.bind(source)
		const over = (r: MemoryRow, got: Record<string, Value> | undefined, all: boolean): MemoryRow => {
			if (!got) return r
			const values = { ...r.values }
			for (const f of only) if (Object.hasOwn(got, f) && (all || !Object.hasOwn(values, f))) values[f] = got[f]
			return { id: r.id, values }
		}
		source.load = (rows: MemoryRow[], fields?: Field[]) => load(rows.map((r) => over(r, kept.get(r.id), true)), fields)
		/** What's saved of a row, with what the person changed that isn't yet. */
		const saved = (id: string) => {
			const row = touched.has(id) ? source.row(id) : undefined
			return row ? { ...kept.get(id), ...pick(row) } : kept.get(id)
		}
		// Rows read again, or some of them: they come without what's only saved here.
		const [refresh, put] = [source.refresh.bind(source), source.put.bind(source)]
		source.refresh = (rows: MemoryRow[], fields?: Field[]) => untrack(() => refresh(rows.map((r) => over(r, saved(r.id), true)), fields))
		source.put = (rows: MemoryRow | MemoryRow[], options) => untrack(() => put((Array.isArray(rows) ? rows : [rows]).map((r) => over(r, saved(r.id), false)), options))
	}
	/** With `only`: a row's values that are saved. */
	const pick = (r: MemoryRow) => Object.fromEntries(only!.filter((f) => Object.hasOwn(r.values, f)).map((f) => [f, r.values[f]]))

	// With `only: 'settings'`: the fields as the app gives them, what's saved over them, and that as
	// it was last confirmed, so an edited row (which changes no setting) sends nothing.
	const fieldsNow = () => $state.snapshot(source.fields) as Field[]
	let given = justSettings ? fieldsNow() : []
	let settings: SavedSettings = {}
	let sentSettings: string | null = settingText({})
	/** What's changed now, with what was kept for properties that aren't there. */
	const settingsNow = (): SavedSettings => {
		const now = fieldsNow()
		const gone = Object.entries(settings).filter(([id]) => !now.some((f) => f.id === id))
		return { ...changedSettings(given, now, skip), ...Object.fromEntries(gone) }
	}
	const loadSource = source.load.bind(source)
	if (justSettings) {
		// New fields from the app are its new defaults: what's changed goes over them.
		source.load = (rows: MemoryRow[], fields?: Field[]) => {
			if (!fields) return loadSource(rows)
			settings = settingsNow()
			given = $state.snapshot(fields) as Field[]
			loadSource(rows, withSettings(given, settings, skip))
		}
	}

	/** Every page as it is here, those not read yet marked so. */
	const pagesNow = (): Record<string, unknown> => {
		const out: Record<string, unknown> = {}
		for (const id of Object.keys(source.bodies)) setOwn(out, id, $state.snapshot(source.bodies[id]))
		if (unread.size) for (const id of [...source.data.map((r) => r.id), ...source.trash.map((t) => t.row.id)]) if (unread.has(id)) setOwn(out, id, UNREAD)
		return out
	}
	/** Puts a page from elsewhere in the source (undefined: there's none). */
	const putPage = (id: string, doc: unknown) => {
		const none = doc === undefined || isUnread(doc)
		if (none && Object.hasOwn(source.bodies, id)) delete source.bodies[id]
		if (!isUnread(doc)) unread.delete(id)
		else if (!unread.has(id)) unread.set(id, null)
		if (!none) setPage(source, id, structuredClone(doc))
	}
	/** Whether the source has a page for each of `ids`, read or not, and no other. */
	const hasPages = (ids: string[]) => {
		const has = ids.filter((id) => Object.hasOwn(source.bodies, id)).length
		return has === Object.keys(source.bodies).length && ids.every((id) => Object.hasOwn(source.bodies, id) || unread.has(id))
	}

	const rowsNow = (copy = false) => (source.raw ? (copy ? copyOf(source.data) : [...source.data]) : ($state.snapshot(source.data) as MemoryRow[]))
	/** Everything that's saved, as it is here now. `copy`: shares nothing with the source. */
	const whole = (copy = false): SavedSource => {
		const own = <T>(v: T): T => (copy ? copyOf(v) : v)
		if (justSettings) return own({ rows: [], settings: settingsNow() })
		const bodies = pagesNow()
		if (!only) return { rows: rowsNow(copy), fields: fieldsNow(), bodies, trash: own(source.trash) }
		const all = new Map(kept)
		for (const r of rowsNow()) {
			const values = pick(r)
			if (Object.keys(values).length) all.set(r.id, values)
			else all.delete(r.id)
		}
		return { rows: own([...all].map(([id, values]) => ({ id, values }))), bodies }
	}

	let applying = false
	/** Puts a version of the source in place of what's here, touching only what differs. */
	const show = (saved: SavedSource, was: SavedSource | null) => {
		applying = true
		// Its own copy: what's compared against later must not change with the source.
		const next = source.raw ? saved : structuredClone(saved)
		try {
			if (justSettings) {
				settings = next.settings!
				const fields = new Map(withSettings(given, settings, skip).map((f) => [f.id, f]))
				loadSource($state.snapshot(source.data) as MemoryRow[], fieldsNow().map((f) => fields.get(f.id) ?? f))
				return
			}
			const bodies = next.bodies ?? {}
			for (const id of [...Object.keys(source.bodies), ...unread.keys()]) if (!Object.hasOwn(bodies, id)) putPage(id, undefined)
			for (const id of Object.keys(bodies)) if (!Object.hasOwn(source.bodies, id) || !sameValue($state.snapshot(source.bodies[id]), bodies[id])) putPage(id, bodies[id])
			if (only) {
				kept = new Map(next.rows.map((r) => [r.id, r.values]))
				source.load($state.snapshot(source.data) as MemoryRow[])
				return
			}
			if (next.trash) source.trash = next.trash
			const sameFields = !next.fields || (!!was && sameValue(was.fields, next.fields))
			const sameRows = !!was && was.rows.length === next.rows.length && was.rows.every((r, i) => r.id === next.rows[i].id)
			if (!sameFields || !sameRows) {
				source.load(next.rows, next.fields)
				// Again, now its rows are here: a row deleted for good elsewhere isn't in the trash either.
				if (next.trash) source.trash = next.trash
				return
			}
			const changed = next.rows.filter((r, i) => !sameValue(r.values, was!.rows[i].values))
			if (changed.length) source.put(changed)
		} finally {
			applying = false
		}
	}

	/** The last version that came from elsewhere (the store, another tab, the seed): what this tab's changes are changes of. */
	let base: Version = { state: { rows: [] }, at: 0 }
	/** The last version this tab sent, whether or not it was confirmed. */
	let sent: Version | null = null
	/** The time of the newest save known of, so a save is always later than it. */
	let storedAt = 0
	/** The last save it has in it of each tab. */
	let seen: Record<string, number> = {}
	/** Nothing is saved: the next save is whole. */
	let nothing = true
	/** What's saved is in the shape of an older version: the next save is whole, as changes alone would leave the rest in it, and so it's brought up to date once, not again at each visit. */
	let outdated = false
	const isOutdated = (from: unknown) => from != null && !(parsed(from).v >= version)
	/** `clear` or `startAgain`: what's still there isn't asked for before the next save. */
	let fresh = false

	/** What changed here since the last confirmed save, and when. */
	type Touch = { at: number; fields: Set<string>; body?: boolean; added?: boolean }
	const rowsChanged = new Map<string, Touch>()
	const changedAt = { fields: 0, order: 0, purged: 0 }
	/** What that was confirmed as. */
	let confirmed: SavedSource = base.state
	/** Which save that is. */
	let confirmedAs: { at: number; by?: string } = { at: 0 }
	/**
	 * The store's name for a save that this tab has all of (null: nothing was there); with `saveChanges`, `confirmed` is that and what this tab saved since.
	 * Undefined where it isn't known: then everything is asked for again.
	 */
	let named: StoreVersion | null | undefined
	/** Counts the saves sent. */
	let sends = 0
	/** The times of what closed tabs left that's in here and not confirmed yet. */
	let laid: number[] = []
	/**
	 * What the source held at the save that was `confirmed` (`of`), so the next one goes through what changed since and no more:
	 * raw rows are replaced when they change, and pages are named by their change events. Without it (deep rows, `only`) or
	 * where that can't be counted on (the first save, another tab's version, `bodies` set from outside, a save asked for by
	 * name), a save goes through everything.
	 */
	type Held = { of: SavedSource; data: MemoryRow[]; rows: MemoryRow[]; bodies: object; own?: boolean; places: Map<string, number>; text?: SavedText; readsBack?: boolean }
	let held: Held | null = null
	const inParts = source.raw && !only && !justSettings
	/** Counts the saves asked to go through everything: one on its way then isn't what the next can go by. */
	let everything = 0
	const goThroughAll = () => {
		held = null
		everything++
	}
	/** (`readsBack`: whether everything in it is the same once it's been text, so another tab's text can be read against it. Undefined: not asked yet.) */
	const allReadsBack = (was: Held) => (was.readsBack ??= readsBack(was.of))
	/** What a save of everything held, or null where the next can't go by it. Asked as the save reads the source. */
	const hold = (of: SavedSource, text?: SavedText | null): Held | null =>
		!inParts || text === null || new Set(of.rows.map((r) => r.id)).size !== of.rows.length ? null : { of, data: source.data, rows: [...source.data], bodies: source.bodies, places: new Map(), text }
	/** What the source holds after it loaded all of `of`: that, where it took its rows as they are. */
	const holdLoaded = (of: SavedSource): Held | null => {
		const { data } = source
		return of.rows.length === data.length && of.rows.every((r, i) => r === data[i]) && hasPages(Object.keys(of.bodies ?? {})) && sameValue(of.trash ?? [], source.trash) ? hold(of) : null
	}
	/**
	 * What the source holds beside `of`, now confirmed, with `saved` put in the source: a row that says what `of` has counts as saved, any other as changed since.
	 * Null where a page or the trash differs and no change here says so.
	 */
	const holdBeside = (of: SavedSource, saved: SavedSource): Held | null => {
		const { data, bodies } = source
		const theirs = new Map(of.rows.map((r) => [r.id, r]))
		if (!inParts || theirs.size !== of.rows.length || new Set(data.map((r) => r.id)).size !== data.length) return null
		const [had, has] = [of.bodies ?? {}, saved.bodies ?? {}]
		const pages = Object.keys(has)
		if (!hasPages(pages)) return null
		const same = (id: string) => Object.hasOwn(had, id) === Object.hasOwn(has, id) && sameValue(had[id], has[id])
		if (![...new Set([...Object.keys(had), ...pages])].every((id) => rowsChanged.get(id)?.body || same(id))) return null
		if (!changedAt.purged && !sameValue(of.trash ?? [], source.trash)) return null
		for (const r of data) if (sameValue(theirs.get(r.id)?.values, r.values)) theirs.set(r.id, r)
		const rows = of.rows.map((r) => theirs.get(r.id)!)
		// (One that differs may have no change that names it, as where taking it in made something of it: then the next save looks at each.)
		return { of, data: rows.every((r, i) => r === data[i]) ? data : [], rows, bodies, places: new Map() }
	}
	/** The text of what's held, made once: what a change is written into, or another tab's text is read against. */
	const heldText = (was: Held): SavedText | null => {
		if (was.text) return was.text
		const { bodies = {}, ...rest } = was.of
		// Its rows as they are here (one may have its values in another order, but not others: those aren't saved), and its pages in the source's order.
		const rows = was.rows.map((r, i) => (sameValue(r.values, was.of.rows[i].values) ? r : was.of.rows[i]))
		const ids = [...new Set([...Object.keys(source.bodies), ...Object.keys(bodies)])].filter((id) => Object.hasOwn(bodies, id))
		return (was.text = textOf(version, { ...rest, rows, bodies: Object.fromEntries(ids.map((id) => [id, bodies[id]])) }, { shipped, at: 0 }) ?? undefined) ?? null
	}
	const readText = (text: string | null): Read & { text?: SavedText } => {
		if (text === null) return { none: true }
		const known = held?.of === confirmed && allReadsBack(held) ? heldText(held) : null
		const again = known && readAgain(known, confirmed, text)
		if (again) return { ...readSaved({ v: version, ...again.saved, at: again.rest.at, by: again.rest.by, seen: again.rest.seen, shipped: again.rest.shipped }), text: again.text }
		try {
			return readSaved(JSON.parse(text))
		} catch (error) {
			return { why: 'damaged', error }
		}
	}
	/** What changed since the confirmed save: the rows, where the touched ones are, and the touched rows' pages (undefined: none). Null when only going through everything can tell. */
	const since = (): { moves: Moves; pages: Map<string, unknown>; places: Map<string, number>; trash: boolean } | null => {
		if (held?.of !== confirmed || source.bodies !== held.bodies) return null
		const { data } = source
		const places = new Map<string, number>()
		const near = data === held.data && data.length === held.rows.length && !changedAt.order
		if (near)
			for (const id of rowsChanged.keys()) {
				const i = held.places.get(id)
				if (i !== undefined && data[i].id === id) places.set(id, i)
			}
		let moves: Moves | null = null
		if (near && places.size === rowsChanged.size) moves = { from: null, changed: [...places.values()].filter((i) => data[i] !== held!.rows[i]).sort((a, b) => a - b), gone: [] }
		else {
			moves = movesOf(held.rows, data)
			if (!moves) return null
			for (const i of moves.changed) {
				// A new row no change event named: rows set from outside.
				if (moves.from && moves.from[i] < 0 && !rowsChanged.get(data[i].id)?.added) return null
				places.set(data[i].id, i)
			}
			const rest = new Set([...rowsChanged.keys()].filter((id) => !places.has(id)))
			for (let i = 0; rest.size && i < data.length; i++) if (rest.delete(data[i].id)) places.set(data[i].id, i)
		}
		const pages = new Map<string, unknown>()
		// A row that's gone may have taken its page along; one not in the rows is in the trash, or was deleted from it.
		let trash = !!moves.from || changedAt.purged > 0
		for (const [id, c] of rowsChanged) {
			if (!places.has(id)) trash = true
			else if (!c.body && !c.added) continue
			// (One that isn't read is as it was, or gone with its row.)
			if (unread.has(id) && (places.has(id) || source.trash.some((t) => t.row.id === id))) continue
			pages.set(id, Object.hasOwn(source.bodies, id) ? $state.snapshot(source.bodies[id]) : undefined)
		}
		return { moves, pages, places, trash }
	}
	type Part = NonNullable<ReturnType<typeof since>>
	/** What a save of a part reads from the source: the changed rows (`live`), and them as they're sent; every row where some moved. */
	type Sent = { data: MemoryRow[]; live: Map<number, MemoryRow>; copies: Map<number, MemoryRow>; rows?: MemoryRow[]; fields: Field[]; trash?: SavedSource['trash'] }
	/** `copy`: for a store to be handed, sharing nothing with the source. */
	const readPart = ({ moves, trash }: Part, copy = false): Sent => {
		const { data } = source
		const live = new Map(moves.changed.map((i) => [i, data[i]]))
		const own = <T>(v: T): T => (copy ? copyOf(v) : v)
		return { data, live, copies: copy ? new Map([...live].map(([i, r]) => [i, own(r)])) : live, fields: fieldsNow(), ...(moves.from ? { rows: [...data] } : {}), ...(trash ? { trash: own(source.trash) } : {}) }
	}
	/** Whether the source has rows of `was` itself, as after it's read: what the app changed in place in one of them is in both, and can't be told. */
	const shares = (was: Held) => !was.own && was.of.rows.some((r, i) => sharesValues(r, was.rows[i]))
	/** `was` sharing nothing with the source: a version that was put in it has its values, and what the app changes in place in one of them would look saved. */
	const apart = (was: Held): Held => {
		if (was.own) return was
		const { rows, trash } = was.of
		return { ...was, of: { ...was.of, rows: rows.map((r, i) => (sharesValues(r, was.rows[i]) ? copyOf(r) : r)), ...(trash ? { trash: copyOf(trash) } : {}) } }
	}
	/** Puts what a save of a part sent into what's confirmed, and makes that what the next save goes by. */
	const confirmPart = (was: Held, { moves, pages, places }: Part, { data, live, copies, rows, fields, trash }: Sent, text?: SavedText): Held => {
		// The first time on a copy of the lists, which others hold too (the store may have been handed them); then in place.
		const of = was.own && !uncopied.size ? was.of : { ...was.of, rows: was.of.rows.slice(), bodies: { ...was.of.bodies } }
		putPart(of, { rows: copies, from: moves.from, pages, fields, trash })
		if (rows) was = { ...was, rows, places }
		else {
			for (const [i, r] of live) was.rows[i] = r
			// (Enough for what's being typed in.)
			if (was.places.size > 1000) was.places.clear()
			for (const [id, i] of places) was.places.set(id, i)
		}
		const back = was.readsBack && readsBack([...live.values(), ...pages.values(), fields, trash ?? []].filter((v) => v !== undefined))
		return { ...was, of, own: true, data, text, readsBack: back }
	}
	/** What a part changed, thing by thing, as `changesOf` tells it of the whole. */
	const changesIn = (was: Held, { moves, pages, places }: Part, sent: Sent): SavedChange[] => {
		const { from, gone } = moves
		const [before, now]: [SavedSource, SavedSource] = [{ rows: [], bodies: {} }, { rows: [], bodies: {} }]
		for (const i of new Set([...moves.changed, ...[...pages.keys()].flatMap((id): number[] => (places.has(id) ? [places.get(id)!] : []))].sort((a, b) => a - b))) {
			const old = was.of.rows[from ? from[i] : i]
			if (old) before.rows.push(old)
			now.rows.push(sent.copies.get(i) ?? old)
		}
		for (const i of gone) before.rows.push(was.of.rows[i])
		for (const [id, doc] of pages) {
			if (was.of.bodies && Object.hasOwn(was.of.bodies, id)) setOwn(before.bodies!, id, was.of.bodies[id])
			if (doc !== undefined) setOwn(now.bodies!, id, doc)
		}
		const out = changesOf(before, now)
		if (!sameValue(was.of.fields, sent.fields)) out.push({ type: 'fields', fields: sent.fields })
		if (sent.rows) {
			const order = sent.rows.map((r) => r.id)
			if (!sameValue(was.of.rows.map((r) => r.id), order)) out.push({ type: 'order', order })
		}
		if (sent.trash && !sameValue(was.of.trash ?? [], sent.trash)) out.push({ type: 'trash', trash: sent.trash })
		return out
	}
	/** What a part changed, for the other tabs, or null where it wouldn't read back from the store as it is here. */
	const partTold = (was: Held, { moves, pages }: Part, { copies, fields, trash }: Sent): Told | null => {
		const part = { rows: [...copies], from: moves.from, pages: [...pages], ...(sameValue(was.of.fields, fields) ? {} : { fields }), ...(trash ? { trash } : {}) }
		return readsBack([part.rows, part.pages.flatMap(([, doc]) => (doc === undefined ? [] : [doc])), part.fields ?? [], trash ?? []]) ? part : null
	}
	/** With `only`: rows and pages the app loaded over what's saved, since the last save. They aren't as they're saved, and no change of anyone's. */
	const loadedOver = new Set<string>()
	const touch = (row: string, at: number, fields: Iterable<string>, more: { body?: boolean; added?: boolean } = {}) => {
		const was = rowsChanged.get(row)
		rowsChanged.set(row, { at, fields: new Set([...(was?.fields ?? []), ...fields]), body: more.body || was?.body, added: more.added || was?.added })
	}
	/**
	 * Undoing a restore takes the row away for good where it has no page and the trash no longer has it (another tab's version came in since).
	 * Nobody here can say whether one that isn't read has a page: back to the trash.
	 */
	const keepUnread = (changes: SourceChange['changes'] = []) => {
		const gone = changes.map((c) => c.row).filter((id) => unread.has(id))
		if (!gone.length) return
		const there = new Set([...source.data.map((r) => r.id), ...source.trash.map((t) => t.row.id)])
		const back = gone.flatMap((id) => {
			if (there.has(id)) return []
			const at = confirmed.rows.findIndex((r) => r.id === id)
			const item = at < 0 ? confirmed.trash?.find((t) => t.row.id === id) : { row: confirmed.rows[at], at, deleted: Date.now() }
			return item ? [copyOf(item)] : []
		})
		if (back.length) source.trash = [...back, ...source.trash]
	}
	const note = ({ changes = [], fields, order, outside, step }: SourceChange) => {
		// With `only`, rows that load bring no change of the person's.
		if (only && outside) changes.forEach((c) => loadedOver.add(c.row))
		if (justSettings || (only && outside)) return
		const at = changeTime(storedAt)
		for (const c of changes) {
			if (lazy && (c.body || c.kind === 'add')) {
				pagesUsed.add(c.row)
				// Written without being read: it's what was written.
				if (c.body) unread.delete(c.row)
				// Back from the trash: held here too, should another tab delete it for good before this is saved.
				else if (unread.has(c.row) && step !== 'undo') void readPage(c.row).catch((): void => {})
			}
			if (only) touched.add(c.row)
			touch(c.row, at, c.fields, { body: c.body, added: c.kind === 'add' })
			// Its place, and the fields for the next number of an ID property.
			if (c.kind === 'add') changedAt.order = changedAt.fields = at
		}
		if (fields) changedAt.fields = at
		if (order) changedAt.order = at
		if (!changes.length && !fields && !order) changedAt.purged = at
	}
	let answered = !store
	const notConfirmed = (): Change<Left>[] => {
		// What the store has couldn't be read: closing asks instead.
		if (unreadable) return []
		const shape = { by: me, ...(answered ? { v: version } : { early: version }), ...(laid.length ? { laid } : {}) }
		if (justSettings) {
			const now = settingsNow()
			return settingText(now) === sentSettings ? [] : [{ id: 'settings', value: { ...shape, settings: now, was: confirmed.settings ?? {} }, at: changeTime(storedAt) }]
		}
		const touchedOf = (list: MemoryRow[]) => new Map(rowsChanged.size ? list.filter((r) => rowsChanged.has(r.id)).map((r) => [r.id, r]) : [])
		const rows = touchedOf(source.data)
		const old = touchedOf(confirmed.rows)
		const out: Change<Left>[] = [...rowsChanged].map(([id, c]) => {
			const r = rows.get(id)
			if (!r) return { id: `row:${id}`, at: c.at, value: { ...shape, row: null } }
			const from = uncopied.get(id) ?? confirmed
			const was = (from === confirmed ? old.get(id) : from.rows.find((o) => o.id === id))?.values
			const body = (c.body || c.added) && !unread.has(id) ? { body: Object.hasOwn(source.bodies, id) ? source.bodies[id] : null, bodyWas: mark(from.bodies && Object.hasOwn(from.bodies, id) ? from.bodies[id] : null) } : {}
			const changed = [...c.fields].filter((f) => !only || only.includes(f))
			return {
				id: `row:${id}`,
				at: c.at,
				value: { ...shape, row: { values: only ? pick(r) : r.values, changed, ...(was ? { was: Object.fromEntries(changed.filter((f) => Object.hasOwn(was, f)).map((f) => [f, was[f]])) } : {}), ...body, ...(c.added ? { added: true } : {}) } },
			}
		})
		if (only) return out
		if (changedAt.fields) out.push({ id: 'fields', at: changedAt.fields, value: { ...shape, fields: source.fields, was: confirmed.fields ?? [] } })
		if (changedAt.order) out.push({ id: 'order', at: changedAt.order, value: { ...shape, order: [...new Set(source.data.map((r) => r.id))] } })
		if (changedAt.purged) {
			const still = new Set([...source.data.map((r) => r.id), ...source.trash.map((t) => t.row.id)])
			out.push({ id: 'purged', at: changedAt.purged, value: { ...shape, purged: (confirmed.trash ?? []).map((t) => t.row.id).filter((id) => !still.has(id)) } })
		}
		return out
	}

	/** Counts everything that differs from `was` as changed here. */
	const touchAll = (was: SavedSource, now: SavedSource): boolean => {
		const changes = changesOf(was, now)
		const at = changeTime(storedAt)
		for (const c of changes) {
			if (c.type === 'row') touch(c.id, at, [...Object.keys(c.values), ...c.unset], { body: 'body' in c, added: !was.rows.some((r) => r.id === c.id) })
			else if (c.type === 'remove') touch(c.id, at, [])
			else if (c.type === 'fields') changedAt.fields = at
			else if (c.type === 'order') changedAt.order = at
			else if (c.type === 'trash') changedAt.purged = at
		}
		return changes.length > 0
	}
	/** Rows whose other version has no room for its copy yet, with what this tab's was made from. */
	const uncopied = new Map<string, SavedSource>()
	/**
	 * Keeps a copy of what lost out. Until it's stored, `from`, what a closed tab left that it's in, stays where it is. Where it's the
	 * store's version, `was` is what both were made from: what this tab leaves is still a change of that, so the next visit
	 * finds the two apart again and makes the copy then.
	 */
	const keepCopy = (lost: Lost, from?: Change, was?: SavedSource) => {
		const visit = cleared
		const settled = () => {
			if (visit !== cleared) return
			if (was) uncopied.delete(lost.of)
			if (!from) return
			const at = still.indexOf(from)
			still = still.filter((_, i) => i !== at)
			// (What's laid over the source is forgotten once that's saved.)
			if (!laid.length) leaving?.taken(still)
		}
		if (copies.keep(lost, settled)) return
		if (from) still.push(from)
		if (was && !uncopied.has(lost.of)) uncopied.set(lost.of, was)
	}
	/** What's saved can't be used: nothing is saved over it. */
	const stopSaving = (why: Unreadable, error: unknown) => {
		unreadable = why
		blocked = error
		line.fail(error)
	}
	/**
	 * Shows `stored` where nothing changed here since the save it was made from: merging the two would give `stored` as it is, with what's the same in
	 * both as it is here, so only what differs is put in, in the calls `show` makes. The source as it's held then (null where it made
	 * something else of what it was given); undefined, with nothing done, where there's more to it.
	 */
	const showRows = (stored: SavedSource, text?: SavedText): Held | null | undefined => {
		const was = held
		const { rows, bodies = {}, trash = [] } = stored
		if (was?.of !== confirmed || rowsChanged.size || changedAt.fields || changedAt.order || changedAt.purged || laid.length) return undefined
		const { of } = was
		const old = of.bodies ?? {}
		if (source.bodies !== was.bodies || source.data !== was.data || source.data.length !== was.rows.length || !was.rows.every((r, i) => r === source.data[i])) return undefined
		const sameRows = rows.length === of.rows.length && rows.every((r, i) => r.id === of.rows[i].id)
		const before = sameRows ? null : new Map(of.rows.map((r, i) => [r.id, i]))
		const fields = stored.fields ?? of.fields
		const sameFields = sameValue(fields, of.fields)
		const deleted = new Map((of.trash ?? []).map((t) => [t.row.id, t]))
		const here = new Set(before || trash.length ? rows.map((r) => r.id) : [])
		const twice = (list: string[]) => new Set(list).size !== list.length
		// A list with one thing in it twice, a row both here and in the trash, one deleted in both: put together as any other version is.
		if ((before && here.size !== rows.length) || rows.some((r) => !r.values) || (!sameFields && twice(fields!.map((f) => f.id)))) return undefined
		if (twice(trash.map((t) => t.row.id)) || trash.some((t) => here.has(t.row.id) || (deleted.has(t.row.id) && !sameValue(deleted.get(t.row.id), t)))) return undefined
		const pages = Object.keys(bodies)
		if (pages.some((id) => bodies[id] == null)) return undefined
		const gone = Object.keys(old).filter((id) => !Object.hasOwn(bodies, id))
		const newPages = new Set(pages.filter((id) => !Object.hasOwn(old, id) || !sameValue(bodies[id], old[id])))
		const otherPage = new Set([...gone, ...newPages])
		const placeBefore = (i: number) => (before ? (before.get(rows[i].id) ?? -1) : i)
		const sameValues = (i: number) => placeBefore(i) >= 0 && sameValue(rows[i].values, of.rows[placeBefore(i)].values)
		const changed = new Set(rows.flatMap((r, i) => (sameValues(i) ? [] : [i])))
		// What the app changed in place, of what they changed or deleted.
		if (unlooked && changed.size > 50 && lookNow(stored)) return undefined
		const mineToo = (i: number) => i >= 0 && (was.text && unlooked ? rowDiffers(was.text, i, was.rows[i]) : !sameValue(was.rows[i].values, of.rows[i].values))
		if ([...changed].some((i) => mineToo(placeBefore(i))) || (before && of.rows.some((r, i) => !here.has(r.id) && mineToo(i)))) return undefined
		if ([...otherPage].some((id) => !unread.has(id) && !sameValue(Object.hasOwn(old, id) ? old[id] : undefined, Object.hasOwn(source.bodies, id) ? source.bodies[id] : undefined))) return undefined
		const next = (): Held => ({ ...was, of: stored, own: false, data: source.data, rows: [...source.data], bodies: source.bodies, places: before ? new Map() : was.places, text: text && inOurOrder(text), readsBack: text ? true : undefined })
		/** A row or page keeps the order its values were added in here, and is saved that way next: what was read again is put so in the text. */
		const inOurOrder = (text: SavedText): SavedText | undefined => {
			const { data } = source
			// (One the app changed in place isn't as it's saved, and stays as they have it.)
			const turned = (mine: unknown, theirs: unknown) => JSON.stringify(mine) !== JSON.stringify(theirs) && sameValue(mine, theirs)
			const changed = data.flatMap((r, i) => (rows[i] !== of.rows[i] && turned(r, rows[i]) ? [i] : []))
			const docs = new Map(pages.flatMap((id): [string, unknown][] => (bodies[id] !== old[id] && turned($state.snapshot(source.bodies[id]), bodies[id]) ? [[id, $state.snapshot(source.bodies[id])]] : [])))
			if (!changed.length && !docs.size) return text
			return textAgain(text, version, { rows: data, moves: { from: null, changed, gone: [] }, fields, pages: docs, ids: () => [] }, { shipped, at: 0 }) ?? undefined
		}
		if (sameRows && sameFields && !changed.size && !otherPage.size && sameValue(trash, of.trash ?? [])) return next()
		applying = true
		try {
			for (const id of gone) putPage(id, undefined)
			// (In the order an object of them has, the rows' first: they're saved in the order they come in.)
			const inOrder = newPages.size ? Object.keys(Object.fromEntries([...rows.map((r) => r.id), ...pages].map((id) => [id, 0]))) : []
			for (const id of inOrder) if (newPages.has(id)) putPage(id, bodies[id])
			const mine = new Map(source.trash.map((t) => [t.row.id, t]))
			const bin = trash.map((t) => mine.get(t.row.id) ?? t)
			source.trash = bin
			const theirs = (i: number) => copyOf(rows[i])
			// (A row whose page alone is another keeps its values: the app may have changed one in place.)
			const ours = (r: MemoryRow) => (otherPage.has(r.id) ? { id: r.id, values: { ...r.values } } : r)
			if (!sameRows || !sameFields) {
				source.load(rows.map((_, i) => (changed.has(i) ? theirs(i) : ours(was.rows[placeBefore(i)]))), fields)
				// Again, now its rows are here: a row deleted for good elsewhere isn't in the trash either.
				source.trash = bin
			} else if (changed.size) source.put([...changed].map(theirs))
		} finally {
			applying = false
		}
		if (source.data.length !== rows.length) return null
		const other = [...changed].filter((i) => source.data[i].id !== rows[i].id || !sameValue(source.data[i].values, rows[i].values))
		if (!other.length) return next()
		if (unlooked) lookBy = { held: next(), but: new Set(other.map((i) => rows[i].id)) }
		return null
	}
	/**
	 * Takes in what's saved now (which the store names `as`), by another tab or an earlier save of this one. False when it can't be used.
	 * `after`: it's what's confirmed here with what was saved since.
	 */
	const takeIn = (read: Read & { text?: SavedText }, from: unknown, as?: StoreVersion | null, after = false): boolean => {
		// (Not this one or that one while it goes in.)
		named = undefined
		const taken = putIn(read, from, after)
		if (taken) named = as
		return taken
	}
	const putIn = (read: Read & { text?: SavedText }, from: unknown, after: boolean): boolean => {
		if ('why' in read) {
			raw = from
			stopSaving(read.why, read.error)
			return false
		}
		if ('none' in read) {
			// Emptied elsewhere: this tab's next save is whole.
			nothing = true
			return true
		}
		nothing = false
		if (from !== null) outdated = isOutdated(from)
		const { stored } = read
		const at = stored.at ?? 0
		storedAt = Math.max(storedAt, at)
		// This tab's own, or one it has.
		if (!after && (stored.by === me || (at && at === base.at && stored.by === base.by))) return true
		// Where the other tab had this one's last save, what changed here since is what's merged; where it hadn't, all of it is.
		const had = stored.seen?.[me]
		// (One sent after it may have failed: then it had the one confirmed.)
		const hadLast = !!store?.saveOver && had !== undefined && confirmedAs.by === me && confirmedAs.at === had
		const was = after || hadLast ? confirmed : sent && had === sent.at ? sent.state : base.state
		seen = { ...stored.seen, ...(stored.by ? { [stored.by]: at } : {}) }
		const shown = was === confirmed ? showRows(stored, read.text) : undefined
		// (What the app changed in place is a change of this tab's too. What of it isn't in there is saved below.)
		const before = unsaved
		if (shown === undefined) lookNow(stored)
		unsaved = before
		goThroughAll()
		if (shown !== undefined) {
			held = shown
			base = { state: stored, at, by: stored.by }
			sent = null
			confirmed = stored
			confirmedAs = { at, by: stored.by }
			return true
		}
		let mine = whole()
		if (only) {
			const known = new Set(was.rows.map((r) => r.id))
			mine = { ...mine, rows: mine.rows.filter((r) => known.has(r.id) || touched.has(r.id)) }
		}
		const { saved, lost } = mergeSaved(was, mine, stored)
		for (const l of lost) keepCopy(l, undefined, was)
		if (!sameValue(saved, mine)) show(saved, only ? null : mine)
		base = { state: stored, at, by: stored.by }
		sent = null
		confirmed = stored
		confirmedAs = { at, by: stored.by }
		// What the other one hadn't seen goes back.
		let back = touchAll(stored, saved)
		if (justSettings) back = settingText(stored.settings) !== settingText(saved.settings)
		if (justSettings) sentSettings = settingText(stored.settings)
		if (back) keptChanges++
		held = holdBeside(stored, saved)
		if (back && !unsaved) {
			unsaved = true
			if (answered) line.changed()
		}
		return true
	}

	/** With `store`: keeps what it hasn't confirmed as the page leaves. */
	let leaving: KeptUnsaved | null = null
	/** What closed tabs left that can't go in yet: it stays where it is. */
	let still: Change[] = []
	/** Counts `clear`s: a save from before one is dropped. */
	let cleared = 0
	let removing: Promise<unknown> = Promise.resolve()

	/** When and by whom a save is made: what's stored beside the source. */
	const signed = () => {
		storedAt = changeTime(storedAt)
		const latest = Object.entries({ ...seen, [me]: storedAt })
			.sort(([, a], [, b]) => b - a)
			.slice(0, 20)
		return { ...(only || justSettings ? {} : { shipped }), at: storedAt, by: me, seen: Object.fromEntries(latest) }
	}
	/** This version, ready to be saved. */
	const pack = (state: SavedSource, sign = signed()): Stored & { at: number } => {
		const { bodies, trash, ...rest } = state
		return { v: version, ...rest, ...(bodies && Object.keys(bodies).length ? { bodies } : {}), ...(trash?.length ? { trash } : {}), ...sign }
	}
	/**
	 * Takes in other tabs' saves from what they said of them, as reading the store after the last then would. Only where this tab has the very save the
	 * first was made over, and each next one the one before: with one it missed, one out of turn or another device's between them, the store is asked (false).
	 */
	const takeSaid = (all: (Partial<Said> | null)[]): boolean => {
		let state: SavedSource | null = null
		let last: Pick<Said, 'version'> & Pick<Stored, 'at' | 'by' | 'seen'> = confirmedAs
		for (const said of all) {
			if (!said?.part || !said.at || !said.by || !said.over || only || justSettings || unreadable) return false
			const { v, at, by, seen: had = {}, over, part, version: as } = said
			// This tab has it already, from the store.
			if ((seen[by] ?? 0) >= at) continue
			// (What's confirmed here is what the store has only where it reads back the same, and the app didn't change it in place.)
			if (v !== version || nothing || over.at !== last.at || over.by !== last.by || held?.of !== confirmed || !allReadsBack(held) || shares(held)) return false
			state = putPart(state ?? { ...confirmed, rows: confirmed.rows.slice(), bodies: { ...confirmed.bodies } }, part)
			if (state.rows.some((r) => !r)) return false
			last = { at, by, seen: had, version: as }
		}
		if (!state) return true
		const now = pack(state, { shipped, at: last.at!, by: last.by!, seen: last.seen! })
		const taken = takeIn(readSaved(now), now, last.version)
		if (held) held.readsBack = true
		return taken
	}
	/** A save of `state` got there. `said`: what it changed, for the other tabs. */
	const got = (state: SavedSource, at: number, whenSent: number, said?: Said | null) => {
		nothing = fresh = outdated = false
		confirmed = state
		confirmedAs = { at, by: me }
		loadedOver.clear()
		for (const [id, c] of rowsChanged) if (c.at <= whenSent) rowsChanged.delete(id)
		for (const k of ['fields', 'order', 'purged'] as const) if (changedAt[k] <= whenSent) changedAt[k] = 0
		if (state.settings) sentSettings = settingText(state.settings)
		laid = []
		leaving?.taken(still)
		leaving?.confirmed()
		if (!store || typeof BroadcastChannel === 'undefined') return
		const tell = channel ?? new BroadcastChannel(`parasol:${key}`)
		tell.postMessage(said ?? at)
		if (!channel) tell.close()
	}

	/** Runs `work` while no other tab of this browser saves this source. */
	const inTurn = async (work: () => Promise<void>) => {
		if (typeof navigator === 'undefined' || !navigator.locks) return work()
		let done!: Promise<void>
		await navigator.locks.request(`parasol:${key}`, () => {
			done = work()
			// One that's never answered doesn't keep the other tabs waiting for good.
			return Promise.race([done.catch(() => {}), new Promise((r) => setTimeout(r, 15_000))])
		})
		return done
	}
	/**
	 * A save goes by change events and by which rows are other objects, so what the app changed in place, with neither, isn't in it. After such a save
	 * everything is looked at for that: a little at a time once nothing was saved for a moment, and what's left of it before the page goes.
	 */
	let unlooked = false
	let look: { of: SavedSource; rows: readonly MemoryRow[]; steps: Generator<InPlace | undefined, void>; found: InPlace[] } | null = null
	let lookTimer: ReturnType<typeof setTimeout> | undefined
	/** What to look by where nothing is held: another tab's version, but the rows the source made something else of. */
	let lookBy: { held: Held; but: Set<string> } | null = null
	/** Goes on looking until `until`. True once it's done, with what was found counted as changed. `read`: a version read just now, which has the rows that are the same from the last. */
	const looked = (until = Infinity, read?: SavedSource): boolean => {
		if (!unlooked) return true
		if (look?.of !== confirmed) {
			const by = held?.of === confirmed ? { held, but: null } : lookBy?.held.of === confirmed ? lookBy : null
			// (Nothing is held while a save of everything is on its way: a page that goes then leaves what changed since it was read.)
			let was: Parameters<typeof changedInPlace>[1] | null = by ? by.held : going && !read ? { of: going, rows: going.rows } : null
			const now: SavedSource = { rows: source.data, bodies: source.bodies, trash: source.trash }
			// (With `only` there's little enough of it to read again.)
			if (only) {
				const of = storage && text !== null ? (JSON.parse(text) as Stored) : confirmed
				const had = new Set(of.rows.map((r) => r.id))
				now.rows = source.data.map((r) => ({ id: r.id, values: pick(r) }))
				now.trash = undefined
				const rows = [...of.rows, ...now.rows.flatMap((r) => (had.has(r.id) ? [] : [{ id: r.id, values: {} }]))]
				was = { of: { rows, bodies: of.bodies }, rows }
			}
			// Null: the next save goes through everything.
			if (!was) return !(unlooked = false)
			// Lists that are others than those saved are for the next save to go over, whenever that is.
			const [data, bodies] = only ? [keptSent?.data, keptSent?.bodies] : by ? [by.held.data, by.held.bodies] : [source.data, source.bodies]
			const here = source.data === data ? null : new Set(source.data)
			const other = new Set(here && was.rows.flatMap((r) => (only || !here.has(r) ? [r.id] : [])))
			look = {
				of: confirmed,
				rows: was.rows,
				found: [],
				steps: changedInPlace(now, was, (id, page) => {
					if (loadedOver.has(id)) return true
					const c = rowsChanged.get(id)
					return page ? source.bodies !== bodies || unread.has(id) || !!c?.body || !!c?.added : !!c || other.has(id) || !!by?.but?.has(id)
				}),
			}
		}
		for (let step = look.steps.next(); !step.done; step = look.steps.next()) {
			if (step.value) look.found.push(step.value)
			if (performance.now() >= until) return false
		}
		const { found, rows } = look
		look = lookBy = null
		unlooked = false
		if (!found.length) return true
		const at = changeTime(storedAt)
		/** What the app changed itself, a row's values or a list in them, and it as it was saved. */
		const were = new Map<unknown, unknown>()
		const here = new Set(source.data.map((r) => r.id))
		for (const one of found) {
			// (What isn't here any more, its page and the trash are in the save of everything: a page that goes mustn't leave that they were deleted.)
			if (one === 'trash') continue
			if (one.was) {
				const { values } = rows[one.at!]
				were.set(values, one.was.values)
				for (const f of one.fields) if (typeof values[f] === 'object' && values[f] !== null) were.set(values[f], one.was.values[f])
			}
			if ((!rowsChanged.has(one.row) && !here.has(one.row)) || (one.body && !Object.hasOwn(source.bodies, one.row))) continue
			touch(one.row, at, one.fields, { body: one.body })
			if (only) touched.add(one.row)
		}
		// The versions kept may have the same objects: there they're as they were saved again, for what's changed here to be told by.
		if (were.size)
			for (const s of new Set([confirmed, base.state, sent?.state, read]))
				s?.rows.forEach(({ id, values }, i) => {
					if (were.has(values)) s.rows[i] = { id, values: were.get(values) as MemoryRow['values'] }
					else if (Object.values(values).some((v) => were.has(v))) s.rows[i] = { id, values: Object.fromEntries(Object.entries(values).map(([f, v]) => [f, were.has(v) ? (were.get(v) as Value) : v])) }
				})
		keptChanges++
		goThroughAll()
		unsaved = true
		return true
	}
	let stopped = false
	const lookLater = (after = LOOK_AFTER) => {
		clearTimeout(lookTimer)
		if (!unlooked || stopped) return
		lookTimer = setTimeout(() => {
			// (A save to come plans it again.)
			if (unsaved || sending || unreadable) return
			if (!looked(performance.now() + LOOK_FOR)) lookLater(LOOK_AGAIN)
			else if (!unsaved) return
			else if (store) line.changed()
			else saveNow()
		}, after)
	}
	/** A save got there: `is` when it may have left something out. */
	const plan = (is: boolean) => {
		look = lookBy = null
		unlooked = is
		lookLater()
	}
	/** Looks at all that's left now: what's found is saved with what's unsaved. True where there's any. */
	const lookNow = (read?: SavedSource): boolean => {
		clearTimeout(lookTimer)
		// (A save to come leaves the same out, and so did one on its way.)
		if (source.raw && !justSettings && (held || !read) && (unsaved || sending)) {
			unlooked = true
			look = null
		}
		const before = everything
		looked(Infinity, read)
		return everything !== before
	}
	/** With `only`: counts the changes that can change what's saved, and what the last save had of them (and its lists: ones set from outside are news too). */
	let keptChanges = 1
	const keptNow = () => ({ changes: keptChanges, data: source.data, bodies: source.bodies })
	let keptSent: ReturnType<typeof keptNow> | null = null
	/** Whether a change only touched values that aren't saved. */
	const unkept = ({ changes, fields, order }: SourceChange) =>
		!!only && source.raw && !!changes?.length && !fields && !order && changes.every((c) => c.kind === 'update' && !c.body && !c.fields.some((f) => only.includes(f)))
	/** With `only`: true when a save would keep just what's kept already, and then it's done. */
	const sameKept = () => {
		if (!only || nothing || fresh || keptSent?.changes !== keptChanges || keptSent.data !== source.data || keptSent.bodies !== source.bodies) return false
		unsaved = false
		rowsChanged.clear()
		changedAt.fields = changedAt.order = changedAt.purged = 0
		leaving?.confirmed()
		plan(true)
		return true
	}
	/** What a save that wasn't made is told: `saveOver` found another one there. */
	const beaten = new Error('Something else was saved first.')
	/** `saveChanges` said so: what others saved is to be taken in before the next. */
	let behind = false
	/** Sends what's here to the store, again when someone else's save was first. */
	const toStore = async (): Promise<void> => {
		await removing
		const visit = cleared
		for (let tries = 1; visit === cleared; tries++) {
			try {
				return await sendNow()
			} catch (e) {
				// (After a few, the next one waits a while, as after any failure.)
				if (e !== beaten || tries === 5) throw e
				if (!behind) named = undefined
			}
		}
	}
	/** `saveChanges` failed last: what it was to go into may be gone. */
	let asks = false
	const sendNow = async (): Promise<void> => {
		const visit = cleared
		const changed = store!.saveChanges
		if (asks && changed && store!.version && !nothing && !fresh) {
			const as = await store!.version(key)
			if (visit !== cleared) return
			if (as === null) {
				nothing = true
				named = null
			}
		}
		// After a save of everything that had no answer, this tab doesn't know what its changes go over, and the store couldn't check: it's asked, once.
		if (changed && store!.version && named === undefined && !nothing && !fresh && !outdated) behind = true
		if (behind) {
			await catchUp(visit)
			if (visit !== cleared) return
			if (unreadable) throw blocked
			behind = false
		}
		/** The save there now, where that's the one confirmed. */
		let over: Said['over'] | null = null
		if (named !== undefined && store!.saveOver) {
			// The store itself sees to it that nothing else is written over.
			if (confirmedAs.at && confirmedAs.by) over = { at: confirmedAs.at, by: confirmedAs.by }
		} else if (!fresh && (nothing || outdated || !changed)) {
			// The version first: a save between the two only makes it too old.
			const as = store!.version ? await store!.version(key) : undefined
			const now = await store!.load(key)
			const take = (now: unknown): Said['over'] | null => {
				if (visit !== cleared) return null
				const read = readSaved(now)
				if (!takeIn(read, now, as)) throw blocked
				return 'stored' in read && read.stored.at && read.stored.by && read.stored.at === confirmedAs.at && read.stored.by === confirmedAs.by ? { at: read.stored.at, by: read.stored.by } : null
			}
			over = lazy ? await withPages(now, take) : take(now)
		}
		if (visit !== cleared) return
		if (sameKept()) return
		const first = nothing || outdated || !changed
		const part = nothing ? null : since()
		const was = held && part && apart(held)
		const at = first ? 0 : signed().at
		const send = async (all: SavedChange[]): Promise<unknown> => {
			// (A row put back whose page isn't read still has it in the store.)
			const changes = lazy ? all.map((c): SavedChange => (c.type === 'row' && isUnread(c.body) ? { type: 'row', id: c.id, values: c.values, unset: c.unset } : c)) : all
			if (!changes.length) return
			if (!store!.version) return void (await changed!.call(store, key, changes))
			const as = await changed!.call(store, key, changes, { at, by: me, ...(named == null ? {} : { over: named }) })
			if (named == null) return
			if (as !== null) return as
			behind = true
			throw beaten
		}
		if (was && part) {
			const now = readPart(part, true)
			if (!first)
				return deliver(
					at,
					() => send(changesIn(was, part, now)),
					() => confirmPart(was, part, now),
					null,
				)
			// All of it goes, but the pages nobody touched come from the copies held, not from the source again. What `was` has stays, until it's confirmed.
			const next = confirmPart({ ...was, own: false, rows: [...was.rows], places: new Map(was.places) }, part, now)
			const pages = next.of.bodies!
			const ids = Object.keys(source.bodies)
			if (ids.length === Object.keys(pages).length && ids.every((id) => Object.hasOwn(pages, id))) {
				const state = { rows: rowsNow(true), fields: copyOf(now.fields), bodies: copyPages(pages, ids), trash: copyOf(source.trash) }
				// (What the app changed in place goes along here without being told: then the others read it.)
				const told = over && !shares(held!) && sameValue(state.rows, next.of.rows) && sameValue(state.trash, next.of.trash ?? [])
				return deliverWhole(state, next, told ? partTold(was, part, now) : null, over)
			}
		}
		const state = whole(true)
		if (justSettings && settingText(state.settings) === sentSettings) return void (unsaved = false)
		if (only) kept = new Map(state.rows.map((r) => [r.id, r.values]))
		const next = hold(state) ?? { of: state }
		going = state
		// (Another copy: whatever the store does with it, what's compared against stays as it was.)
		if (first) return deliverWhole({ ...copyOf({ ...state, bodies: undefined }), bodies: copyPages(state.bodies ?? {}) }, next)
		const before = confirmed
		return deliver(
			at,
			() => send(copyOf(changesOf(before, state))),
			() => next,
			null,
		)
	}
	/** Takes in what others saved: what changed since the version this tab has, or all of it. False when a save of this tab went out meanwhile, to be asked again after it. */
	const catchUp = async (visit: number): Promise<boolean> => {
		const { version: ask, saveChanges, loadSince } = store!
		const [before, from] = [sends, named]
		const since = saveChanges && loadSince && from != null && !nothing && !outdated ? await loadSince.call(store, key, from) : null
		const as = since || !ask ? undefined : await ask.call(store, key)
		const now = since ? null : await store!.load(key)
		const take = (now: unknown): boolean => {
			if (visit !== cleared || unreadable) return true
			// It may be in the answer or not. (Without a version it's taken as it is.)
			if (ask && (sends !== before || named !== from)) return false
			// (With `saveChanges` and a version, all this tab saved is in there.)
			if (!since) takeIn(readSaved(now), now, as, !!ask && !!saveChanges && !nothing)
			else if (!since.changes.length) named = since.version
			else takeIn({ stored: { ...withChanges(confirmed, since.changes), v: version, seen } }, null, since.version, true)
			return true
		}
		return lazy && !since ? withPages(now, take) : take(now)
	}
	/** `state`: a copy for the store. `next`: what's held of it once it's there. */
	const deliverWhole = (state: SavedSource, next: Held | { of: SavedSource }, part?: Told | null, over?: Said['over'] | null) => {
		if (lazy) {
			const read = Object.entries(state.bodies ?? {}).filter(([, doc]) => !isUnread(doc))
			// Nothing is kept there any more, or it's to be forgotten: pages nobody read here go with it. Else saving all of it would take them away.
			if (read.length !== Object.keys(state.bodies ?? {}).length && !nothing && !fresh) throw new Error(`[@parasolui/views] “${key}” wasn’t saved: not all of its pages are read.`)
			state = { ...state, bodies: Object.fromEntries(read) }
		}
		const stored = pack(state)
		const { v, at, by, seen } = stored
		const before = named
		const as = { version: undefined as StoreVersion | null | undefined }
		const send = async () => {
			if (!store!.saveOver || before === undefined || fresh) return store!.save(key, stored)
			as.version = await store!.saveOver(key, stored, before)
			if (as.version === undefined) throw new Error(`[@parasolui/views] The store’s \`saveOver\` (key "${key}") answered with nothing. It has to give the new version, or null when it kept nothing.`)
			if (as.version === null) throw beaten
		}
		sent = { state: next.of, at }
		return deliver(at, send, () => next, as, part && over ? { v, at, by, seen, over, part } : null)
	}
	/** Hands a save to the store; once it's there, what it had is `confirmed`. `whole`: all of it was sent, and what the store named that. */
	const deliver = async (at: number, send: () => unknown, then: () => Held | { of: SavedSource }, whole: { version?: StoreVersion | null } | null, said?: Said | null): Promise<void> => {
		const visit = cleared
		const all = everything
		const kept = keptNow()
		let next: ReturnType<typeof then>
		let as: StoreVersion | undefined
		sentSettings = null
		unsaved = false
		sending = true
		sends++
		asks = false
		try {
			const answer = await send()
			if (typeof answer === 'string' || typeof answer === 'number') as = answer
			next = then()
			// Nobody else can have written over it.
			if (!whole) base = { state: next.of, at, by: me }
		} catch (e) {
			if (visit === cleared) unsaved = asks = true
			throw e
		} finally {
			sending = false
			going = null
		}
		if (visit !== cleared) return
		keptSent = kept
		if (whole) named = whole.version
		else if (as !== undefined) named = as
		got(next.of, at, at, said && whole ? { ...said, version: whole.version } : null)
		held = 'rows' in next && all === everything ? next : null
		plan(!!held?.own)
	}

	/** What localStorage holds, as this tab last read or wrote it. */
	let text: string | null = null
	/** Saves to localStorage, at once: a tab that closes next has it. */
	const toStorage = (): void => {
		const now = storage!.getItem(key)
		if (now !== text && !fresh) {
			text = now
			if (!takeIn(readText(now), now)) throw blocked
		}
		if (sameKept()) return
		/** Keeps it, then counts it as confirmed. */
		const keep = (next: string, then: () => { state: SavedSource; held: Held | null }) => {
			storage!.setItem(key, next)
			text = next
			unsaved = false
			const done = then()
			const { at } = sign
			// (Deep rows change in place: the version kept is read from the text, if it's asked for.)
			let read: SavedSource | undefined
			sent = source.raw ? { state: done.state, at } : { at, get state() { return (read ??= JSON.parse(next) as Stored) } }
			keptSent = keptNow()
			got(done.state, at, at)
			held = done.held
			plan(!!held?.own)
		}
		const was = held
		const part = since()
		if (was && part) heldText(was)
		let sign: ReturnType<typeof signed>
		if (was?.text && part) {
			const read = readPart(part)
			sign = signed()
			unsaved = true
			const next = textAgain(was.text, version, { rows: read.data, moves: part.moves, fields: read.fields, pages: part.pages, ids: () => Object.keys(source.bodies), trash: read.trash }, sign)
			if (next)
				return keep(next.text, () => {
					const held = confirmPart(was, part, read, next)
					return { state: held.of, held }
				})
		}
		const state = whole()
		if (justSettings && !nothing && settingText(state.settings) === sentSettings) return void (unsaved = false)
		if (only) kept = new Map(state.rows.map((r) => [r.id, r.values]))
		sign = signed()
		unsaved = true
		const next = inParts ? textOf(version, state, sign) : null
		keep(next?.text ?? JSON.stringify(pack(state, sign)), () => ({ state, held: hold(state, next) }))
	}

	/** What a save on its way will leave confirmed, which gets the pages read meanwhile too. */
	let going: SavedSource | null = null
	const reads = new Map<string, Promise<void>>()
	/**
	 * Reads a page the store has, once however often it's asked for. Whatever became known of it meanwhile (it was typed, another tab saved it) stays: an answer
	 * for one still unread is no older than what's here, since everything taken in whole after it was asked for came with it.
	 */
	const readPage = (id: string): Promise<void> => {
		pagesUsed.add(id)
		if (!unread.has(id)) return Promise.resolve()
		let read = reads.get(id)
		if (read) return read
		read = (async () => {
			try {
				const doc = (await store!.loadBody!(key, id)) ?? undefined
				if (!unread.has(id)) return
				for (const s of new Set([base.state, confirmed, sent?.state, going])) {
					if (!s?.bodies || !Object.hasOwn(s.bodies, id) || !isUnread(s.bodies[id])) continue
					if (doc === undefined) delete s.bodies[id]
					else setOwn(s.bodies, id, doc)
				}
				putPage(id, doc)
			} catch (e) {
				if (unread.has(id)) unread.set(id, errorText(e))
				throw e
			} finally {
				reads.delete(id)
			}
		})()
		reads.set(id, read)
		return read
	}
	/**
	 * Has `take` take in what the store handed over, with the pages needed here (and `more`) read, and every other one that didn't come marked as unread. Needed: what's
	 * written here and not saved yet, on screen, or of a row added here. Rejects where one can't be read, with nothing taken in: a page isn't deleted for not having come.
	 */
	const withPages = async <T>(from: unknown, take: (from: unknown) => T, more = (): string[] => []): Promise<T> => {
		if (from == null || parsed(from).v > version) return take(from)
		if (!isSaved(from)) throw new Error('What was saved has no rows, so its pages can’t be read.')
		const { bodies: had = {} } = from
		const there = new Set([...from.rows.map((r) => r.id), ...(from.trash ?? []).map((t) => t.row.id)])
		// An older version's go through `migrate` with the rest.
		const all = !(parsed(from).v >= version)
		const got = new Map<string, unknown>()
		for (;;) {
			const written = [...rowsChanged].filter(([, c]) => c.body || c.added).map(([id]) => id)
			const ask = [...new Set(all ? there : [...more(), ...pagesUsed, ...written])].filter((id) => there.has(id) && !Object.hasOwn(had, id) && !got.has(id)).slice(0, 50)
			// (Taken in at once then, before another is written in.)
			if (!ask.length) break
			await Promise.all(ask.map(async (id) => got.set(id, (await store!.loadBody!(key, id)) ?? null)))
		}
		const bodies: Record<string, unknown> = {}
		for (const id of new Set([...Object.keys(had), ...there])) {
			const doc = Object.hasOwn(had, id) ? had[id] : got.has(id) ? got.get(id) : UNREAD
			if (doc != null) setOwn(bodies, id, doc)
		}
		return take({ ...from, bodies })
	}
	if (lazy) {
		const own = source.body.bind(source)
		/** Whether a page is here. Asking starts it coming, as in a QuerySource; after a failure `loadBody` does. */
		const come = (id: string): boolean => {
			pagesUsed.add(id)
			// (One that is wakes nothing when another comes.)
			if (own(id) !== null || !unread.has(id)) return true
			if (unread.get(id) === null && !reads.has(id)) untrack(() => {
				void readPage(id).catch((): void => {})
			})
			return false
		}
		source.body = (id) => (come(id) ? own(id) : null)
		late.bodyLoaded = come
		late.bodyError = (id) => (come(id) ? null : (unread.get(id) ?? null))
		late.loadBody = (id) => readPage(id)
	}

	const line = new SaveLine({
		waiting: () => unsaved && !unreadable && !!(store || storage),
		send: () => (store ? inTurn(toStore) : toStorage()),
		saveAfter,
		// While it's being made, the app has nothing to act on yet: just after.
		onError: (e) => (made ? onError?.(e) : queueMicrotask(() => onError?.(e))),
	})
	let made = false
	/** Saves now. */
	const saveNow = (): void => {
		if (unreadable || !answered) return
		if (store) return line.now()
		if (!storage) return void (unsaved = false)
		try {
			toStorage()
			line.reset()
		} catch (e) {
			// Full or blocked: the change holds for this visit, and is tried again.
			unsaved = true
			line.fail(e)
			line.retry()
		}
	}

	/** Puts what's saved in place of the seed, with what closed tabs left and what was typed before it came laid over it. */
	const open = (from: unknown, read: Read, early: boolean): void => {
		const seed = base.state
		if ('why' in read) return void takeIn(read, from)
		const left = (leaving?.left() ?? []) as Change[]
		still = []
		let laidOver = false
		const lay = (over: Stored, changes: Change[]): Stored => {
			if (!changes.length) return over
			const { saved, lost } = layOver(over, changes, !!only)
			for (const l of lost) keepCopy(l.copy, l.change)
			laid.push(...changes.map((c) => c.at))
			laidOver ||= !sameValue({ ...saved, bodies: saved.bodies ?? {} }, { ...over, bodies: over.bodies ?? {} })
			return saved
		}
		const newer = left.filter((c) => (shapeOf(c) ?? Infinity) > version)
		still.push(...newer)
		const usable = left.filter((c) => !newer.includes(c))
		// What was left by the version that saved it goes in first, and is brought up to date with it.
		const v = 'stored' in read && typeof parsed(from).v === 'number' ? parsed(from).v : version
		const sameShape = usable.filter((c) => shapeOf(c) === v)
		let stored: Stored
		if ('none' in read) stored = lay({ ...seed, v: version }, sameShape)
		else {
			const was = read.stored
			base = { state: was, at: was.at ?? 0, by: was.by }
			seen = { ...was.seen, ...(was.by ? { [was.by]: was.at ?? 0 } : {}) }
			storedAt = base.at
			nothing = false
			outdated = isOutdated(from)
			stored = was
			if (sameShape.length && isSaved(from)) {
				const over = lay(parsed(from), sameShape)
				if (laidOver && v !== version) read = readSaved(over)
				if (laidOver) stored = v === version ? over : 'stored' in read ? read.stored : was
			}
		}
		// The rest is of a version in between: each is brought up to date by itself.
		const others: Change[] = []
		for (const c of usable) {
			const shape = shapeOf(c)!
			if (shape === v) continue
			if (shape === version) others.push(c)
			else {
				const row = (c.value as Left).row
				if (!row) {
					if (row === null) others.push(c)
					continue
				}
				const id = c.id.slice('row:'.length)
				const one = readSaved({ v: shape, rows: [{ id, values: row.values }], bodies: row.body ? { [id]: row.body } : {} })
				const made = 'stored' in one ? one.stored.rows[0] : undefined
				if (made) others.push({ ...c, value: { v: version, by: (c.value as Left).by, row: { values: made.values, body: 'body' in row ? ((one as { stored: Stored }).stored.bodies?.[id] ?? null) : undefined, added: row.added } } })
				else keepCopy({ of: id, why: 'older', value: { values: row.values, body: row.body ?? null } }, c)
			}
		}
		stored = lay(stored, others)
		if (still.length) laid = laid.filter((at) => !still.some((c) => c.at === at))
		confirmed = 'none' in read && nothing ? seed : base.state
		confirmedAs = { at: base.at, by: base.by }
		let next: SavedSource = stored
		// A property this version of the app added isn't in what an earlier one saved.
		if (!only && !justSettings && stored.fields) {
			const had = new Set([...stored.fields.map((f) => f.id), ...(parsed(from)?.shipped ?? [])])
			const added = (seed.fields ?? []).filter((f) => !had.has(f.id))
			if (added.length) next = { ...stored, fields: [...stored.fields, ...added] }
		}
		if (justSettings) sentSettings = settingText(confirmed.settings ?? {})
		if (!nothing || laidOver) {
			let mine: SavedSource | null = null
			if (early) {
				mine = whole()
				if (only) mine = { ...mine, rows: mine.rows.filter((r) => touched.has(r.id)) }
				const merged = mergeSaved(seed, mine, next)
				for (const l of merged.lost) keepCopy(l, undefined, seed)
				next = merged.saved
			}
			show(next, null)
			restored = true
			// So this visit's first save goes by it too.
			if (!mine && !laidOver && next === confirmed) held = holdLoaded(next)
		}
		if (laidOver) {
			unsaved = true
			touchAll(confirmed, stored)
		}
		if (!unsaved && !laid.some((at) => still.some((c) => c.at === at))) leaving?.taken(still)
	}

	// `rows` may be the app's own objects, changed in place later: what's compared against is a copy.
	const start = () => (base = { state: source.raw ? whole() : (structuredClone(whole()) as SavedSource), at: 0 })
	let changedEarly = false
	const fromStorage = (): void => {
		try {
			text = storage!.getItem(key)
		} catch (e) {
			takeIn({ why: 'store', error: e }, null)
			return
		}
		const now = readText(text)
		if ('why' in now) takeIn(now, text)
		else open(text === null ? null : JSON.parse(text), now, false)
	}
	start()
	confirmed = base.state
	// Before what's unsaved is kept, where the store is asked.
	const unlook =
		source.raw && !justSettings && typeof window !== 'undefined'
			? onPageLeave(() => {
					const before = unsaved
					lookNow()
					if (unsaved && !before && !store) saveNow()
				})
			: () => {}
	leaving = store ? keepUnsaved(key, notConfirmed, () => unsaved && saveNow()) : null
	if (storage) fromStorage()
	let opens: StoreVersion | null | undefined
	const opened = (from: unknown) => {
		open(from, readSaved(from), changedEarly)
		named = opens
	}
	const notOpened = (e: unknown) => {
		takeIn({ why: 'store', error: e }, null)
		console.error(`Couldn’t read “${key}”, so changes to it aren’t saved in this visit.`, e)
	}
	/** Rows whose page a closed tab left something of. */
	const leftPages = () => (leaving?.left() ?? []).flatMap((c) => ((c.value as Left | null)?.row?.body === undefined ? [] : [c.id.slice('row:'.length)]))
	const ready: Promise<void> = store
		? Promise.resolve()
				.then(() => (store.version ? Promise.resolve(store.version(key)).then((as) => ((opens = as), store.load(key))) : store.load(key)))
				.then((from) => (lazy ? withPages(from, opened, leftPages).catch(notOpened) : opened(from)), notOpened)
				.then(() => {
					answered = true
					if (unsaved) saveNow()
				})
		: Promise.resolve()

	const changed = (change: SourceChange) => {
		if (applying) return
		if (lazy && change.step === 'undo') keepUnread(change.changes)
		note(change)
		if (!unkept(change)) keptChanges++
		unsaved = true
		if (!answered) changedEarly = true
		else if (!store) saveNow()
		else if (!unreadable) line.changed()
	}

	// Another tab saved: take it in.
	let channel: BroadcastChannel | undefined
	let heard: ((e: StorageEvent) => void) | undefined
	if (store && typeof BroadcastChannel !== 'undefined') {
		channel = new BroadcastChannel(`parasol:${key}`)
		let asking = false
		let said: (Partial<Said> | null)[] = []
		channel.onmessage = async (e) => {
			said.push(e.data)
			// One that hasn't asked yet will get this save too.
			if (asking) return
			asking = true
			await ready
			await line.idle()
			asking = false
			const all = said
			said = []
			if (takeSaid(all)) return
			const visit = cleared
			try {
				while (!(await catchUp(visit))) await line.idle()
			} catch {
				// The next save asks again, and says so if it still can't.
			}
		}
	} else if (storage && options.storage === undefined && typeof window !== 'undefined') {
		heard = (e) => {
			if ((e.key !== key && e.key !== null) || unreadable) return
			const now = storage!.getItem(key)
			if (now === text) return
			text = now
			takeIn(readText(now), now)
		}
		window.addEventListener('storage', heard)
	}
	// Asks before the tab closes where what's typed can't be kept in this browser either.
	const unask = askBeforeLeaving(() => unsaved && (!!unreadable || !!storage))

	const flush = async () => {
		await ready
		if (unsaved && unreadable) throw blocked
		if (!storage && !store) return
		lookNow()
		if (unsaved) goThroughAll()
		await line.flush()
		if (unsaved && unreadable) throw blocked
	}
	const unsubscribe = source.subscribe(changed)
	made = true
	const forget = (again = false) => {
		cleared++
		uncopied.clear()
		unsaved = false
		unreadable = null
		raw = blocked = text = null
		settings = {}
		sentSettings = settingText({})
		rowsChanged.clear()
		changedAt.fields = changedAt.order = changedAt.purged = 0
		kept.clear()
		touched.clear()
		nothing = true
		outdated = false
		// A `store` takes a while to forget; localStorage has already.
		fresh = again || !!store
		sent = null
		seen = {}
		laid = []
		still = []
		start()
		confirmed = base.state
		confirmedAs = { at: 0 }
		named = undefined
		asks = false
		// (A save still on its way has what's forgotten: a page that goes now must leave nothing of it.)
		going = null
		loadedOver.clear()
		plan(false)
		goThroughAll()
		line.reset()
	}
	return {
		source,
		copies,
		get restored() {
			return restored
		},
		get error() {
			return line.error ?? (unreadable ? blocked : null)
		},
		get unreadable() {
			return unreadable
		},
		get raw() {
			return unreadable ? raw : null
		},
		get unsaved() {
			return unsaved || sending
		},
		ready,
		save() {
			lookNow()
			if (answered && !unreadable) unsaved = true
			keptChanges++
			goThroughAll()
			saveNow()
		},
		flush,
		startAgain() {
			if (!unreadable) return true
			if (unreadable === 'store' || !copies.keepIfRoom({ of: key, why: 'unreadable', value: raw })) return false
			forget(true)
			unsaved = true
			saveNow()
			return true
		},
		async clear() {
			forget()
			leaving?.clear()
			copies.discard()
			try {
				if (!store) return storage?.removeItem(key)
				// A save on its way would put it back.
				removing = line.idle().then(() => store.remove?.(key))
				await removing
			} catch (e) {
				line.fail(e)
			} finally {
				removing = Promise.resolve()
			}
		},
		stop() {
			unsubscribe()
			unask()
			unlook()
			lookNow()
			stopped = true
			if (heard) window.removeEventListener('storage', heard)
			if (unsaved || sending) leaving?.keep()
			leaving?.stop()
			if (unsaved) goThroughAll()
			line.stop()
			channel?.close()
			channel = undefined
		},
	}
}
