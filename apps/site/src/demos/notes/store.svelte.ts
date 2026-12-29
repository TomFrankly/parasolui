/**
 * The Notes demo's data: folders, notes (each with its page as the editor's JSON) and what's
 * selected. It starts from `seed.json` and is kept in this browser's localStorage under one key,
 * so edits survive a reload. README.md says how the shipped seed is written and replaced.
 *
 * The saved copy and the seed file have the same shape (`NotesData`), so Export writes a file that
 * can replace `seed.json` as it is.
 */
import type { IconValue } from '@parasolui/ui/icon-value'
import type { Hue } from '@parasolui/tokens/hues'
import seedFile from './seed.json'

/**
 * A folder. The fields after `name` came later and are optional, so saved data and seeds without
 * them load as they are: a folder with none is a plain top-level folder, closed.
 */
export type Folder = {
	id: string
	name: string
	/** Its icon, the kit's icon value: a set's icon (with its `color`, a hue), an emoji or an image. The folder icon when left out. */
	icon?: IconValue
	/** The folder it sits in; top level when left out. */
	parent?: string
	/** Its subfolders show in the sidebar. */
	open?: boolean
}
/** A tag: one of the Tags property's options, with the icon the sidebar shows it with. */
export type Tag = {
	id: string
	label: string
	/** Its chip's color. */
	hue?: Hue
	/** Its icon in the sidebar, the kit's icon value. The hash icon when left out. */
	icon?: IconValue
}
export type Note = {
	id: string
	folder: string
	title: string
	/** ISO times. */
	created: string
	edited: string
	/** Its tags, by id, in the order they were added. None when left out. */
	tags?: string[]
	bookmarked?: boolean
	/** Paper Mode, once it has been turned on or off for this note. */
	paper?: boolean
	/** The page: the editor's JSON, or null while it's empty. */
	doc: unknown
}
export type NotesData = {
	/** Raised on every Export. A shipped seed with a higher one replaces a visitor's saved copy (README). */
	version: number
	folders: Folder[]
	/** The Tags property's options. Saved data from before tags has none (load fills them in). */
	tags?: Tag[]
	notes: Note[]
	/** `tag`: the notes list shows that tag's notes, not the folder's. */
	selected: { folder: string | null; note: string | null; tag?: string | null }
}

/** The localStorage key the demo's state lives under. */
export const STORAGE_KEY = 'parasolui-site:notes-demo'

const SEED = seedFile as NotesData

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function isData(v: unknown): v is NotesData {
	const d = v as NotesData | null
	return !!d && typeof d.version === 'number' && Array.isArray(d.folders) && Array.isArray(d.notes) && typeof d.selected === 'object'
}

/**
 * The saved copy, unless the shipped seed is newer and newer seeds may win here: in a production
 * build, or with `?fresh` in the address. In development without it, the saved copy always wins,
 * so writing in progress is never replaced by a seed dropped into the repo.
 */
function load(): { data: NotesData; from: 'saved' | 'seed' } {
	let saved: unknown = null
	try {
		const raw = localStorage.getItem(STORAGE_KEY)
		saved = raw ? JSON.parse(raw) : null
	} catch {
		saved = null
	}
	if (!isData(saved)) return { data: clone(SEED), from: 'seed' }
	const seedWins = import.meta.env.PROD || new URLSearchParams(location.search).has('fresh')
	if (seedWins && SEED.version > saved.version) return { data: clone(SEED), from: 'seed' }
	return { data: withTags(saved), from: 'saved' }
}

/** Saved data from before tags: the seed's tags, on the seed's notes it still has. */
function withTags(d: NotesData): NotesData {
	if (d.tags) return d
	const seeded = new Map(SEED.notes.map((n) => [n.id, n.tags]))
	return { ...d, tags: clone(SEED.tags ?? []), notes: d.notes.map((n) => (seeded.get(n.id)?.length ? { ...n, tags: [...seeded.get(n.id)!] } : n)) }
}

/** A short random id. */
export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

class NotesStore {
	version = $state(0)
	folders = $state.raw<Folder[]>([])
	tags = $state.raw<Tag[]>([])
	notes = $state.raw<Note[]>([])
	folder = $state<string | null>(null)
	/** The tag whose notes the list shows, in place of the folder's. */
	tag = $state<string | null>(null)
	note = $state<string | null>(null)
	/** Bumped when the data is replaced as a whole (Reset, its Undo): open pages reload from it. */
	rev = $state(0)
	/** The last save failed (storage full): shown once, until a save works again. */
	saveError = $state<string | null>(null)

	constructor() {
		this.#take(load().data)
	}

	#take(d: NotesData) {
		this.version = d.version
		this.folders = d.folders
		this.tags = d.tags ?? []
		this.notes = d.notes
		this.folder = d.selected.folder
		this.tag = d.selected.tag ?? null
		this.note = d.selected.note
		this.rev++
	}

	/** Everything, in the seed file's shape. */
	snapshot(): NotesData {
		return { version: this.version, folders: this.folders, tags: this.tags, notes: this.notes, selected: { folder: this.folder, note: this.note, tag: this.tag } }
	}

	/** Writes the state to localStorage. Returns false when storage refused it (full). */
	save(): boolean {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()))
			this.saveError = null
			return true
		} catch (e) {
			this.saveError = e instanceof Error && e.name === 'QuotaExceededError' ? 'This browser’s storage is full: the last change isn’t saved. Export data to keep it.' : 'Couldn’t save in this browser.'
			return false
		}
	}

	/** Puts back the shipped sample data; returns what was there, for Undo. */
	reset(): NotesData {
		const before = clone(this.snapshot())
		try {
			localStorage.removeItem(STORAGE_KEY)
		} catch {
			// Nothing saved to remove.
		}
		this.#take(clone(SEED))
		return before
	}

	restore(d: NotesData) {
		this.#take(d)
	}

	/**
	 * The file Export downloads: the state as `seed.json`, its version one past both the saved copy's
	 * and the shipped seed's, so dropped into the repo it reaches visitors who saved an older one.
	 * The saved copy takes the same version, so it matches the file.
	 */
	exportFile(): string {
		this.version = Math.max(this.version, SEED.version) + 1
		this.save()
		return `${JSON.stringify(this.snapshot(), null, '\t')}\n`
	}

	/** Sets a note's bookmark or its Paper Mode. Neither counts as an edit, so the note keeps its date and place. */
	mark(id: string, change: Pick<Note, 'bookmarked' | 'paper'>) {
		this.notes = this.notes.map((n) => (n.id === id ? { ...n, ...change } : n))
	}

	// Folders

	notesIn(folder: string | null): Note[] {
		return this.notes.filter((n) => n.folder === folder).sort((a, b) => (a.edited < b.edited ? 1 : a.edited > b.edited ? -1 : 0))
	}

	/** The notes the list shows: the picked tag's, else the picked folder's. */
	shown(): Note[] {
		return this.tag ? this.tagged(this.tag) : this.notesIn(this.folder)
	}

	/** Picks a folder and its first (newest) note. */
	pickFolder(id: string | null) {
		if (id === this.folder && !this.tag) return
		this.tag = null
		this.folder = id
		this.note = this.notesIn(id)[0]?.id ?? null
	}

	/** The folders inside `id` (top level for null), in order. */
	foldersIn(id: string | null): Folder[] {
		return this.folders.filter((f) => (f.parent ?? null) === id)
	}

	/** The folder and every folder inside it, at any depth. */
	#within(id: string): Set<string> {
		const ids = new Set([id])
		for (let grew = true; grew; ) {
			grew = false
			for (const f of this.folders) if (f.parent && ids.has(f.parent) && !ids.has(f.id)) (ids.add(f.id), (grew = true))
		}
		return ids
	}

	/** The folders from the top down to `id`, itself last. */
	pathTo(id: string | null): Folder[] {
		const path: Folder[] = []
		for (let f = this.folders.find((x) => x.id === id); f && !path.includes(f); f = this.folders.find((x) => x.id === f!.parent)) path.unshift(f)
		return path
	}

	addFolder(name = 'New Folder', parent: string | null = null): Folder {
		const f: Folder = parent ? { id: newId('f'), name, parent } : { id: newId('f'), name }
		const list = this.folders.map((x) => (x.id === parent ? { ...x, open: true } : x))
		// After the parent's last folder (anywhere inside it), else at the end.
		const inside = parent ? this.#within(parent) : null
		const at = inside ? list.findLastIndex((x) => inside.has(x.id)) + 1 : list.length
		list.splice(at, 0, f)
		this.folders = list
		this.folder = f.id
		this.note = null
		return f
	}

	renameFolder(id: string, name: string) {
		this.folders = this.folders.map((f) => (f.id === id ? { ...f, name } : f))
	}

	/** A new icon, or none (back to the folder icon). */
	setIcon(id: string, icon: IconValue | null) {
		this.folders = this.folders.map((f) => {
			if (f.id !== id) return f
			const { icon: _, ...rest } = f
			return icon ? { ...rest, icon } : rest
		})
	}

	/** Shows or hides a folder's subfolders. */
	setOpen(id: string, open: boolean) {
		this.folders = this.folders.map((f) => (f.id === id && !!f.open !== open ? { ...f, open } : f))
	}

	/** Deletes a folder, the folders inside it and all their notes, as Apple Notes does; returns what Undo needs. */
	deleteFolder(id: string) {
		const ids = this.#within(id)
		const gone = this.folders.flatMap((f, at) => (ids.has(f.id) ? [{ f, at }] : []))
		const folder = gone[0].f
		const at = gone[0].at
		const notes = this.notes.filter((n) => ids.has(n.folder))
		const selected = { folder: this.folder, note: this.note }
		this.folders = this.folders.filter((f) => !ids.has(f.id))
		this.notes = this.notes.filter((n) => !ids.has(n.folder))
		if (this.folder && ids.has(this.folder)) this.pickFolder(folder.parent ?? this.folders[Math.min(at, this.folders.length - 1)]?.id ?? null)
		return {
			folder,
			count: notes.length,
			folders: gone.length - 1,
			undo: () => {
				const list = [...this.folders]
				for (const g of gone) list.splice(Math.min(g.at, list.length), 0, g.f)
				this.folders = list
				this.notes = [...this.notes, ...notes]
				this.folder = selected.folder
				this.note = selected.note
			},
		}
	}

	// Tags

	/** The notes with a tag, newest first. */
	tagged(tag: string): Note[] {
		return this.notes.filter((n) => n.tags?.includes(tag)).sort((a, b) => (a.edited < b.edited ? 1 : a.edited > b.edited ? -1 : 0))
	}

	/** Shows a tag's notes in the list, and its first (newest) note. */
	pickTag(id: string) {
		if (id === this.tag) return
		this.tag = id
		this.note = this.tagged(id)[0]?.id ?? null
	}

	/** A note's tags. Changing them leaves its date alone, so the list keeps its order. */
	setNoteTags(id: string, tags: string[]) {
		const n = this.notes.find((x) => x.id === id)
		if (!n || JSON.stringify(n.tags ?? []) === JSON.stringify(tags)) return
		this.notes = this.notes.map((x) => {
			if (x.id !== id) return x
			const { tags: _, ...rest } = x
			return tags.length ? { ...rest, tags } : rest
		})
	}

	/** The options as the Tags property now has them (one added by name, a color changed), keeping each one's icon. */
	setTagOptions(options: { id: string; label: string; hue?: Hue }[]) {
		const icons = new Map(this.tags.map((t) => [t.id, t.icon]))
		const next = options.map((o): Tag => {
			const icon = icons.get(o.id)
			return { id: o.id, label: o.label, ...(o.hue ? { hue: o.hue } : {}), ...(icon ? { icon } : {}) }
		})
		if (JSON.stringify(next) !== JSON.stringify(this.tags)) this.tags = next
	}

	/** A tag's new icon, or none (back to the hash). */
	setTagIcon(id: string, icon: IconValue | null) {
		this.tags = this.tags.map((t) => {
			if (t.id !== id) return t
			const { icon: _, ...rest } = t
			return icon ? { ...rest, icon } : rest
		})
	}

	// Notes

	/** A new note in the picked folder (with the picked tag, when the list shows one). */
	addNote(): Note | null {
		if (!this.folder) return null
		const now = new Date().toISOString()
		const n: Note = { id: newId('n'), folder: this.folder, title: '', created: now, edited: now, doc: null, ...(this.tag ? { tags: [this.tag] } : {}) }
		this.notes = [n, ...this.notes]
		this.note = n.id
		return n
	}

	#edit(id: string, change: Partial<Note>) {
		const now = new Date().toISOString()
		this.notes = this.notes.map((n) => (n.id === id ? { ...n, ...change, edited: now } : n))
	}

	setTitle(id: string, title: string) {
		const n = this.notes.find((x) => x.id === id)
		if (n && n.title !== title) this.#edit(id, { title })
	}

	/** The editor's new page. Unchanged pages (the editor hands one back as it closes) keep their date. */
	setDoc(id: string, doc: unknown) {
		const n = this.notes.find((x) => x.id === id)
		if (!n || JSON.stringify(n.doc ?? null) === JSON.stringify(doc ?? null)) return
		this.#edit(id, { doc })
	}

	moveNote(id: string, folder: string) {
		const n = this.notes.find((x) => x.id === id)
		if (!n || n.folder === folder) return
		this.notes = this.notes.map((x) => (x.id === id ? { ...x, folder } : x))
		if (this.note === id && !this.tag) this.note = this.notesIn(this.folder)[0]?.id ?? null
	}

	/** Moves several notes to a folder; returns what Undo needs. */
	moveNotes(ids: string[], folder: string) {
		const were = new Map(this.notes.filter((n) => ids.includes(n.id) && n.folder !== folder).map((n) => [n.id, n.folder]))
		const at = { folder: this.folder, note: this.note }
		const shown = this.shown()
		this.notes = this.notes.map((n) => (were.has(n.id) ? { ...n, folder } : n))
		if (this.note && were.has(this.note) && !this.tag) this.note = this.#after(shown, new Set(were.keys()))
		return {
			count: were.size,
			undo: () => {
				this.notes = this.notes.map((n) => (were.has(n.id) ? { ...n, folder: were.get(n.id)! } : n))
				if (!this.tag) this.folder = at.folder
				this.note = at.note
			},
		}
	}

	/** Deletes several notes; returns what Undo needs. */
	deleteNotes(ids: string[]) {
		const going = new Set(ids)
		const gone = this.notes.filter((n) => going.has(n.id))
		const at = { folder: this.folder, note: this.note }
		const shown = this.shown()
		this.notes = this.notes.filter((n) => !going.has(n.id))
		if (this.note && going.has(this.note)) this.note = this.#after(shown, going)
		return {
			count: gone.length,
			undo: () => {
				this.notes = [...this.notes, ...gone]
				if (!this.tag) this.folder = at.folder
				this.note = at.note
			},
		}
	}

	/** The note to open once some leave the list: the first left below the open one, else the last above it. */
	#after(shown: Note[], going: Set<string>): string | null {
		const at = shown.findIndex((n) => n.id === this.note)
		const left = (list: Note[]) => list.filter((n) => !going.has(n.id))
		return (left(shown.slice(at + 1))[0] ?? left(shown.slice(0, at)).at(-1))?.id ?? null
	}

	/** Deletes a note; returns what Undo needs. */
	deleteNote(id: string) {
		const shown = this.shown()
		const at = shown.findIndex((n) => n.id === id)
		const note = this.notes.find((n) => n.id === id)
		if (!note) return null
		const selected = this.note
		this.notes = this.notes.filter((n) => n.id !== id)
		if (this.note === id) {
			const rest = shown.filter((n) => n.id !== id)
			this.note = rest[Math.min(Math.max(at, 0), rest.length - 1)]?.id ?? null
		}
		return {
			note,
			undo: () => {
				this.notes = [...this.notes, note]
				if (!this.tag) this.folder = note.folder
				this.note = selected
			},
		}
	}
}

export const store = new NotesStore()

// Reading a page's JSON, for the list's snippet and the headings pane, without loading the editor.

type Json = { type?: string; attrs?: { level?: number }; content?: Json[]; text?: string }
const textOf = (b: Json): string => b.text ?? (b.content ?? []).map(textOf).join(b.type === 'doc' ? ' ' : '')
const blocksOf = (doc: unknown): Json[] => (doc as Json | null)?.content ?? []

/** The page's text, its blocks one after another, for the list's second line. */
export function snippet(doc: unknown, max = 140): string {
	let out = ''
	for (const b of blocksOf(doc)) {
		const t = textOf(b).trim()
		if (!t) continue
		out = out ? `${out} ${t}` : t
		if (out.length >= max) break
	}
	return out.slice(0, max)
}

/** The page's own headings (top-level blocks): their block index, level and text. */
export function headingsOf(doc: unknown): { at: number; level: number; text: string }[] {
	return blocksOf(doc).flatMap((b, at) => (b.type === 'heading' ? [{ at, level: Number(b.attrs?.level ?? 1), text: textOf(b) }] : []))
}

/** "3:41 PM" today, "Yesterday", the weekday within a week, else "Dec 2" (or "Dec 2, 2025" in another year). */
export function shortDate(iso: string, now = new Date()): string {
	const d = new Date(iso)
	const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
	const days = Math.round((day(now) - day(d)) / 86_400_000)
	if (days === 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
	if (days === 1) return 'Yesterday'
	if (days > 1 && days < 7) return d.toLocaleDateString('en-US', { weekday: 'long' })
	return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}
