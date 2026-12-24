/** Markup mode's settings and what it keeps between visits (MarkupMode sets these up from its props). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureMarkup, followMarkup, markup, markupConfig, saveMarkup, setMarkup, withoutMark, type Mark } from './state.svelte'

afterEach(() => {
	localStorage.clear()
	configureMarkup({ storageKey: 'parasol-markup', app: '', fence: 'markup-marks' })
})

describe('configureMarkup', () => {
	it('keeps each app’s marks under its own key', () => {
		configureMarkup({ storageKey: 'atlas-markup', app: 'Atlas', fence: 'atlas-marks' })
		expect(markupConfig).toMatchObject({ app: 'Atlas', fence: 'atlas-marks' })
		setMarkup(true)
		expect(JSON.parse(localStorage.getItem('atlas-markup') ?? '{}').on).toBe(true)
		configureMarkup({ storageKey: 'other-markup' })
		expect(markup.on).toBe(false)
		configureMarkup({ storageKey: 'atlas-markup' })
		expect(markup.on).toBe(true)
	})

	it('leaves the source search on by default and can turn it off', () => {
		expect(markupConfig.find).toBe('/__markup/find')
		configureMarkup({ find: null })
		expect(markupConfig.find).toBeNull()
		configureMarkup({ find: '/__markup/find' })
	})
})

describe('duplicate marks', () => {
	const base = { usedFrom: [] as string[], created: '2026-01-01T00:00:00Z', element: 'p “One”', at: 'src/App.svelte:3:2' }
	const marks: Mark[] = [
		{ ...base, id: 'a', kind: 'duplicate', from: 'One', to: 'Two' },
		{ ...base, id: 'b', kind: 'duplicate', after: 'a', from: 'Two', to: 'Three' },
		{ ...base, id: 'c', kind: 'duplicate', after: 'b', from: 'Three', to: 'Four' },
		{ ...base, id: 'd', kind: 'note', note: 'Too long' },
	]

	it('removing a copy removes the copies made from it', () => {
		expect(withoutMark(marks, 'a').map((m) => m.id)).toEqual(['d'])
		expect(withoutMark(marks, 'b').map((m) => m.id)).toEqual(['a', 'd'])
		expect(withoutMark(marks, 'd').map((m) => m.id)).toEqual(['a', 'b', 'c'])
	})

	it('are kept with the other marks while markup is off', () => {
		configureMarkup({ storageKey: 'dup-markup' })
		markup.marks = marks
		saveMarkup()
		setMarkup(false)
		markup.marks = []
		configureMarkup({ storageKey: 'dup-markup' })
		expect(markup.marks.map((m) => [m.id, m.kind, m.after, m.to])).toEqual([
			['a', 'duplicate', undefined, 'Two'],
			['b', 'duplicate', 'a', 'Three'],
			['c', 'duplicate', 'b', 'Four'],
			['d', 'note', undefined, undefined],
		])
	})
})

describe('two windows on one queue', () => {
	const KEY = 'two-windows'
	const mark = (id: string, note: string, at = 0): Mark => ({ id, kind: 'note', note, usedFrom: [], element: 'p', at: null, created: `2026-01-01T00:00:0${at}Z` })
	const stored = () => JSON.parse(localStorage.getItem(KEY) ?? '{}')
	/** What the other window does: its own change to what's stored, which this one hasn't heard of. */
	const elsewhere = (change: (marks: Mark[]) => Mark[]) => localStorage.setItem(KEY, JSON.stringify({ ...stored(), marks: change(stored().marks) }))
	const notes = (marks: Mark[]) => marks.map((m) => `${m.id}: ${m.note}`)

	it('keeps what each one added, changed and removed', () => {
		configureMarkup({ storageKey: KEY })
		markup.marks = [mark('a', 'One', 1), mark('b', 'Two', 2), mark('c', 'Three', 3)]
		saveMarkup()
		elsewhere(([a, b]) => [{ ...a, note: 'One, there' }, b, mark('d', 'Four', 4)]) // changes a, removes c, adds d
		markup.marks = markup.marks.filter((m) => m.id !== 'b') // this one removes b
		markup.marks.push(mark('e', 'Five', 5))
		saveMarkup()
		expect(notes(stored().marks)).toEqual(['a: One, there', 'd: Four', 'e: Five'])
		expect(notes(markup.marks)).toEqual(notes(stored().marks))
	})

	it('keeps a mark changed here that was removed there, and its marks when the storage is cleared', () => {
		configureMarkup({ storageKey: KEY })
		markup.marks = [mark('a', 'One')]
		saveMarkup()
		elsewhere(() => [])
		markup.marks[0].note = 'One, longer'
		saveMarkup()
		localStorage.removeItem(KEY)
		saveMarkup()
		expect(notes(stored().marks)).toEqual(['a: One, longer'])
	})

	it('says when the browser wouldn’t keep it, until it does', () => {
		configureMarkup({ storageKey: KEY })
		const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('Full', 'QuotaExceededError')
		})
		markup.marks = [mark('a', 'One')]
		saveMarkup()
		expect(markup.unsaved).toBe(true)
		set.mockRestore()
		saveMarkup()
		expect([markup.unsaved, notes(stored().marks)]).toEqual([false, ['a: One']])
	})

	it('keeps a mark the browser wouldn’t when another window stores one of its own', () => {
		configureMarkup({ storageKey: KEY })
		markup.marks = [mark('a', 'One', 1)]
		saveMarkup()
		const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('Full', 'QuotaExceededError')
		})
		markup.marks.push(mark('b', 'Two', 2))
		saveMarkup()
		set.mockRestore()
		elsewhere((marks) => [...marks, mark('c', 'Three', 3)])
		saveMarkup()
		expect(notes(stored().marks)).toEqual(['a: One', 'b: Two', 'c: Three'])
		expect(notes(markup.marks)).toEqual(['a: One', 'b: Two', 'c: Three'])
	})
})

describe('what another window stored', () => {
	const note = (id: string, text: string, at = 0): Mark => ({ id, kind: 'note', note: text, element: 'p', at: null, usedFrom: [], created: `2026-01-01T00:00:0${at}Z` })
	const KEY = 'two-windows'
	const inStorage = () => JSON.parse(localStorage.getItem(KEY)!)
	/** Another window's change to what's stored, and the browser's word of it to this one. */
	const elsewhere = (change: (saved: { marks: Mark[]; settings: Record<string, unknown> }) => void, tell = false) => {
		const saved = inStorage()
		change(saved)
		localStorage.setItem(KEY, JSON.stringify(saved))
		if (tell) window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
	}
	const start = () => {
		configureMarkup({ storageKey: KEY })
		markup.marks = [note('a', 'One')]
		saveMarkup()
	}

	it('is kept beside what this one changes, told of it or not', () => {
		start()
		const stop = followMarkup()
		elsewhere((s) => s.marks.push(note('b', 'Theirs', 2)), true)
		expect(markup.marks.map((m) => m.id)).toEqual(['a', 'b'])
		markup.marks[0].note = 'Mine'
		// A change it isn't told of before it saves.
		elsewhere((s) => ((s.marks[1].note = 'Theirs again'), (s.settings.agent = 'one')))
		saveMarkup()
		expect(inStorage().marks.map((m: Mark) => m.note)).toEqual(['Mine', 'Theirs again'])
		expect(inStorage().settings).toEqual({ agent: 'one' })
		elsewhere((s) => s.marks.shift(), true)
		expect(markup.marks.map((m) => m.id)).toEqual(['b'])
		stop()
	})

	it('isn’t read back when it’s what this one wrote', () => {
		start()
		const parse = vi.spyOn(JSON, 'parse')
		for (const text of ['O', 'On', 'One']) {
			markup.marks[0].note = text
			saveMarkup()
		}
		const read = parse.mock.calls.filter(([words]) => String(words).includes('"marks"'))
		parse.mockRestore()
		expect(read).toEqual([])
		expect(inStorage().marks[0].note).toBe('One')
	})

	it('that can’t be read is written over, and a mark is still kept when it’s cleared', () => {
		start()
		for (const lost of ['{', null]) {
			if (lost === null) localStorage.removeItem(KEY)
			else localStorage.setItem(KEY, lost)
			markup.marks[0].note += '!'
			saveMarkup()
		}
		expect(inStorage().marks.map((m: Mark) => m.note)).toEqual(['One!!'])
	})
})
