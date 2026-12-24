// When the chat demo saves: a moment after any change to a chat, as watching all of them at once
// would, reading only what changed.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { watchChats, type Chat, type Turn } from './store.svelte'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const turn = (id: string): Turn => ({ id, question: `Question ${id}`, answer: '', tools: [], state: 'waiting', at: 1 })
const chat = (id: string, turns: number): Chat => ({ id, title: `Chat ${id}`, created: 1, updated: 1, turns: Array.from({ length: turns }, (_, i) => turn(`${id}-${i}`)) })

it('calls after the same changes as reading every chat again', () => {
	let seed = 7
	const r = (m: number) => ((seed = (seed * 48271) % 2147483647), seed % m)
	for (let run = 0; run < 25; run++) {
		let chats = $state<Chat[]>(Array.from({ length: r(4) }, (_, i) => chat(`c${i}`, r(4))))
		const at = { whole: [] as number[], each: [] as number[] }
		let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>, step = 0
		const stop = $effect.root(() => {
			$effect(() => {
				void $state.snapshot(chats)
				clearTimeout(t1)
				t1 = setTimeout(() => at.whole.push(step), 400)
			})
			$effect(() =>
				watchChats(chats, () => {
					clearTimeout(t2)
					t2 = setTimeout(() => at.each.push(step), 400)
				}),
			)
		})
		flushSync()
		for (; step < 60; step++) {
			const c = chats[r(chats.length || 1)]
			const t = c?.turns[r(c.turns.length || 1)]
			const act = r(12)
			if (act === 0) chats.push(chat(`n${step}`, r(3)))
			else if (act === 1 && c) chats.splice(chats.indexOf(c), 1)
			else if (act === 2) chats = [chat(`r${step}`, 2)]
			else if (act === 3 && c) c.turns.push(turn(`t${step}`))
			else if (act === 4 && c) c.turns.splice(r(c.turns.length + 1))
			else if (act === 5 && c) c.title = `Named ${r(2)}`
			else if (act === 6 && c) c.updated = r(3)
			else if (act === 7 && t) t.tools.push({ id: `${step}`, name: 'Search', summary: '', status: 'running' })
			else if (act === 8 && t?.tools.length) t.tools[0] = { ...t.tools[0], status: 'done' }
			else if (act === 9 && t) t.state = 'done'
			else if (act < 11 && t) t.answer += r(3) ? ' word' : ''
			flushSync()
			vi.advanceTimersByTime([10, 399, 400, 900][r(4)])
			expect(at.each, `run ${run} step ${step}`).toEqual(at.whole)
		}
		stop()
	}
})

it('reads one turn again for a word of its answer, however many chats there are', () => {
	let reads = 0
	const counted = (t: Turn): Turn => Object.defineProperty(t, 'question', { enumerable: true, configurable: true, get: () => (reads++, 'Question') })
	const chats = $state<Chat[]>(Array.from({ length: 50 }, (_, i) => ({ ...chat(`c${i}`, 0), turns: Array.from({ length: 20 }, (_, k) => counted(turn(`${i}-${k}`))) })))
	let calls = 0
	const stop = $effect.root(() => {
		$effect(() => watchChats(chats, () => calls++))
	})
	flushSync()
	expect(reads).toBe(1000)
	reads = calls = 0
	chats[3].turns[7].answer += ' word'
	flushSync()
	expect([reads, calls]).toEqual([1, 1])
	stop()
})
