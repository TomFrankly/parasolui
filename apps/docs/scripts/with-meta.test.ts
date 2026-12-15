import { describe, expect, it } from 'vitest'
import { parseMeta, splitPage, withMeta } from './docs-source.mjs'

const head = '---\ntitle: Quick start\nsummary: Run the starter app.\ncode: [apps/starter]\nstatus: draft\n---\n\n'

describe('withMeta', () => {
	it('changes the edited fields in place and keeps the rest byte for byte', () => {
		const out = withMeta(head, { title: 'Start here', status: 'ready' })
		expect(out).toBe('---\ntitle: Start here\nsummary: Run the starter app.\ncode: [apps/starter]\nstatus: ready\n---\n\n')
	})

	it('adds a missing summary before the closing line, and removes an empty one', () => {
		const bare = '---\ntitle: A\nstatus: ready\n---\n\n'
		expect(withMeta(bare, { summary: 'One line.' })).toBe('---\ntitle: A\nstatus: ready\nsummary: One line.\n---\n\n')
		expect(withMeta(head, { summary: '  ' })).not.toContain('summary:')
	})

	it('quotes a value YAML would read otherwise, and parseMeta reads it back', () => {
		for (const title of ['Tabs: the basics', "Don't #1", '- a list?', 'Say "hi": now']) {
			const out = withMeta(head, { title })
			expect(parseMeta(splitPage(`${out}body`).head.slice(4, -6)).title).toBe(title)
		}
	})

	it('joins a title typed over several lines into one', () => {
		expect(withMeta(head, { title: 'Two\nlines' })).toContain('title: Two lines\n')
	})

	it('refuses an empty title and an unknown status', () => {
		expect(() => withMeta(head, { title: '' })).toThrow('title')
		expect(() => withMeta(head, { status: 'published' })).toThrow('status')
	})
})
