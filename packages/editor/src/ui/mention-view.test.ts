// The mention chip's icon: a set's icon by name as before, or the thing's own icon (a page's emoji,
// picture or coloured icon), drawn by the kit's Icon as the sidebar and the page draw it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Schema } from 'prosemirror-model'
import { flushSync } from 'svelte'
import { MentionView } from './mention-view'
import { mentionSpec } from '../extensions/mention/core'
import { Rng } from '../testing/arbitrary'
import type { MentionSource } from '../core/services'

const schema = new Schema({ nodes: { doc: { content: 'text*' }, text: {}, mention: mentionSpec } })
const chip = (id: string) => schema.nodes.mention.create({ id, label: 'made' })

let shown: MentionView[] = []
afterEach(() => {
	shown.forEach((v) => v.destroy())
	shown = []
})

function draw(source: MentionSource, id = 'page:1') {
	const v = new MentionView(chip(id), source)
	shown.push(v)
	document.body.append(v.dom)
	flushSync()
	return v.dom
}

describe('mention chip icons', () => {
	it('draws an emoji the thing has as its own icon', () => {
		const dom = draw({ search: () => [], get: () => ({ label: 'Launch plan', icon: { type: 'emoji', emoji: '🚀' } }) })
		expect(dom.querySelector('.pm-mention-icon')?.textContent).toContain('🚀')
		expect(dom.querySelector('.pm-mention-text')?.textContent).toBe('Launch plan')
	})
	it('draws again when the icon changes, from a name to an emoji and back', () => {
		let icon: string | { type: 'emoji'; emoji: string } = 'lucide:table'
		const dom = draw({ search: () => [], get: () => ({ label: 'Tasks', icon }) })
		expect(dom.querySelector('.pm-mention-icon')?.textContent).not.toContain('🗂')
		icon = { type: 'emoji', emoji: '🗂️' }
		shown[0].render()
		flushSync()
		expect(dom.querySelector('.pm-mention-icon')?.textContent).toContain('🗂')
		icon = 'lucide:table'
		shown[0].render()
		flushSync()
		expect(dom.querySelector('.pm-mention-icon')?.textContent).not.toContain('🗂')
	})
})

describe('a chip looked over again', () => {
	const watch = (dom: HTMLElement) => {
		const seen = new MutationObserver(() => {})
		seen.observe(dom, { attributes: true, characterData: true, childList: true, subtree: true })
		return seen
	}

	it('changes nothing on the page when its thing says the same', () => {
		vi.useFakeTimers({ now: new Date(2026, 4, 1, 12, 0, 0) })
		try {
			let label = 'Launch plan'
			const source: MentionSource = { search: () => [], get: () => ({ label, icon: 'lucide:table', tip: 'Page' }) }
			const [thing, day, now] = ['page:1', 'date:2026-05-01', 'date:now'].map((id) => draw(source, id))
			const before = now.textContent
			const watches = [thing, day, now].map(watch)
			vi.advanceTimersByTime(30_000)
			expect(watches.map((w) => w.takeRecords().length)).toEqual([0, 0, 0])
			vi.advanceTimersByTime(30_000)
			expect(watches.map((w) => w.takeRecords().length)).toEqual([0, 0, 1])
			expect(now.textContent).not.toBe(before)
			// A name its source told nobody about.
			label = 'Launch notes'
			vi.advanceTimersByTime(30_000)
			expect(watches.map((w) => w.takeRecords().length)).toEqual([1, 0, 0])
			expect(thing.querySelector('.pm-mention-text')?.textContent).toBe('Launch notes')
		} finally {
			vi.useRealTimers()
		}
	})

	it('is what a new chip is, whatever its thing says next', () => {
		const rng = new Rng(7)
		let info: ReturnType<MentionSource['get']> = null
		const source: MentionSource = { search: () => [], get: () => info, missing: (_id, made) => (made === 'made' ? { label: '' } : { label: 'No access', tip: 'Hidden' }) }
		const seen = (dom: HTMLElement) => [...dom.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' ') + dom.innerHTML
		const old = new MentionView(chip('page:1'), source)
		shown.push(old)
		for (let step = 0; step < 300; step++) {
			info = rng.chance(0.2) ? null : { label: rng.pick(['', 'A', 'B', '<b>', 'é 日本']), tip: rng.pick([undefined, '', 'Page', 'Task']), icon: rng.pick([undefined, 'lucide:table']) }
			const node = schema.nodes.mention.create({ id: rng.pick(['page:1', 'page:2', 'date:2026-05-01', 'date:today']), label: rng.pick(['made', '', 'C']) })
			old.update(node)
			const fresh = new MentionView(node, source)
			flushSync()
			expect(seen(old.dom)).toBe(seen(fresh.dom))
			fresh.destroy()
		}
	})
})
