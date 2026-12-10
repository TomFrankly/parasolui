/**
 * The Notes demo's data: folders, notes (each with its page as the editor's JSON) and what's
 * selected. It starts from `seed.json` and is kept in this browser's localStorage under one key,
 * so edits survive a reload. README.md says how the shipped seed is written and replaced.
 *
 * The saved copy and the seed file have the same shape (`NotesData`), so Export writes a file that
 * can replace `seed.json` as it is.
 */
import seedFile from './seed.json'

export type Folder = { id: string; name: string }
export type Note = {
	id: string
	folder: string
	title: string
	/** ISO times. */
	created: string
	edited: string
	/** The page: the editor's JSON, or null while it's empty. */
	doc: unknown
}
export type NotesData = {
	/** Raised on every Export. A shipped seed with a higher one replaces a visitor's saved copy (README). */
	version: number
	folders: Folder[]
	notes: Note[]
	selected: { folder: string | null; note: string | null }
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
	return { data: saved, from: 'saved' }
}

/** A short random id. */
export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

class NotesStore {
	version = $state(0)
	folders = $state.raw<Folder[]>([])
	notes = $state.raw<Note[]>([])
	folder = $state<string | null>(null)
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
		this.notes = d.notes
		this.folder = d.selected.folder
		this.note = d.selected.note
		this.rev++
	}

	/** Everything, in the seed file's shape. */
	snapshot(): NotesData {
		return { version: this.version, folders: this.folders, notes: this.notes, selected: { folder: this.folder, note: this.note } }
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

	// Folders

	notesIn(folder: string | null): Note[] {
		return this.notes.filter((n) => n.folder === folder).sort((a, b) => (a.edited < b.edited ? 1 : a.edited > b.edited ? -1 : 0))
	}

	/** Picks a folder and its first (newest) note. */
	pickFolder(id: string | null) {
		if (id === this.folder) return
		this.folder = id
		this.note = this.notesIn(id)[0]?.id ?? null
	}

	addFolder(name = 'New Folder'): Folder {
		const f = { id: newId('f'), name }
		this.folders = [...this.folders, f]
		this.folder = f.id
		this.note = null
		return f
	}

	renameFolder(id: string, name: string) {
		this.folders = this.folders.map((f) => (f.id === id ? { ...f, name } : f))
	}

	/** Deletes a folder and its notes; returns what Undo needs. */
	deleteFolder(id: string) {
		const at = this.folders.findIndex((f) => f.id === id)
		const folder = this.folders[at]
		const notes = this.notes.filter((n) => n.folder === id)
		const selected = { folder: this.folder, note: this.note }
		this.folders = this.folders.filter((f) => f.id !== id)
		this.notes = this.notes.filter((n) => n.folder !== id)
		if (this.folder === id) this.pickFolder(this.folders[Math.min(at, this.folders.length - 1)]?.id ?? null)
		return {
			folder,
			count: notes.length,
			undo: () => {
				const list = [...this.folders]
				list.splice(at, 0, folder)
				this.folders = list
				this.notes = [...this.notes, ...notes]
				this.folder = selected.folder
				this.note = selected.note
			},
		}
	}

	// Notes

	addNote(): Note | null {
		if (!this.folder) return null
		const now = new Date().toISOString()
		const n: Note = { id: newId('n'), folder: this.folder, title: '', created: now, edited: now, doc: null }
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
		if (this.note === id) this.note = this.notesIn(this.folder)[0]?.id ?? null
	}

	/** Deletes a note; returns what Undo needs. */
	deleteNote(id: string) {
		const shown = this.notesIn(this.folder)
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
				this.folder = note.folder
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
