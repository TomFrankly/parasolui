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
 * `version` is the shape of what's saved. Saved data of another version goes to `migrate(saved,
 * from)`, which returns it in this version's shape, or null to start from the seed (no `migrate`:
 * start from the seed). Data saved before there was a version (or by other code) comes as `from` 0.
 *
 * Storage that's missing, blocked or throws (a private window, a full quota, bad JSON) never
 * breaks the source: it starts from the seed, keeps working in memory, and `error` says why.
 *
 * `store` keeps it somewhere else instead: a file or a database through your app's own code (an
 * Electron app's main process over IPC, a server). It answers later, so the source shows the seed
 * until `ready`; an edit made before then wins over what the store had. Saves wait for a quiet
 * moment (`saveAfter`), so typing in a page doesn't send every key. With nothing saved yet, `load`
 * answers null: one that throws or rejects means the data couldn't be read, so nothing is saved for
 * the rest of the visit (a save would put the seed over it). `error` is set then: after `ready`, show
 * that rather than the seed, which looks like an empty app.
 *
 *   const { source, ready } = persistSource(new MemorySource(FIELDS, []), {
 *   	key: 'tasks',
 *   	store: { load: (key) => window.api.load(key), save: (key, saved) => window.api.save(key, saved) },
 *   })
 *
 * A tab closed in that quiet moment, or before the store answered, loses nothing: as the page leaves, the
 * changes the store hasn't confirmed also go to localStorage (`@parasolui/ui/unsaved`), and the next
 * visit lays them over what the store has, unless the store was saved again since. Only what changed
 * is kept there (the rows and pages touched), never the whole source.
 *
 * Before the page goes away on purpose (a reload into a new version), `await flush()`: it sends what
 * is still waiting for that quiet moment and settles once the store has it.
 */
import { changeTime, keepUnsaved, type Change, type KeptUnsaved } from '@parasolui/ui/unsaved'
import type { Field, SourceChange, Value } from '../core/model'
import type { MemoryRow, MemorySource } from './memory.svelte'
import { changedSettings, settingText, withSettings, type SavedSettings, type SkipSetting } from './field-settings'

/** What's saved: `fields` only when every field is saved (no `only`); with `only: 'settings'`, `settings` and no rows. */
export type SavedSource = { fields?: Field[]; rows: MemoryRow[]; bodies?: Record<string, unknown>; settings?: SavedSettings }

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Where `store` keeps a source: your app's own code, which may answer later. `saved` is plain JSON. */
export type SourceStore = {
	/** What was saved under `key`, or null when there's nothing yet. Throws or rejects only when it can't be read: nothing is saved over it then. */
	load(key: string): Promise<unknown> | unknown
	/** Keeps `saved` under `key`. */
	save(key: string, saved: unknown): Promise<void> | void
	/** Forgets what's under `key` (for `clear`). */
	remove?(key: string): Promise<void> | void
}

export type PersistOptions = {
	/** The storage key. Give it the app's prefix (`pokedex:journal`). */
	key: string
	/** The shape of what's saved; bump it when that changes. Defaults to 1. */
	version?: number
	/** Turns saved data of version `from` (0: saved without a version) into this version's shape; null drops it. */
	migrate?: (saved: unknown, from: number) => SavedSource | null
	/** Save only these fields' values, over the seed's rows (by id), or only the properties' `'settings'`, over the source's fields. Missing: save everything. */
	only?: string[] | 'settings'
	/** With `only: 'settings'`: true for a setting the app keeps itself (options that are its own table's rows), which is neither saved nor restored. */
	skip?: SkipSetting
	/** Where to keep it; defaults to localStorage. null keeps nothing. */
	storage?: StorageLike | null
	/** Keep it in your app's own store instead of `storage` (a file, SQLite over IPC, a server). */
	store?: SourceStore
	/** With `store`: how long (ms) after the last change it's sent. 300 unless given. */
	saveAfter?: number
	/** Called when `store` can't be read (nothing is saved then), and when saving starts failing (again if it fails after working once more). */
	onError?: (error: unknown) => void
}

export type PersistedSource<S extends MemorySource> = {
	source: S
	/** Whether saved data replaced the seed. */
	readonly restored: boolean
	/** Settles once saved data is back (at once without `store`), or couldn't be read: check `error` before drawing the app. */
	ready: Promise<void>
	/** The last failure to read or save, or null while storage works. */
	readonly error: unknown
	/** Saves now (each change already does). */
	save(): void
	/**
	 * Sends any change that hasn't been saved and settles once it's kept: with `store`, when the store
	 * has it. Nothing to save settles at once. Rejects with the store's error when the save fails, after
	 * `error` and `onError` have it; the change stays here, and calling it again tries again. A change
	 * made after `store` couldn't be read is never sent: it rejects with that error.
	 */
	flush(): Promise<void>
	/** Forgets what's saved; the source keeps its data, and the next change saves again. */
	clear(): void
	/** Stops saving. */
	stop(): void
}

/** `at`: when it was saved, in a `store`: what a closed tab left is laid over it only where it's later. */
type Stored = SavedSource & { v: number; at?: number }

/** A change the store hadn't confirmed as the page left, in the shape of version `v`. By id: `row:<id>`, `fields`, `order`, `settings`. */
type Left = { v: number; row?: { values: Record<string, Value>; body?: unknown; added?: boolean } | null; fields?: Field[]; order?: string[]; settings?: SavedSettings }

/** `stored` with the changes made after it was saved laid over it, or null when there are none. `anyRow`: rows it doesn't have are taken too (`only`'s values). */
function layOver(stored: Stored, left: Change[], anyRow: boolean): Stored | null {
	const newer = (left as Change<Left>[]).filter((c) => c.at > (stored.at ?? 0) && c.value?.v === stored.v)
	if (!newer.length) return null
	const out: Stored = { ...stored, bodies: { ...stored.bodies } }
	const rows = new Map(stored.rows.map((r) => [r.id, r]))
	let order: string[] | undefined
	for (const { id, value } of newer) {
		if (value!.fields) out.fields = value!.fields
		if (value!.settings) out.settings = value!.settings
		if (value!.order) order = value!.order
		if (value!.row === undefined) continue
		const row = id.slice('row:'.length)
		if (value!.row === null) {
			rows.delete(row)
			delete out.bodies![row]
			// A row that isn't there any more was deleted elsewhere: an edit to it doesn't bring it back.
		} else if (rows.has(row) || value!.row.added || anyRow) {
			rows.set(row, { id: row, values: value!.row.values })
			if (value!.row.body) out.bodies![row] = value!.row.body
			else if (value!.row.body === null) delete out.bodies![row]
		}
	}
	if (order) {
		const place = new Map(order.map((id, i) => [id, i]))
		out.rows = [...rows.values()].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0)
	} else out.rows = [...rows.values()]
	return out
}

const isSaved = (v: unknown): v is SavedSource => !!v && typeof v === 'object' && Array.isArray((v as SavedSource).rows)

export function persistSource<S extends MemorySource>(source: S, options: PersistOptions): PersistedSource<S> {
	const { key, version = 1, migrate, skip, onError, store, saveAfter = 300 } = options
	const justSettings = options.only === 'settings'
	const only = Array.isArray(options.only) ? options.only : undefined
	let error: unknown = null
	let restored = false
	let failing = false
	let storage: StorageLike | null = null
	try {
		// Reading localStorage itself throws where the browser blocks it.
		storage = store ? null : options.storage === undefined ? (globalThis.localStorage ?? null) : options.storage
	} catch (e) {
		error = e
	}

	const read = (): SavedSource | null => {
		const raw = storage?.getItem(key)
		return raw == null ? null : shaped(JSON.parse(raw))
	}
	/** Saved data in this version's shape, or null. */
	const shaped = (parsed: unknown): SavedSource | null => {
		if (parsed == null) return null
		const from = parsed && typeof parsed === 'object' && typeof (parsed as Stored).v === 'number' ? (parsed as Stored).v : 0
		const saved = from === version ? parsed : migrate ? migrate(parsed, from) : null
		return isSaved(saved) && !!saved.settings === justSettings ? saved : null
	}

	// With `only`: the saved values by row id. Rows that arrive later (a fetch that lands after this
	// call, `source.load(rows)`) get them too, and a row not loaded yet keeps its saved values, so a
	// save before the fetch lands never drops them.
	const kept = new Map<string, Record<string, Value>>()
	if (only) {
		const load = source.load.bind(source)
		source.load = (rows: MemoryRow[], fields?: Field[]) =>
			load(
				rows.map((r) => {
					const got = kept.get(r.id)
					if (!got) return r
					const values = { ...r.values }
					for (const f of only) if (Object.hasOwn(got, f)) values[f] = got[f]
					return { id: r.id, values }
				}),
				fields,
			)
	}

	// With `only: 'settings'`: the fields as the app gives them, what's saved over them, and that as
	// it was last sent, so an edited row (which changes no setting) sends nothing.
	const fieldsNow = () => $state.snapshot(source.fields) as Field[]
	let shipped = justSettings ? fieldsNow() : []
	let settings: SavedSettings = {}
	let sent: string | null = settingText({})
	/** What's changed now, with what was kept for properties that aren't there. */
	const settingsNow = (): SavedSettings => {
		const now = fieldsNow()
		const gone = Object.entries(settings).filter(([id]) => !now.some((f) => f.id === id))
		return { ...changedSettings(shipped, now, skip), ...Object.fromEntries(gone) }
	}
	const loadSource = source.load.bind(source)
	if (justSettings) {
		// New fields from the app are its new defaults: what's changed goes over them.
		source.load = (rows: MemoryRow[], fields?: Field[]) => {
			if (!fields) return loadSource(rows)
			settings = settingsNow()
			shipped = $state.snapshot(fields) as Field[]
			loadSource(rows, withSettings(shipped, settings, skip))
		}
	}

	/** Puts saved data in place of the seed. */
	const apply = (saved: SavedSource) => {
		if (justSettings) {
			sent = settingText(saved.settings)
			// A setting changed here before the store answered stays; the others are as saved.
			const early = settingsNow()
			settings = { ...saved.settings }
			for (const [id, set] of Object.entries(early)) settings[id] = { ...settings[id], ...set }
			loadSource($state.snapshot(source.data) as MemoryRow[], withSettings(fieldsNow(), settings, skip))
			restored = true
			return
		} else if (only) {
			for (const r of saved.rows) kept.set(r.id, r.values)
			source.load($state.snapshot(source.data) as MemoryRow[])
		} else source.load(saved.rows, saved.fields)
		if (saved.bodies) source.bodies = saved.bodies
		restored = true
	}
	try {
		const saved = read()
		if (saved) apply(saved)
	} catch (e) {
		// Unreadable: start from the seed. The next save writes over it.
		error = e
	}

	/** With `store`: keeps what it hasn't confirmed as the page leaves. */
	let leaving: KeptUnsaved | null = null
	/** With `store`: what changed here since the store last confirmed a save, and when. */
	const rowsChanged = new Map<string, { at: number; body?: boolean; added?: boolean }>()
	const changedAt = { fields: 0, order: 0 }
	let keptSettings = settingText({})
	/** The time of what's in the store, so a save is always later than it. */
	let storedAt = 0
	const note = ({ changes = [], fields, order, outside }: SourceChange) => {
		// With `only`, rows that load bring no change of the person's.
		if (justSettings || (only && outside)) return
		const at = changeTime(storedAt)
		for (const c of changes) {
			const was = rowsChanged.get(c.row)
			rowsChanged.set(c.row, { at, body: c.body || was?.body, added: c.kind === 'add' || was?.added })
			// Its place, and the fields for the next number of an ID property.
			if (c.kind === 'add') changedAt.order = changedAt.fields = at
		}
		if (fields) changedAt.fields = at
		if (order) changedAt.order = at
	}
	const notConfirmed = (): Change<Left>[] => {
		// Before the store answered (or when it couldn't be read) the rows here are the seed's, which must never go over its own.
		if (!answered || unread) return []
		if (justSettings) {
			const now = settingsNow()
			return settingText(now) === keptSettings ? [] : [{ id: 'settings', value: { v: version, settings: now }, at: changeTime(storedAt) }]
		}
		if (!rowsChanged.size && !changedAt.fields && !changedAt.order) return []
		const rows = new Map(source.data.map((r) => [r.id, r]))
		const out: Change<Left>[] = [...rowsChanged].map(([id, c]) => {
			const r = rows.get(id)
			const values = r && (only ? pick(r) : r.values)
			return { id: `row:${id}`, at: c.at, value: { v: version, row: values ? { values, ...(c.body || c.added ? { body: source.bodies[id] ?? null } : {}), ...(c.added ? { added: true } : {}) } : null } }
		})
		if (only) return out
		if (changedAt.fields) out.push({ id: 'fields', at: changedAt.fields, value: { v: version, fields: source.fields } })
		if (changedAt.order) out.push({ id: 'order', at: changedAt.order, value: { v: version, order: [...rows.keys()] } })
		return out
	}
	const confirmed = (saved: Stored) => {
		const at = saved.at!
		for (const [id, c] of rowsChanged) if (c.at <= at) rowsChanged.delete(id)
		if (changedAt.fields <= at) changedAt.fields = 0
		if (changedAt.order <= at) changedAt.order = 0
		if (saved.settings) keptSettings = settingText(saved.settings)
		leaving?.taken()
		leaving?.confirmed()
	}

	/** Something changed here that no save has taken yet, or whose save failed. */
	let unsaved = false
	/** The last save sent, settling as it does. */
	let sending: Promise<void> = Promise.resolve()

	const failed = (e: unknown) => {
		// Full or blocked: the change holds for this visit only.
		if (!failing) onError?.(e)
		failing = true
		error = e
		sent = null
	}
	const worked = () => {
		error = null
		failing = false
	}

	/** With `store`: whether it has answered, and whether something changed here before it did. */
	let answered = !store
	let changedEarly = false
	let applying = false
	/** `store` couldn't be read: what it has is unknown, so nothing is saved over it. `clear` says to start again. */
	let unread = false
	let timer: ReturnType<typeof setTimeout> | undefined
	/** Whether changes a closed tab left were laid over what the store had. */
	let laid = false
	const ready: Promise<void> = store
		? Promise.resolve()
				.then(() => store.load(key))
				.then(
					(raw) => {
						const from: Stored = raw && typeof raw === 'object' ? (raw as Stored) : { v: version, rows: justSettings || only ? [] : ($state.snapshot(source.data) as MemoryRow[]), ...(justSettings ? { settings: {} } : only ? {} : { fields: $state.snapshot(source.fields) as Field[], bodies: $state.snapshot(source.bodies) as Record<string, unknown> }) }
						storedAt = from.at ?? 0
						const over = !Array.isArray(from.rows) || (changedEarly && !justSettings) ? null : layOver(from, leaving!.left(), !!only)
						laid = !!over
						const saved = shaped(over ?? raw)
						if (justSettings && saved) keptSettings = settingText((raw as Stored | null)?.settings ?? {})
						// An edit made while the store was answering wins: it's saved over what the store had.
						if (saved && (justSettings || !changedEarly)) {
							applying = true
							try {
								apply(saved)
							} finally {
								applying = false
							}
						}
					},
					(e) => {
						unread = true
						failed(e)
						console.error(`Couldn’t read “${key}”, so changes to it aren’t saved in this visit.`, e)
					},
				)
				.then(() => {
					answered = true
					if (changedEarly || laid) {
						// Nothing sent yet, however it looks: the store hasn't got what was laid over it.
						if (laid) sent = null
						save()
					} else if (!unread) leaving?.taken()
				})
		: Promise.resolve()

	const changed = (change: SourceChange) => {
		if (applying) return
		if (store) note(change)
		unsaved = true
		if (!answered) {
			changedEarly = true
			return
		}
		if (!store) return save()
		clearTimeout(timer)
		timer = setTimeout(save, saveAfter)
	}

	/** With `only`: a row's values that are saved. */
	const pick = (r: MemoryRow) => Object.fromEntries(only!.filter((f) => Object.hasOwn(r.values, f)).map((f) => [f, r.values[f]]))
	const save = () => {
		clearTimeout(timer)
		if (unread || (!storage && !(store && answered))) return
		unsaved = false
		if (justSettings) {
			settings = settingsNow()
			const text = settingText(settings)
			if (text === sent) return
			sent = text
			return send({ v: version, rows: [], settings })
		}
		const data = $state.snapshot(source.data)
		let rows = data
		if (only) {
			for (const r of data) {
				const values = pick(r)
				if (Object.keys(values).length) kept.set(r.id, values)
				else kept.delete(r.id)
			}
			rows = [...kept].map(([id, values]) => ({ id, values }))
		}
		const bodies = $state.snapshot(source.bodies) as Record<string, unknown>
		const stored: Stored = { v: version, rows, ...(only ? {} : { fields: $state.snapshot(source.fields) as Field[] }), ...(Object.keys(bodies).length ? { bodies } : {}) }
		send(stored)
	}
	const send = (stored: Stored) => {
		if (store) {
			stored.at = storedAt = changeTime(storedAt)
			const one: Promise<void> = Promise.resolve()
				.then(() => store.save(key, stored))
				.then(() => (worked(), confirmed(stored)), (e) => {
					failed(e)
					// A later save carries this one's changes; without one, they're still to be sent.
					if (one === sending) unsaved = true
					throw e
				})
			sending = one
		} else {
			try {
				storage!.setItem(key, JSON.stringify(stored))
				worked()
				sending = Promise.resolve()
			} catch (e) {
				failed(e)
				unsaved = true
				sending = Promise.reject(e)
			}
		}
		sending.catch(() => {}) // `error` and `onError` have it; only `flush` hands it on
	}
	const flush = async () => {
		await ready
		let last: Promise<void> | undefined
		// Again for a change made while the store was at it.
		while (unsaved || last !== sending) {
			if (unsaved && unread) throw error
			if (unsaved) save()
			if (!storage && !store) return
			last = sending
			await last
		}
	}

	const unsubscribe = source.subscribe(changed)
	leaving = store ? keepUnsaved(key, notConfirmed, () => unsaved && save()) : null
	const stop = () => {
		leaving?.stop()
		clearTimeout(timer)
		unsaved = false
		unsubscribe()
	}
	return {
		source,
		get restored() {
			return restored
		},
		get error() {
			return error
		},
		ready,
		save,
		flush,
		clear() {
			clearTimeout(timer)
			unsaved = false
			unread = false
			settings = {}
			sent = null
			rowsChanged.clear()
			changedAt.fields = changedAt.order = 0
			leaving?.clear()
			if (store) {
				Promise.resolve()
					.then(() => store.remove?.(key))
					.catch((e) => (error = e))
				return
			}
			try {
				storage?.removeItem(key)
			} catch (e) {
				error = e
			}
		},
		stop,
	}
}
