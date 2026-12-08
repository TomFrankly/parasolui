/**
 * A sample page's text, made from the museum data when the page is opened. Pure: the same page
 * and data always make the same document. A page someone added starts empty (null).
 */
import type { Library } from './data'
import { aboutDoc, bookDoc, passageDoc, volumeDoc, volumesDoc, type Shelf } from './book-docs'
import { authorDoc, insideDoc, mediaDoc, samplerDoc, soonDoc, wikiDoc } from './wiki-docs'
import type { Json } from './pm'
import type { PageNode } from './tree'

export type WikiData = Library & {
	/** Each work's page once bodies.json has loaded (the passages): null until then, false when it can't load. */
	bodies?: (work: number) => Json | null | false
}

export function docFor(node: PageNode, data: WikiData): Json | null {
	const shelf: Shelf = { books: data.books, works: new Map(data.works.map((w) => [w.id, w])) }
	const book = (id: number | undefined) => (id === undefined ? undefined : data.books.find((x) => x.id === id))
	switch (node.role) {
		case 'wiki':
			return wikiDoc(data)
		case 'author':
			return authorDoc(node.author ?? '', data)
		case 'sampler':
			return samplerDoc(data)
		case 'inside':
			return insideDoc()
		case 'media':
			return mediaDoc(data)
		case 'soon':
			return soonDoc()
		case 'blank':
			return null
		case 'passage': {
			const work = node.ref !== undefined ? shelf.works.get(node.ref) : undefined
			return work ? passageDoc(work, book(node.root), data.bodies?.(work.id) ?? null) : null
		}
	}
	const own = book(node.ref)
	if (!own) return null
	switch (node.role) {
		case 'book':
			return bookDoc(own, shelf)
		case 'volumes':
			return volumesDoc(own, shelf)
		case 'volume': {
			const root = book(node.root)
			return root ? volumeDoc(own, root, shelf) : null
		}
		case 'about':
			return aboutDoc(own, shelf)
	}
}

/** One work's page out of bodies.json (`{ <work id>: doc }`), or null when it has none. */
export function bodyFrom(bodies: unknown, work: number): Json | null {
	const doc = (bodies as Record<string, Json> | null)?.[String(work)]
	return doc?.type === 'doc' ? doc : null
}
