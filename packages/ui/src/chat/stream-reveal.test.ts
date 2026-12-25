import { describe, expect, it } from 'vitest'
import { StreamReveal, markdownSafeEnd, revealEnd } from './stream-reveal'
import { answers, random } from './streamed.test-helper'

/** A clock the test moves by hand: frames run when it's advanced. */
function fakeClock(): { clock: { now: () => number; frame: (step: (time: number) => void) => number; cancel: (id: number) => void }; advance: (ms: number) => void; set: (ms: number) => number } {
	let now = 0
	let next = 1
	const frames = new Map<number, (time: number) => void>()
	return {
		clock: {
			now: () => now,
			frame: (step: (time: number) => void) => {
				const id = next++
				frames.set(id, step)
				return id
			},
			cancel: (id: number) => void frames.delete(id),
		},
		/** Runs frames every 16 ms for `ms`. */
		advance(ms: number) {
			for (let t = 0; t < ms; t += 16) {
				now += 16
				const due = [...frames.entries()]
				frames.clear()
				for (const [, step] of due) step(now)
			}
		},
		set: (ms: number) => (now = ms),
	}
}

describe('revealEnd', () => {
	it('ends on a whole word', () => {
		const text = 'Pinch off the suckers below the first flower cluster.'
		expect(text.slice(0, revealEnd(text, 42))).toBe('Pinch off the suckers below the first ')
		expect(revealEnd(text, text.length)).toBe(text.length)
	})

	it('holds back unclosed bold and links', () => {
		expect(markdownSafeEnd('Tomatoes want **full su')).toBe('Tomatoes want '.length)
		expect(markdownSafeEnd('Tomatoes want **full sun** daily')).toBe('Tomatoes want **full sun** daily'.length)
		expect(markdownSafeEnd('See [the guide](https://exa')).toBe('See '.length)
	})

	it('holds a bare list marker or heading marker', () => {
		expect(markdownSafeEnd('- one\n- ')).toBe('- one\n'.length)
		expect(markdownSafeEnd('Intro\n## ')).toBe('Intro\n'.length)
	})

	it('shows a table only once its header has a divider, and each row once it is whole', () => {
		const full = '| Need | How often |\n| --- | --- |\n| Water | Twice a week |\n'
		expect(markdownSafeEnd('| Need | How often |\n', full)).toBe(0)
		expect(markdownSafeEnd('| Need | How often |\n| --- | --- |\n| Wat', full)).toBe('| Need | How often |\n| --- | --- |\n'.length)
	})
})

describe('revealEnd over a growing answer', () => {
	it('starts where the last call left off and ends where a call on the whole text does', () => {
		const next = random(11)
		for (const text of answers(next, 100)) {
			const scan = { at: 0, open: '', closed: 0, length: 0 }
			for (let reach = 0; reach <= text.length; reach += 1 + next(7)) {
				const end = revealEnd(text, reach, scan)
				if (end !== revealEnd(text, reach)) expect({ text, reach, end }).toEqual({ text, reach, end: revealEnd(text, reach) })
			}
		}
	})

	it('reads only the line it is on, however long the answer', () => {
		const text = 'A line of the answer.\n'.repeat(1000)
		const scan = { at: 0, open: '', closed: 0, length: 0 }
		revealEnd(text, text.length - 30, scan)
		expect(text.length - scan.at).toBeLessThan(60)
	})
})

describe('StreamReveal', () => {
	it('shows a rewritten answer as a new reveal of it would', () => {
		const t = fakeClock()
		let shown = ''
		const reveal = new StreamReveal((text) => (shown = text), t.clock)
		reveal.update('One\n\nTwo [three', false)
		t.advance(400)
		expect(shown).toBe('One\n\nTwo ')
		reveal.update('One\n\nTwo **four** five ', false)
		t.advance(1000)
		expect(shown).toBe('One\n\nTwo **four** five ')
	})

	it('reveals a burst as many small steps, not one jump', () => {
		const t = fakeClock()
		const painted: string[] = []
		const reveal = new StreamReveal((text) => painted.push(text), t.clock)
		const text = 'Tomatoes want full sun, six to eight hours a day. Water deeply twice a week, at the soil. '
		reveal.update(text, false)
		t.advance(200)
		expect(painted.length).toBeGreaterThan(3)
		expect(painted.at(-1)!.length).toBeLessThan(text.length)
		for (const shown of painted) expect(text.startsWith(shown)).toBe(true)
		// Each step ends on a whole word: what follows it is a space.
		for (const shown of painted) expect(shown === '' || /\s/.test(text[shown.length] ?? ' ') || /\s$/.test(shown)).toBe(true)
	})

	it('finishes with the whole text, settled', () => {
		const t = fakeClock()
		let last = { text: '', settled: false }
		const reveal = new StreamReveal((text, settled) => (last = { text, settled }), t.clock)
		reveal.update('A short answer.', false)
		t.advance(50)
		reveal.update('A short answer. With more', true)
		t.advance(2000)
		expect(last).toEqual({ text: 'A short answer. With more', settled: true })
		expect(reveal.active).toBe(false)
	})

	it('shows a remembered answer at once', () => {
		const t = fakeClock()
		const painted: [string, boolean][] = []
		const reveal = new StreamReveal((text, settled) => painted.push([text, settled]), t.clock)
		reveal.update('## Key points\n\n- Full sun', true, true)
		expect(painted).toEqual([['## Key points\n\n- Full sun', true]])
	})

	it('starts again from the top for a new answer', () => {
		const t = fakeClock()
		const painted: string[] = []
		const reveal = new StreamReveal((text) => painted.push(text), t.clock)
		reveal.update('First answer here.', true, true)
		reveal.update('', false)
		reveal.update('Second one ', false)
		t.advance(500)
		expect(painted.at(-1)).toBe('Second one ')
	})
})
