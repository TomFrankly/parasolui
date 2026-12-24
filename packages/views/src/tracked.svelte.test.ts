import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ViewHost from './ViewHost.svelte'
import { makeView } from './core'
import type { Abilities, CellData, DataSource, Edit, Field, SourceChange, Value } from './core/model'
import { loadAll } from './load-all'
import { MemorySource } from './sources/memory.svelte'
import { tracked } from './tracked.svelte'

beforeAll(loadAll)
afterEach(cleanup)

/** A source over plain data, as a store over JSON files would be: no Svelte state in it. */
class PlainSource implements DataSource {
	fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
	rows = ['a']
	can = {}
	#values: Record<string, string> = { a: 'Before' }
	#listeners = new Set<(c: SourceChange) => void>()
	cell(row: string, _field: string): CellData {
		return { value: this.#values[row] ?? null, origin: 'typed' }
	}
	write() {}
	writeText() {}
	subscribe(l: (c: SourceChange) => void): () => void {
		this.#listeners.add(l)
		return () => void this.#listeners.delete(l)
	}
	/** The file changed on disk. */
	outside(row: string, text: string) {
		this.#values[row] = text
		if (!this.rows.includes(row)) this.rows = [...this.rows, row]
		for (const l of this.#listeners) l({ outside: true, rows: [row] })
	}
}

describe('sources that change from outside', () => {
	it('rerun what read them when they call their listeners', () => {
		const plain = new PlainSource()
		const s = tracked(plain)
		const seen: string[] = []
		const stop = $effect.root(() => {
			$effect(() => void seen.push(`${s.rows.length}:${s.cell('a', 'name').value}`))
		})
		flushSync()
		plain.outside('a', 'After')
		flushSync()
		plain.outside('b', 'New')
		flushSync()
		stop()
		expect(seen).toEqual(['1:Before', '1:After', '2:After'])
	})

	it('hand out each method bound once, still reading the source', () => {
		const plain = new PlainSource()
		const s = tracked(plain)
		const cell = s.cell
		expect(s.cell).toBe(cell)
		expect(cell('a', 'name').value).toBe('Before')
		plain.outside('a', 'After')
		expect(s.cell('a', 'name').value).toBe('After')
		// A method set anew on the source is the new one.
		const mine = (): CellData => ({ value: 'mine', origin: 'typed' })
		plain.cell = mine
		expect(s.cell('a', 'name').value).toBe('mine')
	})

	it('hand back the same property and value until something in them changes, listened to or not', () => {
		const plain = new Store()
		const s = tracked(plain)
		const tags = ['x']
		plain.put('a', { tags })
		const value = () => s.cell('a', 'tags').value
		const read = () => [s.fields, s.fields[1], value()] as const
		const first = read()
		expect(first).toEqual([plain.fields, plain.fields[1], tags])
		expect(read().map((v, i) => v === first[i])).toEqual([true, true, true])
		plain.fields[1].name = 'Weight'
		tags.push('y')
		const second = read()
		expect(second.map((v, i) => v === first[i])).toEqual([false, false, false])
		expect([second[1].name, second[2], second[0][0] === first[0][0]]).toEqual(['Weight', ['x', 'y'], true])
		// Heard while something listens, missed while nothing does: read again either way.
		for (const name of ['Mass', 'Load']) {
			let seen = ''
			const stop = $effect.root(() => {
				$effect(() => void (seen = s.fields[1].name))
			})
			flushSync()
			plain.fields[1].name = `${name} now`
			plain.tell({})
			flushSync()
			expect(seen).toBe(`${name} now`)
			stop()
			flushSync()
			plain.fields[1].name = `${name} then`
			expect(s.fields[1].name).toBe(`${name} then`)
		}
	})

	it('pass a read everything it’s asked with, and hand on what isn’t a plain answer', () => {
		const file = new File(['x'], 'x.txt')
		const asked: unknown[][] = []
		const plain = Object.assign(new Store(), {
			cell(this: Store, ...args: unknown[]) {
				asked.push([this === plain, ...args])
				return { value: file as unknown as Value, origin: 'typed' as const, more: args[2] }
			},
			body: (...args: unknown[]) => args,
		})
		const s = tracked(plain)
		const cell = s.cell as (...args: unknown[]) => Record<string, unknown>
		expect(cell('a', 'n', { early: true })).toEqual({ value: file, origin: 'typed', more: { early: true } })
		expect(cell('a', 'n').value).toBe(file)
		expect(asked).toEqual([[true, 'a', 'n', { early: true }], [true, 'a', 'n']])
		expect((s.body as (...args: unknown[]) => unknown)('a', 1, 2)).toEqual(['a', 1, 2])
	})

	it('hand on a stored answer itself until one of its parts changes', () => {
		const stored: CellData & { more?: string } = { value: 1, origin: 'typed', more: 'kept' }
		const s = tracked(Object.assign(new Store(), { cell: () => stored }))
		let was = s.cell('a', 'n')
		expect(was).toBe(stored)
		const changes: (() => void)[] = [() => (stored.value = 2), () => (stored.origin = 'formula'), () => (stored.error = 'No such property'), () => (stored.formula = ['x']), () => (stored.formula as string[]).push('y'), () => delete stored.error, () => (stored.value = NaN)]
		for (const change of changes) {
			change()
			const now = s.cell('a', 'n')
			expect(now).not.toBe(was)
			expect(now).toEqual(stored)
			expect(s.cell('a', 'n')).toBe(now)
			was = now
		}
	})

	it('leave a source without subscribe as it is', () => {
		const s: DataSource = { fields: [], rows: [], can: {}, cell: (): CellData => ({ value: null, origin: 'none' }), write() {}, writeText() {} }
		expect(tracked(s)).toBe(s)
	})

	it('MemorySource tells listeners about edits and loads from outside without undo', () => {
		const src = new MemorySource([{ id: 'n', name: 'N', type: 'text', primary: true }], [{ id: 'r1', values: { n: 'One' } }])
		const changes: SourceChange[] = []
		const stop = src.subscribe((c) => changes.push(c))
		src.writeText([{ row: 'r1', field: 'n', text: 'Uno' }])
		src.load([{ id: 'r1', values: { n: 'Eins' } }])
		stop()
		src.writeText([{ row: 'r1', field: 'n', text: 'Ein' }])
		// Each change names the row and field it touched.
		const n = [{ row: 'r1', kind: 'update', fields: ['n'] }]
		expect(changes).toEqual([{ changes: n }, { outside: true, fields: false, changes: n }])
		expect(src.cell('r1', 'n').value).toBe('Ein')
		expect(src.past.length).toBe(1)
	})
})

/** An app's store of its own, with only `subscribe`: rows it writes itself, and hears of from elsewhere. */
class Store implements DataSource {
	fields: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{ id: 'n', name: 'Size', type: 'number' },
	]
	rows = ['a', 'b', 'c', 'd']
	can: Abilities = { edit: true }
	#values = new Map(this.rows.map((id, i): [string, Record<string, Value>] => [id, { name: `Work ${id}`, n: i }]))
	#listeners = new Set<(c: SourceChange) => void>()
	cell(row: string, field: string): CellData {
		return { value: this.#values.get(row)?.[field] ?? null, origin: 'typed' }
	}
	put(row: string, values: Record<string, Value>) {
		this.#values.set(row, values)
	}
	write(edits: Edit[]) {
		for (const e of edits) this.#values.get(e.row)![e.field] = e.value ?? null
		this.tell({ changes: edits.map((e) => ({ row: e.row, kind: 'update', fields: [e.field] })) })
	}
	writeText(edits: { row: string; field: string; text: string }[]) {
		this.write(edits.map((e) => ({ row: e.row, field: e.field, value: e.text })))
	}
	addRow() {
		const id = `row${this.rows.length}`
		this.#values.set(id, {})
		this.rows = [...this.rows, id]
		this.tell({ changes: [{ row: id, kind: 'add', fields: [] }] })
		return id
	}
	subscribe(l: (c: SourceChange) => void): () => void {
		this.#listeners.add(l)
		return () => void this.#listeners.delete(l)
	}
	tell(c: SourceChange) {
		for (const l of this.#listeners) l(c)
	}
}

describe('what goes on being told', () => {
	const FORMULA: Field = { id: 'sum', name: 'Sum', type: 'number', formula: '{Size}' }
	/** Draws each read in an effect of its own, as a table draws its cells. */
	const draw = <T>(...reads: (() => T)[]) => {
		const seen: T[][] = reads.map(() => [])
		const stops = reads.map((read, i) =>
			$effect.root(() => {
				$effect(() => void seen[i].push(read()))
			}),
		)
		flushSync()
		return { seen, stops }
	}
	const settle = async () => {
		await tick()
		flushSync()
	}

	it.each(['formula', 'name', 'column', 'trash'])('a reader goes on hearing when the first one goes: a %s', async (what) => {
		const store = new Store()
		store.fields.push(FORMULA)
		let bin: { id: string; deleted: number; values: Record<string, Value> }[] = []
		let n = 0
		const s = tracked(Object.assign(store, { column: (id: string): Value[] => store.rows.map((r) => (id === 'n' ? n : store.cell(r, id).value)), trashed: () => bin }))
		const real = store.cell.bind(store)
		store.cell = (row, field) => (field === 'sum' ? { value: n, origin: 'formula' } : field === 'name' ? { value: `Name ${n}`, origin: 'typed' } : real(row, field))
		const read = { formula: () => s.cell('b', 'sum').value, name: () => s.cell('b', 'name').value, column: () => s.column!('n')[0], trash: () => s.trashed!().length }[what]!
		const { seen, stops } = draw<unknown>(() => s.cell('a', 'n').value, read, read)
		const change = () => (n++, (bin = [...bin, { id: `t${n}`, deleted: n, values: {} }]), store.tell({ changes: [{ row: 'b', kind: 'update', fields: ['name', 'n'] }] }))
		for (const stop of [...stops.slice(0, 2), () => {}]) {
			stop()
			await settle()
			const was = seen[2].at(-1)
			change()
			await settle()
			expect(seen[2].at(-1)).not.toEqual(was)
		}
		stops[2]()
	})

	it('listens once for as long as anything is drawn, and draws only what a change names', async () => {
		const store = new Store()
		const subscribe = vi.spyOn(store, 'subscribe')
		const s = tracked(store)
		const { seen, stops } = draw<Value>(() => s.cell('a', 'n').value, () => s.cell('b', 'n').value)
		for (let n = 10; n < 14; n++) {
			store.write([{ row: 'a', field: 'n', value: n }])
			await settle()
		}
		expect(seen).toEqual([[0, 10, 11, 12, 13], [1]])
		expect(subscribe).toHaveBeenCalledOnce()
		for (const stop of stops) stop()
	})

	it('a source that calls a new listener at once is drawn, not over and over', async () => {
		const store = new Store()
		const subscribe = store.subscribe.bind(store)
		let calls = 0
		store.subscribe = (l) => {
			calls++
			const stop = subscribe(l)
			l({})
			return stop
		}
		const s = tracked(store)
		const { seen, stops } = draw<unknown>(() => s.cell('a', 'n').value, () => s.rows.length)
		await settle()
		await settle()
		expect(calls).toBe(1)
		expect(seen.every((reads) => reads.length <= 2)).toBe(true)
		store.write([{ row: 'a', field: 'n', value: 5 }])
		await settle()
		expect(seen[0].at(-1)).toBe(5)
		for (const stop of stops) stop()
	})

	it('what a source says of itself, or orders, just after it told of a change', async () => {
		const store = Object.assign(new Store(), { canUndo: false, loading: true })
		const s = tracked(store) as typeof store
		const { seen, stops } = draw<unknown>(() => s.canUndo, () => s.loading, () => s.rows.join(), () => s.fields[1].name)
		store.write([{ row: 'a', field: 'n', value: 5 }])
		store.canUndo = true
		store.loading = false
		store.rows = ['d', 'a', 'b', 'c']
		store.fields[1].name = 'Weight'
		await settle()
		await settle()
		expect(seen.map((reads) => reads.at(-1))).toEqual([true, false, 'd,a,b,c', 'Weight'])
		for (const stop of stops) stop()
	})

	it('a row or a property whose id is a name every object has', async () => {
		const store = new Store()
		store.rows.push('constructor')
		store.fields.push({ id: 'toString', name: 'Text', type: 'text' })
		store.put('constructor', { n: 1, toString: 'a' as never })
		const s = tracked(store)
		const { seen, stops } = draw<Value>(() => s.cell('constructor', 'n').value, () => s.cell('constructor', 'toString').value)
		store.write([{ row: 'constructor', field: 'n', value: 2 }])
		await settle()
		store.write([{ row: 'constructor', field: 'toString', value: 'b' }])
		await settle()
		expect(seen.map((reads) => reads.at(-1))).toEqual([2, 'b'])
		for (const stop of stops) stop()
	})
})

describe('a change that says what it is', () => {
	/** A store with a formula, a relation, pages and columns, whose reads can be drawn and counted. */
	function setup(column = true) {
		const values = new Map<string, Record<string, Value>>(Array.from({ length: 12 }, (_, i) => [`r${i}`, { name: `R${i}`, n: i }]))
		const listeners = new Set<(c: SourceChange) => void>()
		const plain = {
			fields: [
				{ id: 'name', name: 'Name', type: 'text', primary: true },
				{ id: 'n', name: 'N', type: 'number' },
				{ id: 'of', name: 'Share', type: 'number', formula: 'n / sum' },
			] as Field[],
			rows: [...values.keys()],
			can: { edit: true } as Abilities,
			loading: false,
			pages: new Map<string, unknown>(),
			counted: { left: 3 } as unknown,
			cell(row: string, field: string): CellData {
				const v = values.get(row)
				if (field !== 'of') return { value: v?.[field] ?? null, origin: 'typed' }
				return { value: Number(v?.n) / [...values.values()].reduce((n, x) => n + Number(x.n), 0), origin: 'formula' }
			},
			body: (row: string) => plain.pages.get(row) ?? null,
			trashed: () => [] as { id: string; deleted: number; values: Record<string, Value> }[],
			write() {},
			writeText() {},
			subscribe: (l: (c: SourceChange) => void) => (listeners.add(l), (): void => void listeners.delete(l)),
		}
		const source = (column ? Object.assign(plain, { column: (f: string): Value[] => plain.rows.map((r) => plain.cell(r, f).value) }) : plain) as typeof plain & DataSource
		return { source, values, listeners, tell: (c: SourceChange) => listeners.forEach((l) => l(c)) }
	}
	/** Every read of a source, drawn: what each last said and how often it ran. */
	function draw(source: DataSource) {
		const s = tracked(source)
		const said = new Map<string, unknown>()
		const ran = new Map<string, number>()
		const show = (key: string, read: () => unknown) => {
			$effect(() => {
				said.set(key, structuredClone(read()))
				ran.set(key, (ran.get(key) ?? 0) + 1)
			})
		}
		const reads: Record<string, () => unknown> = {
			rows: () => s.rows,
			fields: () => s.fields,
			can: () => s.can,
			loading: () => s.loading,
			trashed: () => s.trashed?.(),
			counted: () => (s as unknown as { counted: unknown }).counted,
			...(source.column ? { 'column name': () => s.column!('name'), 'column n': () => s.column!('n'), 'column of': () => s.column!('of') } : {}),
		}
		for (let i = 0; i < 14; i++) {
			reads[`body r${i}`] = () => s.body!(`r${i}`)
			for (const f of ['name', 'n', 'of']) reads[`r${i} ${f}`] = () => s.cell(`r${i}`, f).value
		}
		const stop = $effect.root(() => Object.entries(reads).forEach(([k, read]) => show(k, read)))
		flushSync()
		return { said, ran: () => [...ran].filter(([, n]) => n).map(([k]) => k), clear: () => ran.clear(), stop }
	}

	it('wakes the values of the rows it names, and what may be worked out from them', () => {
		const { source, values, tell } = setup()
		const d = draw(source)
		const woken = (change: () => SourceChange) => {
			d.clear()
			tell(change())
			flushSync()
			return d.ran().sort()
		}
		const always = [...Array.from({ length: 14 }, (_, i) => `r${i} of`), 'column of', 'trashed']
		expect(woken(() => ((values.get('r2')!.n = 50), { changes: [{ row: 'r2', kind: 'update', fields: ['n'] }] }))).toEqual([...always, 'body r2', 'column n', 'r2 n', 'r2 name'].sort())
		expect(woken(() => (source.pages.set('r3', 'Page'), { changes: [{ row: 'r3', kind: 'update', fields: [], body: true }] }))).toEqual([...always, 'body r3', 'r3 n', 'r3 name'].sort())
		// Not said, and seen all the same: a property renamed, what the source can do, a row pushed.
		expect(woken(() => ((source.fields[1].name = 'Count'), (source.can.edit = false), { changes: [{ row: 'r1', kind: 'update', fields: [] }] }))).toEqual([...always, 'body r1', 'can', 'fields', 'r1 n', 'r1 name'].sort())
		expect(woken(() => (source.rows.push('r12'), values.set('r12', { name: 'New', n: 1 }), { changes: [{ row: 'r12', kind: 'update', fields: ['name'] }] }))).toContain('rows')
		// Saying nothing, or that nothing changed, is any change.
		const all = Object.keys(Object.fromEntries(d.said)).length
		for (const c of [{}, { rows: ['r1'] }, { changes: [] }, { fields: true, changes: [{ row: 'r1', kind: 'update', fields: [] }] }] as SourceChange[]) expect(woken(() => c)).toHaveLength(all)
		d.stop()
	})

	it('leaves nothing drawn that the source no longer says, through any changes it names in full', () => {
		let seed = 9
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		for (const column of [true, false]) {
			const { source, values, tell, listeners } = setup(column)
			const d = draw(source)
			for (let k = 0; k < 300; k++) {
				const row = `r${rnd(14)}`
				const has = values.has(row)
				const kind = rnd(9)
				const change: SourceChange = {}
				if (kind < 3 && has) {
					values.set(row, { ...values.get(row), [rnd(2) ? 'n' : 'name']: k })
					change.changes = [{ row, kind: 'update', fields: ['n', 'name'] }]
				} else if (kind === 3 && !has) {
					values.set(row, { name: `New ${k}`, n: k })
					source.rows = [...source.rows, row]
					change.changes = [{ row, kind: 'add', fields: ['name', 'n'] }]
				} else if (kind === 4 && has) {
					values.delete(row)
					source.rows.splice(source.rows.indexOf(row), 1)
					change.changes = [{ row, kind: 'remove', fields: [] }]
				} else if (kind === 5 && has) {
					source.rows.reverse()
					change.order = true
					change.changes = [{ row, kind: 'update', fields: [] }]
				} else if (kind === 6 && has) {
					source.pages.set(row, { text: k })
					change.changes = [{ row, kind: 'update', fields: [], body: true }]
				} else if (kind === 7) {
					source.loading = !source.loading
					source.can = { edit: !!rnd(2) }
					source.counted = { left: rnd(3) }
					change.changes = [{ row, kind: 'update', fields: [] }]
				} else if (kind === 8) source.fields = structuredClone(source.fields)
				tell(change)
				flushSync()
				for (const [key, v] of d.said) {
					const [a, b] = key.split(' ')
					const now = a === 'column' ? source.column!(b) : a === 'body' ? source.body(b) : b ? source.cell(a, b).value : a === 'trashed' ? [] : (source as unknown as Record<string, unknown>)[a]
					expect(v, `${key} after ${JSON.stringify(change)}`).toEqual(now)
				}
			}
			expect(listeners.size).toBe(1)
			d.stop()
		}
	})

	it('listens once, for as long as anything drawn reads the source, whichever goes first', async () => {
		const { source, values, tell, listeners } = setup()
		const s = tracked(source)
		const said: unknown[] = []
		const one = (read: () => unknown) =>
			$effect.root(() => {
				$effect(() => void said.push(read()))
			})
		const stops = [one(() => s.rows.length), one(() => s.cell('r1', 'n').value), one(() => s.cell('r2', 'n').value)]
		flushSync()
		expect(listeners.size).toBe(1)
		stops[0]()
		await tick()
		flushSync()
		values.get('r1')!.n = 77
		tell({ changes: [{ row: 'r1', kind: 'update', fields: ['n'] }] })
		flushSync()
		expect(said.at(-1)).toBe(77)
		expect(listeners.size).toBe(1)
		stops[1]()
		await tick()
		flushSync()
		values.get('r2')!.n = 78
		tell({})
		flushSync()
		expect(said.at(-1)).toBe(78)
		stops[2]()
		await tick()
		expect(listeners.size).toBe(0)
	})
})

describe('a view over an app’s own source', () => {
	const grid = () => screen.getByRole('grid')
	const cell = (row: string, field: string) => document.getElementById(`dv-${row}-${field}`)!
	const picked = () => [...document.querySelectorAll('[role=gridcell][aria-selected=true], [role=rowheader][aria-selected=true]')].map((c) => c.id)
	/** Keys pressed one after another, wherever focus is by then. */
	const keys = async (...list: string[]) => {
		if (!grid().contains(document.activeElement)) grid().focus()
		for (const k of list) await fireEvent.keyDown(document.activeElement!, { key: k.replace('Shift+', ''), shiftKey: k.startsWith('Shift+') })
		await tick()
	}
	const show = () => {
		const source = new Store()
		const view = $state(makeView(source.fields, { kind: 'table' }))
		render(ViewHost, { source, view })
		flushSync()
		return source
	}

	it('keeps the title being typed, its caret and focus, when another row is written', async () => {
		const source = show()
		const was = grid()
		await keys('ArrowDown', 'ArrowDown', 'Enter')
		const field = cell('b', 'name').querySelector<HTMLInputElement>('input, textarea')!
		expect(field).toHaveFocus()
		await fireEvent.input(field, { target: { value: 'Half a ti' } })
		field.setSelectionRange(4, 6)
		source.write([{ row: 'd', field: 'n', value: 41 }])
		await tick()
		flushSync()
		expect(cell('d', 'n')).toHaveTextContent('41')
		expect(grid()).toBe(was)
		expect(field).toBeInTheDocument()
		expect(field).toHaveFocus()
		expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['Half a ti', 4, 6])
	})

	it('keeps the selection and the grid’s focus', async () => {
		const source = show()
		const was = grid()
		await keys('ArrowDown', 'ArrowRight', 'Shift+ArrowDown')
		const [now, focus] = [picked(), document.activeElement]
		expect(now).toEqual(['dv-a-n', 'dv-b-n'])
		expect(was.contains(focus)).toBe(true)
		source.write([{ row: 'd', field: 'n', value: 41 }])
		await tick()
		flushSync()
		expect(grid()).toBe(was)
		expect(picked()).toEqual(now)
		expect(document.activeElement).toBe(focus)
	})

	// Nothing drawn from a list wakes for a change inside it: the view is made again for those.
	it('draws a property renamed in place', async () => {
		const source = show()
		source.fields[1].name = 'Weight'
		source.tell({ fields: true })
		await tick()
		flushSync()
		expect(screen.getByRole('columnheader', { name: /Weight/ })).toBeInTheDocument()
	})

	it('draws a row pushed onto the rows, or taken out of them, in place', async () => {
		const source = show()
		const ids = () => [...document.querySelectorAll<HTMLElement>('[data-row-id]')].map((r) => r.dataset.rowId)
		source.put('e', { name: 'Work e' })
		source.rows.push('e')
		source.tell({})
		await tick()
		flushSync()
		expect(ids()).toEqual(['a', 'b', 'c', 'd', 'e'])
		source.rows.splice(1, 1)
		source.tell({})
		await tick()
		flushSync()
		expect(ids()).toEqual(['a', 'c', 'd', 'e'])
	})

	it('draws a list of values changed in place', async () => {
		const source = show()
		source.fields = [...source.fields, { id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'x', label: 'Ex' }, { id: 'y', label: 'Why' }] }]
		const tags = ['x']
		source.put('a', { name: 'Work a', tags })
		source.tell({ fields: true })
		await tick()
		flushSync()
		tags.push('y')
		source.tell({ changes: [{ row: 'a', kind: 'update', fields: ['tags'] }] })
		await tick()
		flushSync()
		expect(document.querySelector('[data-row-id=a]')).toHaveTextContent(/Ex.*Why/)
	})

	it('draws a value whose stored answer is changed in place', async () => {
		const source = show()
		const kept = new Map<string, CellData>()
		const read = source.cell.bind(source)
		source.cell = (row, field) => {
			const key = `${row} ${field}`
			if (!kept.has(key)) kept.set(key, read(row, field))
			return kept.get(key)!
		}
		source.tell({})
		flushSync()
		kept.get('b n')!.value = 77
		source.tell({ changes: [{ row: 'b', kind: 'update', fields: ['n'] }] })
		await tick()
		flushSync()
		expect(cell('b', 'n')).toHaveTextContent('77')
	})

	const para = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
	it('draws a page’s text changed in place', async () => {
		const source = Object.assign(new Store(), { docs: new Map([['a', para('It hides in tall grass.')]]), body: (row: string) => source.docs.get(row) ?? null })
		const view = $state(makeView(source.fields, { kind: 'list' }))
		view.openIn = 'page'
		render(ViewHost, { source, view, opened: 'a' })
		const text = () => document.querySelector('[data-testid="page-editor"] .pm-doc')?.textContent
		await vi.waitFor(() => expect(text()).toBe('It hides in tall grass.'), { timeout: 10_000 })
		for (const [now, change] of [['It sleeps by day.', { changes: [{ row: 'a', kind: 'update', fields: [], body: true }] }], ['It sings.', {}], ['It swims.', { rows: ['a'] }]] as [string, SourceChange][]) {
			source.docs.get('a')!.content[0].content[0].text = now
			source.tell(change)
			await vi.waitFor(() => expect(text()).toBe(now), { timeout: 10_000 })
		}
	}, 30_000)

	it('draws a row added in a new list, with the grid as it was', async () => {
		const source = show()
		const was = grid()
		source.addRow()
		await tick()
		flushSync()
		expect(document.querySelectorAll('[data-row-id]')).toHaveLength(5)
		expect(grid()).toBe(was)
	})

	it('takes New row away, and gives it back, when its `can` changes', async () => {
		const source = show()
		const add = () => screen.queryAllByRole('button', { name: /New row|^New$|Add row/ }).length
		expect(add()).toBeGreaterThan(0)
		source.can = { edit: true, addRow: false }
		source.tell({})
		flushSync()
		expect(add()).toBe(0)
		source.can.addRow = true
		source.tell({})
		flushSync()
		expect(add()).toBeGreaterThan(0)
	})
})
