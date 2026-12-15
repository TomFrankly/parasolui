/**
 * The notes' Tags property, as the data views have it: a one-property source over the notes (a
 * multi-choice field whose options are the store's tags) and its view model, so the Properties
 * pane edits a note's tags with the views' own property list, value editor and chip picker
 * (PageProperties). The store stays the record: an edit here is written back to it, and a change
 * there (a note added, Reset) loads the source again.
 */
import { MemorySource, ViewModel } from '@parasolui/views'
import { makeView, type Field } from '@parasolui/views/core'
import { store } from './store.svelte'

export const TAGS_FIELD = 'tags'

const fieldOf = (): Field => ({ id: TAGS_FIELD, name: 'Tags', type: 'multi', options: store.tags.map((t) => ({ id: t.id, label: t.label, ...(t.hue ? { hue: t.hue } : {}) })) })
const rowsOf = () => store.notes.map((n) => ({ id: n.id, values: { [TAGS_FIELD]: n.tags ?? [] } }))
/** What the source mirrors, to tell whether it needs loading again. */
const keyOf = () => JSON.stringify([store.tags.map((t) => [t.id, t.label, t.hue]), store.notes.map((n) => [n.id, n.tags])])

class NoteTags {
	readonly source = new MemorySource([fieldOf()], rowsOf())
	readonly vm: ViewModel
	#key = keyOf()

	constructor() {
		// Options are added by typing a name in the picker; their list isn't edited here.
		this.source.can = { ...this.source.can, editFields: false }
		this.vm = new ViewModel(this.source, makeView(this.source.fields))
		this.source.subscribe(() => this.#written())
	}

	get field(): Field {
		return this.source.fields[0]
	}

	/** Loads the store's notes and tags again, if they changed outside the source. */
	sync() {
		const key = keyOf()
		if (key === this.#key) return
		this.#key = key
		this.source.load(rowsOf(), [fieldOf()])
	}

	/** The source was edited (a tag picked, one added): the store takes it. */
	#written() {
		store.setTagOptions(this.field.options ?? [])
		for (const id of this.source.rows) {
			const value = this.source.cell(id, TAGS_FIELD).value
			store.setNoteTags(id, Array.isArray(value) ? (value as string[]) : [])
		}
		this.#key = keyOf()
	}

	/** Sets a note's tags by id. */
	set(note: string, ids: string[]) {
		this.source.write([{ row: note, field: TAGS_FIELD, value: ids }], 'Edit Tags')
	}

	/** Adds a new tag by name to a note, as typing it into the picker does. */
	add(note: string, name: string) {
		const labels = (store.notes.find((n) => n.id === note)?.tags ?? []).map((id) => store.tags.find((t) => t.id === id)?.label).filter(Boolean)
		this.source.writeText([{ row: note, field: TAGS_FIELD, text: [...labels, name].join(', ') }], 'Edit Tags')
	}
}

export const noteTags = new NoteTags()
