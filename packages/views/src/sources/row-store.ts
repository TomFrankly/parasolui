/**
 * A ready-made `store` for persistSource that keeps each row and each page under a key of its own
 * (`@parasolui/views/row-store`), in whatever your app has that keeps values by key: a table with two
 * columns, an object store in IndexedDB. A change then writes the rows it changed and no others, and another
 * tab or device reads only those.
 *
 *   const store = rowStore({ transact })
 *   const { source, ready } = persistSource(new MemorySource(FIELDS, []), { key: 'tasks', store })
 *
 * Plain TypeScript with no Svelte, so it can run beside the database: in an Electron app's main process, a worker, a server.
 *
 * What it keeps for `tasks`: `tasks/about` (its version, and what came with the first save), `tasks/fields`, `tasks/order` (every
 * row's id), `tasks/trash`, `tasks/row/<id>` (a row's values), `tasks/page/<id>` and `tasks/log/<number>` (which rows a save changed, for the last ones).
 */
import type { Field, Value } from '../core/model'
import type { TrashItem } from './memory.svelte'
import type { SourceStore, StoreVersion } from './persist.svelte'
import type { SavedChange, Stored } from './saved-source'

/** What a row store reads and writes with, while its `transact` runs. Values are plain JSON. Each may answer later. */
export type Entries = {
	/** What's under `key`; undefined or null when nothing is. */
	get(key: string): unknown
	/** Everything whose key starts with `prefix`, as `[key, value]`, in any order. */
	list(prefix: string): Iterable<readonly [string, unknown]> | Promise<Iterable<readonly [string, unknown]>>
	put(key: string, value: unknown): unknown
	delete(key: string): unknown
}

export type RowStoreOptions = {
	/**
	 * Runs `work` and answers with what it does. All it wrote is kept, or, when it throws, none of it, and nobody else (another tab, another process) writes
	 * in between: a transaction. It's called once at a time.
	 */
	transact<T>(work: (entries: Entries) => Promise<T>): Promise<T>
	/** Leaves the rows' pages out as a source opens, and reads each when it's opened (`loadBody`). A source with many long pages opens in the time its values take. */
	pagesWhenOpened?: boolean
}

/** A store with everything persistSource can use (`loadBody` only with `pagesWhenOpened`). */
export type RowStore = Required<Omit<SourceStore, 'loadBody'>> & Pick<SourceStore, 'loadBody'>

/** `from`: the oldest save `loadSince` can still go on from. */
type About = { life: string; save: number; from: number; at: number; by?: string; rest: Omit<Stored, 'rows' | 'fields' | 'bodies' | 'trash' | 'at' | 'by' | 'seen'> }
/** What a save changed, without the values: those are read when they're asked for. */
type Logged = { type: 'row'; id: string; fields: string[]; body?: true } | { type: 'remove'; id: string } | { type: 'fields' | 'order' | 'trash' }

/** How many saves can be gone on from, and how much one may change to be told thing by thing. */
const SAVES = 200
const CHANGES = 500

export function rowStore({ transact, pagesWhenOpened = false }: RowStoreOptions): RowStore {
	/** One at a time, whatever became of the one before. */
	let last: Promise<unknown> = Promise.resolve()
	const turn = <T>(work: (e: Entries) => Promise<T>): Promise<T> => {
		const now = last.then(() => transact(work))
		last = now.catch(() => {})
		return now
	}
	/** Where things of `key` are. (A key with a slash in it can't be taken for a part of another.) */
	const at = (key: string) => {
		const own = key.replace(/[%/]/g, (c) => (c === '%' ? '%25' : '%2F'))
		return { all: `${own}/`, about: `${own}/about`, fields: `${own}/fields`, order: `${own}/order`, trash: `${own}/trash`, rows: `${own}/row/`, pages: `${own}/page/`, log: `${own}/log/` }
	}
	const aboutOf = async (e: Entries, key: string) => ((await e.get(at(key).about)) ?? null) as About | null
	const nameOf = (a: About | null): StoreVersion | null => a && `${a.life}.${a.save}`

	/** Everything in place of what's there. */
	const replace = async (e: Entries, key: string, was: About | null, saved: unknown): Promise<About> => {
		const { rows, fields, bodies = {}, trash, at: when, by, seen: _, ...rest } = saved as Stored
		const to = at(key)
		const next = new Map<string, unknown>([[to.order, rows.map((r) => r.id)]])
		for (const r of rows) next.set(to.rows + r.id, r.values)
		for (const id of Object.keys(bodies)) next.set(to.pages + id, bodies[id])
		if (fields) next.set(to.fields, fields)
		if (trash) next.set(to.trash, trash)
		const save = (was?.save ?? 0) + 1
		const about: About = { life: was?.life ?? Math.random().toString(36).slice(2) + Date.now().toString(36), save, from: save, at: when ?? Date.now(), by, rest }
		next.set(to.about, about)
		for (const [k] of [...(await e.list(to.all))]) if (!next.has(k)) await e.delete(k)
		for (const [k, v] of next) await e.put(k, v)
		return about
	}

	const change = async (e: Entries, key: string, was: About, changes: readonly SavedChange[], when: number, by?: string): Promise<About> => {
		const to = at(key)
		const log: Logged[] = []
		/** Gone from the rows or the trash: its page is too, unless it's in the other. */
		const gone = new Set<string>()
		// (What a store handed over stays as it is: the save may still fail.)
		let { rest } = was
		for (const c of changes) {
			if (c.type === 'row') {
				const values = new Map(Object.entries(((await e.get(to.rows + c.id)) ?? {}) as Record<string, Value>))
				for (const [f, v] of Object.entries(c.values)) values.set(f, v)
				for (const f of c.unset) values.delete(f)
				await e.put(to.rows + c.id, Object.fromEntries(values))
				if (c.body != null) await e.put(to.pages + c.id, c.body)
				else if ('body' in c) await e.delete(to.pages + c.id)
				log.push({ type: 'row', id: c.id, fields: [...Object.keys(c.values), ...c.unset], ...('body' in c ? { body: true } : {}) })
			} else if (c.type === 'remove') {
				gone.add(c.id)
				await e.delete(to.rows + c.id)
				log.push(c)
			} else if (c.type === 'fields') {
				await e.put(to.fields, c.fields)
				log.push({ type: 'fields' })
			} else if (c.type === 'order') {
				await e.put(to.order, c.order)
				log.push({ type: 'order' })
			} else if (c.type === 'trash') {
				for (const t of ((await e.get(to.trash)) ?? []) as TrashItem[]) gone.add(t.row.id)
				await e.put(to.trash, c.trash)
				log.push({ type: 'trash' })
			} else rest = { ...rest, settings: c.settings }
		}
		if (gone.size) {
			for (const t of ((await e.get(to.trash)) ?? []) as TrashItem[]) gone.delete(t.row.id)
			for (const id of gone) {
				if ((await e.get(to.rows + id)) != null) continue
				await e.delete(to.pages + id)
				log.push({ type: 'row', id, fields: [], body: true })
			}
		}
		const save = was.save + 1
		// Much at once is quicker loaded whole than told; settings are all in `about`.
		const told = log.length <= CHANGES && !changes.some((c) => c.type === 'settings')
		if (told) await e.put(to.log + save, log)
		const from = told ? Math.max(was.from, save - SAVES) : save
		for (let n = Math.max(was.from + 1, from - SAVES); n <= from; n++) await e.delete(to.log + n)
		const now: About = { ...was, rest, save, from, at: Math.max(when, was.at), by }
		await e.put(to.about, now)
		return now
	}

	/** What was changed since `version`: the rows, and what's replaced whole. Null when the log can't tell any more. */
	const touchedSince = async (e: Entries, key: string, about: About, version: StoreVersion) => {
		const to = at(key)
		const dot = String(version).lastIndexOf('.')
		const from = Number(String(version).slice(dot + 1))
		if (String(version).slice(0, dot) !== about.life || !(from >= about.from) || from > about.save) return null
		type Touched = { fields: Set<string>; body?: boolean; gone?: boolean }
		const rows = new Map<string, Touched>()
		const whole = new Set<string>()
		for (let n = from + 1; n <= about.save; n++) {
			const log = (await e.get(to.log + n)) as Logged[] | null | undefined
			if (!log) return null
			for (const c of log) {
				if (c.type !== 'row' && c.type !== 'remove') {
					whole.add(c.type)
					continue
				}
				const t = rows.get(c.id) ?? { fields: new Set() }
				if (c.type === 'remove') t.gone = true
				else {
					for (const f of c.fields) t.fields.add(f)
					t.body ||= c.body
				}
				rows.set(c.id, t)
			}
		}
		return { rows, whole }
	}
	/** Whether someone changed since `over` what `changes` change too (the same value or page, or the list of rows, of properties or of the trash): one would take the other's place. */
	const clash = async (e: Entries, key: string, about: About, over: StoreVersion, changes: readonly SavedChange[]): Promise<boolean> => {
		const since = await touchedSince(e, key, about, over)
		if (!since) return true
		return changes.some((c) => {
			if (c.type !== 'row' && c.type !== 'remove') return c.type === 'settings' || since.whole.has(c.type)
			const t = since.rows.get(c.id)
			return !!t && (c.type === 'remove' || !!t.gone || ('body' in c && !!t.body) || [...Object.keys(c.values), ...c.unset].some((f) => t.fields.has(f)))
		})
	}

	/** What's there now of all that was changed. */
	const changesSince = async (e: Entries, key: string, about: About, version: StoreVersion): Promise<SavedChange[] | null> => {
		const to = at(key)
		const since = await touchedSince(e, key, about, version)
		if (!since) return null
		const { rows, whole } = since
		const out: SavedChange[] = []
		for (const [id, t] of rows) {
			const now = (await e.get(to.rows + id)) as Record<string, Value> | null | undefined
			const body = t.body || (t.gone && now) ? { body: (await e.get(to.pages + id)) ?? null } : {}
			// Its page may be in the trash with it, as it was last.
			if (!now && t.body) out.push({ type: 'row', id, values: {}, unset: [], ...body })
			if (t.gone || !now) out.push({ type: 'remove', id })
			if (!now) continue
			// One that was taken out and put back is told whole: whoever asks may have more of the one before.
			const values = Object.entries(now).filter(([f]) => t.gone || t.fields.has(f))
			out.push({ type: 'row', id, values: Object.fromEntries(values), unset: t.gone ? [] : [...t.fields].filter((f) => !Object.hasOwn(now, f)), ...body })
		}
		if (whole.has('fields')) out.push({ type: 'fields', fields: (await e.get(to.fields)) as Field[] })
		if (whole.has('order')) out.push({ type: 'order', order: (await e.get(to.order)) as string[] })
		if (whole.has('trash')) out.push({ type: 'trash', trash: (await e.get(to.trash)) as TrashItem[] })
		return out
	}

	return {
		version: (key) => turn(async (e) => nameOf(await aboutOf(e, key))),
		load: (key) =>
			turn(async (e) => {
				const about = await aboutOf(e, key)
				if (!about) return null
				const to = at(key)
				const byId = async (prefix: string) => new Map([...(await e.list(prefix))].map(([k, v]) => [k.slice(prefix.length), v]))
				const [values, pages, fields, order, trash] = [await byId(to.rows), pagesWhenOpened ? new Map() : await byId(to.pages), await e.get(to.fields), ((await e.get(to.order)) ?? []) as string[], await e.get(to.trash)]
				const ids = new Set([...order.filter((id) => values.has(id)), ...values.keys()])
				return {
					...about.rest,
					rows: [...ids].map((id) => ({ id, values: values.get(id) })),
					...(fields ? { fields } : {}),
					...(pages.size ? { bodies: Object.fromEntries(pages) } : {}),
					...(trash ? { trash } : {}),
					at: about.at,
					by: about.by,
				}
			}),
		...(pagesWhenOpened ? { loadBody: (key: string, row: string) => turn(async (e) => (await e.get(at(key).pages + row)) ?? null) } : {}),
		save: (key, saved) => turn(async (e): Promise<void> => void (await replace(e, key, await aboutOf(e, key), saved))),
		saveOver: (key, saved, version) =>
			turn(async (e) => {
				const was = await aboutOf(e, key)
				return nameOf(was) === version ? nameOf(await replace(e, key, was, saved)) : null
			}),
		saveChanges: (key, changes, by) =>
			turn(async (e) => {
				const was = await aboutOf(e, key)
				// Emptied since (someone signed out): a few changes to nothing aren't a source. persistSource saves the whole then.
				if (!was) throw new Error(`Nothing is saved under “${key}” any more.`)
				const over = by?.over
				const last = over === nameOf(was)
				if (over !== undefined && !last && (await clash(e, key, was, over, changes))) return null
				const now = await change(e, key, was, changes, by?.at ?? Date.now(), by?.by)
				// (Where someone else's came between, or may have, the tab hasn't got it all.)
				return last ? nameOf(now)! : undefined
			}),
		loadSince: (key, version) =>
			turn(async (e) => {
				const about = await aboutOf(e, key)
				const changes = about && (await changesSince(e, key, about, version))
				return changes && { changes, version: nameOf(about)! }
			}),
		remove: (key) =>
			turn(async (e) => {
				for (const [k] of [...(await e.list(at(key).all))]) await e.delete(k)
			}),
	}
}
