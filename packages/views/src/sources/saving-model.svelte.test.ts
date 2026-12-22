// A random person: they type, delete, undo, hide the tab, close it and come back, while the store
// answers late, fails, or takes a save whose answer never comes. Whatever they did last must be there
// at the end. Each run is made from a seed; one that fails is cut down to the fewest steps that still fail, and
// printed with its seed (`SEED=123 RUNS=1` runs that one again; `RUNS=5000` looks further).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveQueue, type Change, type SaveQueue } from '@parasolui/ui/unsaved'
import { MemorySource, type MemoryRow } from './memory.svelte'
import { persistSource, type PersistedSource, type SourceStore } from './persist.svelte'
import { QuerySource, type QueryTransport } from './query.svelte'
import type { Edit, Field, Value } from '../core/model'

const env = (name: string, or: number) => Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env[name] ?? or)
const SEED = env('SEED', 1)
const RUNS = env('RUNS', 150)

const random = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
type Step = { do: string; n: number }
/** Runs `check` over many random lists of steps (each kind as likely as its weight) and throws the shortest failing one. */
async function explore(kinds: Record<string, number>, check: (steps: Step[]) => Promise<string | null>) {
	const bag = Object.entries(kinds).flatMap(([k, w]) => Array<string>(w).fill(k))
	for (let seed = SEED; seed < SEED + RUNS; seed++) {
		const r = random(seed)
		let steps: Step[] = Array.from({ length: 5 + Math.floor(r() * 30) }, () => ({ do: bag[Math.floor(r() * bag.length)], n: Math.floor(r() * 1000) }))
		let wrong = await check(steps)
		if (!wrong) continue
		for (let i = 0; i < steps.length; ) {
			const fewer = steps.filter((_, k) => k !== i)
			const still = await check(fewer)
			if (still) [steps, wrong, i] = [fewer, still, 0]
			else i++
		}
		throw new Error(`seed ${seed}: ${wrong}\n  ${steps.map((s) => `${s.do} ${s.n}`).join('\n  ')}`)
	}
}

/** How the store answers now. `lost`: it takes the save, but the answer never comes. */
type Mood = 'ok' | 'fail' | 'dead' | 'lost'
const never = () => new Promise<never>(() => {})
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const hide = () => {
	const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
	document.dispatchEvent(new Event('visibilitychange'))
	spy.mockRestore()
}
const MOODS: Record<string, Mood> = { works: 'ok', fails: 'fail', hangs: 'dead', answerLost: 'lost' }

beforeEach(() => {
	localStorage.clear()
	vi.useFakeTimers()
	vi.setSystemTime(new Date('2030-01-01T12:00:00Z'))
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	vi.restoreAllMocks()
	vi.useRealTimers()
})
const fresh = () => (localStorage.clear(), vi.clearAllTimers())
/** The tab open now: what an earlier one sent and hadn't landed never does, unless `late`, when it lands as the next visit goes on. */
let tab = 0

const PERSON = { type: 8, remove: 1, wait: 5, hide: 1, close: 2, works: 2 }

describe('saveQueue', () => {
	const check = async (steps: Step[]) => {
		fresh()
		const table = new Map<string, { value: unknown; at: number }>()
		let mood: Mood = 'ok'
		let slow = 0
		const save = (mine: number) => async (changes: Change[], left: boolean) => {
			if (mine !== tab) return never()
			const sent = copy(changes)
			const now = mood
			if (slow) await pass0(slow)
			if (mine !== tab) return never()
			if (now === 'dead') return never()
			if (now === 'fail') throw new Error('no')
			for (const c of sent) if (!left || c.at > (table.get(c.id)?.at ?? 0)) table.set(c.id, { value: c.value, at: c.at })
			if (now === 'lost') return never()
		}
		const pass0 = (ms: number) => new Promise((r) => setTimeout(r, ms))
		const visit = (): SaveQueue<string> => saveQueue<string>({ key: 'k', save: save(++tab), saveAfter: 300 })
		const close = async (q: SaveQueue<string>) => {
			window.dispatchEvent(new Event('pagehide'))
			q.stop()
			await pass(0)
			tab++
			vi.clearAllTimers()
		}
		let q = visit()
		await pass(0)
		const last = new Map<string, string | null>()
		let typed = 0
		for (const s of steps) {
			const id = `n${s.n % 3}`
			if (s.do === 'type') (last.set(id, `${id} v${++typed}`), q.put(id, last.get(id)!))
			else if (s.do === 'remove') (last.set(id, null), q.remove(id))
			else if (s.do === 'wait') await pass(s.n)
			else if (s.do === 'hide') hide()
			else if (s.do === 'slow') slow = s.n
			else if (s.do === 'close') {
				await close(q)
				q = visit()
				await pass(0)
			} else mood = MOODS[s.do]
		}
		await close(q)
		mood = 'ok'
		slow = 0
		const end = visit()
		await end.ready
		await close(end)
		for (const [id, v] of last) if ((table.get(id)?.value ?? null) !== v) return `${id} is ${table.get(id)?.value}, last typed ${v}`
		return null
	}
	it('keeps the last thing typed, with a store that fails, hangs or loses its answer', () => explore({ ...PERSON, fails: 1, hangs: 1, answerLost: 1 }, check), 60_000)
	it('and with a slow store', () => explore({ ...PERSON, slow: 2, fails: 1 }, check), 60_000)
})

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })

describe('persistSource with a store', () => {
	const seed = (): MemoryRow[] => ['a', 'b', 'c'].map((id) => ({ id, values: { name: id } }))
	const check = async (steps: Step[]) => {
		fresh()
		let kept: string | null = null
		let mood: Mood = 'ok'
		let slow = 0
		const store = (mine: number): SourceStore => ({
			load: async () => (kept === null ? null : JSON.parse(kept)),
			save: async (_, stored) => {
				if (mine !== tab) return never()
				const json = JSON.stringify(stored)
				const now = mood
				if (slow) await new Promise((r) => setTimeout(r, slow))
				if (mine !== tab) return never()
				if (now === 'dead') return never()
				if (now === 'fail') throw new Error('no')
				kept = json
				if (now === 'lost') return never()
			},
		})
		const visit = async () => {
			const p = persistSource(new MemorySource(structuredClone(FIELDS), seed()), { key: 'k', store: store(++tab) })
			await p.ready
			return p
		}
		const look = (p: PersistedSource<MemorySource>) => JSON.stringify([p.source.data.map((r) => [r.id, r.values.name ?? null, r.values.n ?? null, p.source.body(r.id) ?? null]), p.source.fields.map((f) => [f.id, f.name])])
		const close = async (p: PersistedSource<MemorySource>) => {
			window.dispatchEvent(new Event('pagehide'))
			p.stop()
			await pass(0)
			tab++
			vi.clearAllTimers()
		}
		let p = await visit()
		let typed = 0
		for (const s of steps) {
			const src = p.source
			const row = src.rows[s.n % Math.max(1, src.rows.length)]
			if (s.do === 'type' && row) {
				if (s.n % 2) src.write([{ row, field: s.n % 3 ? 'name' : 'n', value: s.n % 3 ? `v${++typed}` : ++typed }])
				else src.setBody(row, doc(`body ${++typed}`))
			} else if (s.do === 'remove' && row && src.rows.length > 1) src.removeRows([row])
			else if (s.do === 'add') src.write([{ row: src.addRow(), field: 'name', value: `new ${++typed}` }])
			else if (s.do === 'undo') src.undo()
			else if (s.do === 'redo') src.redo()
			else if (s.do === 'move' && row) src.moveRows([row], (s.n >> 2) % (src.rows.length + 1))
			else if (s.do === 'field') src.updateField('n', { name: `N${++typed}` })
			else if (s.do === 'wait') await pass(s.n)
			else if (s.do === 'hide') hide()
			else if (s.do === 'slow') slow = s.n
			else if (s.do === 'close') {
				const was = look(p)
				await close(p)
				p = await visit()
				const got = look(p)
				if (got !== was) {
					// (Left open, it would answer the next run's closing too.)
					await close(p)
					return `reopened as ${got}, was ${was}`
				}
			} else if (s.do in MOODS) mood = MOODS[s.do]
		}
		const was = look(p)
		await close(p)
		mood = 'ok'
		slow = 0
		const end = await visit()
		await end.flush()
		const got = look(end)
		await close(end)
		return got === was ? null : `ends as ${got}, was ${was}`
	}
	const acts = { ...PERSON, add: 2, undo: 1, redo: 1, move: 1, field: 1 }
	it('has everything back, with a store that fails, hangs or loses its answer', () => explore({ ...acts, fails: 1, hangs: 1, answerLost: 1 }, check), 60_000)
	it('and with a slow store', () => explore({ ...acts, slow: 2 }, check), 60_000)
})

describe('QuerySource with keepUnsaved', () => {
	const check = async (steps: Step[]) => {
		fresh()
		const rows = new Map<string, Record<string, Value>>([['a', { name: 'A' }], ['b', { name: 'B' }]])
		const bodies = new Map<string, unknown>()
		let mood: Mood = 'ok'
		let slow = 0
		const send = async (mine: number, apply: () => void) => {
			if (mine !== tab) return never()
			const now = mood
			if (slow) await new Promise((r) => setTimeout(r, slow))
			if (mine !== tab) return never()
			if (now === 'dead') return never()
			if (now === 'fail') throw new Error('no')
			apply()
			if (now === 'lost') return never()
		}
		const read = (ids: string[]) => ids.filter((id) => rows.has(id)).map((id) => ({ id, values: { ...rows.get(id) } }))
		const transport = (mine: number): QueryTransport => ({
			query: async () => ({ total: 2, windows: [{ rows: read(['a', 'b']) }], labels: {} }) as never,
			records: async ({ ids, body }) => ({ rows: read(ids), labels: {}, ...(body ? { bodies: Object.fromEntries(ids.map((id) => [id, copy(bodies.get(id) ?? null)])) } : {}) }),
			write: async ({ edits }) => {
				const sent = copy(edits) as Edit[]
				await send(mine, () => sent.forEach((e) => rows.set(e.row, { ...rows.get(e.row), [e.field]: e.value ?? null })))
				return { rows: read([...new Set(sent.map((e) => e.row))]), labels: {} }
			},
			saveBody: async ({ row, doc }) => {
				const sent = copy(doc)
				await send(mine, () => bodies.set(row, sent))
			},
		})
		const visit = async () => {
			const s = new QuerySource('app', structuredClone(FIELDS), transport(++tab), { keepUnsaved: 'k' })
			s.want(0, 10)
			await pass(0)
			const read = Promise.all([s.loadBody('a'), s.loadBody('b')])
			// (What was left is sent first, however long that takes: a person who waits for the page.)
			await pass(5000)
			await Promise.race([read, pass(5000)])
			return s
		}
		// A closed tab hears nothing more: its listeners go with it (a QuerySource has no stop of its own).
		const heard: (() => void)[] = []
		const spies = [window, document].map((on) => {
			const add = on.addEventListener.bind(on) as (...a: unknown[]) => void
			return vi.spyOn(on as Window, 'addEventListener').mockImplementation(((t: string, l: EventListener, o?: unknown) => {
				heard.push(() => on.removeEventListener(t, l, o as EventListenerOptions))
				add(t, l, o)
			}) as never)
		})
		const close = async () => {
			window.dispatchEvent(new Event('pagehide'))
			for (const off of heard.splice(0)) off()
			await pass(0)
			tab++
			vi.clearAllTimers()
		}
		try {
			let s = await visit()
			const last = new Map<string, string>()
			let typed = 0
			for (const step of steps) {
				const row = step.n % 2 ? 'a' : 'b'
				if (step.do === 'type') {
					// Nobody types in what isn't on screen yet.
					if (!s.has(row) || !s.bodyLoaded(row)) continue
					const v = `v${++typed}`
					if (step.n % 3) (s.setBody(row, doc(v)), last.set(`body ${row}`, v))
					// While the store refuses a value it goes back (told in `error`): not this test's.
					else if (mood !== 'fail') (s.write([{ row, field: 'name', value: v }]), last.set(`name ${row}`, v))
				} else if (step.do === 'wait') await pass(step.n)
				else if (step.do === 'hide') hide()
				else if (step.do === 'slow') slow = step.n
				else if (step.do === 'close') {
					await close()
					s = await visit()
				} else if (step.do in MOODS) mood = MOODS[step.do]
			}
			await close()
			mood = 'ok'
			slow = 0
			await visit()
			await pass(0)
			await close()
			for (const [what, v] of last) {
				const [kind, row] = what.split(' ')
				const now = kind === 'body' ? JSON.stringify(bodies.get(row) ?? null) : JSON.stringify(rows.get(row)!.name)
				if (!now.includes(`"${v}"`)) return `${what} is ${now}, last typed ${v}`
			}
			return null
		} finally {
			for (const spy of spies) spy.mockRestore()
		}
	}
	it('keeps the last thing typed, with a database that hangs or loses its answer', () => explore({ ...PERSON, remove: 0, hangs: 1, answerLost: 1 }, check), 60_000)
	it('and with one that fails', () => explore({ ...PERSON, remove: 0, fails: 1 }, check), 60_000)
	it('and with a slow one', () => explore({ ...PERSON, remove: 0, slow: 2 }, check), 60_000)
})
