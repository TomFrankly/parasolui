// The JSON a page editor hands back is known again when it comes back through the app's deep
// state (closing a typed-in page once read its whole JSON through a state proxy).
import { describe, expect, it } from 'vitest'
import { schema } from '../presets/page'
import { docJSON } from './read'
import { handedDoc, handedRaw, markHanded } from './handed'

const doc = schema.node('doc', null, [schema.node('paragraph', { id: 'a' }, [schema.text('Hello')])])

describe('handed JSON', () => {
	it('comes back plain from a deep state proxy, with the document it was made from', () => {
		const json = markHanded(docJSON(doc), doc)
		const bodies = $state<Record<string, unknown>>({})
		bodies.row = json
		const back = bodies.row
		expect(back).not.toBe(json) // a proxy
		expect(handedRaw(back)).toBe(json)
		expect(handedDoc(handedRaw(back))).toBe(doc)
	})

	it('saves the same: the mark is not part of the JSON', () => {
		const plain = docJSON(doc)
		const json = markHanded(docJSON(doc), doc)
		expect(JSON.stringify(json)).toBe(JSON.stringify(plain))
		expect(structuredClone(json)).toEqual(plain)
		expect($state.snapshot(json)).toEqual(plain)
		expect(Object.keys(json)).toEqual(Object.keys(plain))
	})

	it('is another page once the app changed it in place, plain or in its state', () => {
		const p = (id: string, text: string) => ({ type: 'paragraph', attrs: { id }, content: [{ type: 'text', text }] })
		type Page = { content: ReturnType<typeof p>[] }
		const changes: Record<string, (page: Page) => void> = {
			'a block for another': (page) => page.content.splice(0, 1, p('a', 'Hello there')),
			'one more': (page) => page.content.push(p('b', 'More')),
			'one less': (page) => page.content.pop(),
			'another list': (page) => (page.content = [p('a', 'Hello there')]),
		}
		for (const [name, change] of Object.entries(changes)) {
			const json = markHanded(docJSON(doc), doc) as unknown as Page
			change(json)
			expect(handedRaw(json), name).toBeUndefined()
			const kept = $state({ page: markHanded(docJSON(doc), doc) as unknown as Page })
			change(kept.page)
			expect(handedRaw(kept.page), name).toBeUndefined()
			const read = $state({ page: markHanded(docJSON(doc), doc) as unknown as Page })
			// Read whole, it's still the page handed over; a word changed deep inside, it isn't.
			JSON.stringify(read.page)
			expect(handedDoc(handedRaw(read.page)), name).toBe(doc)
			read.page.content[0].content[0].text = 'Bye'
			expect(handedRaw(read.page), name).toBeUndefined()
		}
	})

	it('knows nothing of JSON it never handed', () => {
		const bodies = $state<Record<string, unknown>>({ row: docJSON(doc) })
		expect(handedRaw(bodies.row)).toBeUndefined()
		expect(handedRaw(null)).toBeUndefined()
		expect(handedDoc(undefined)).toBeUndefined()
	})
})
