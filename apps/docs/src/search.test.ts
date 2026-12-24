// Docs search gives what a plain search of the same pages gives, and doesn't make every result's preview.
import { expect, it } from 'vitest'
import { searchDocs, type SearchPage } from './search'

let seed = 4
const r = (m: number) => ((seed = (seed * 48271) % 2147483647), seed % m)
const WORDS = ['Table', 'board', 'KEYS', 'the', 'ΟΔΟΣ', 'İstanbul', 'straße', '😀', 'é', 'e\u0301', '$effect', 'a.b*', 'שלום']
const text = (n: number, join = ' ') => Array.from({ length: r(n) }, () => WORDS[r(WORDS.length)]).join(join)
const page = (i: number): SearchPage => ({
	id: `p${i}`,
	section: `S${i % 3}`,
	title: text(3),
	summary: text(5),
	href: `/p${i}/`,
	headings: Array.from({ length: r(4) }, (_, k) => ({ text: text(4), id: `h${k}` })),
	text: Array.from({ length: r(7) }, () => text(6)).join('\n'),
})

/** What the search means, said plainly: [id, preview] in order. */
function plain(pages: SearchPage[], query: string) {
	const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
	const has = (s: string) => terms.every((t) => s.toLowerCase().includes(t))
	const preview = (p: SearchPage, of: string[]) => {
		const lines = p.text.split('\n')
		const at = of.length ? lines.findIndex((l) => of.some((t) => l.toLowerCase().includes(t))) : 0
		const from = Math.max(0, at - 1)
		return lines.slice(from, from + 4).join('\n')
	}
	if (!terms.length) return pages.map((p) => [`doc:${p.id}`, preview(p, [])])
	const found: [number, string, string][] = []
	pages.forEach((p, i) => {
		const rank = has(p.title) ? 0 : has(p.summary) ? 2 : has(`${p.title} ${p.summary} ${p.text}`) ? 3 : null
		if (rank !== null) found.push([rank * 1000 + i, `doc:${p.id}`, preview(p, terms)])
		for (const h of p.headings) if (has(h.text)) found.push([1000 + i, `doc:${p.id}#${h.id}`, preview(p, h.text.toLowerCase().split(/\s+/).filter(Boolean))])
	})
	return found.sort((a, b) => a[0] - b[0]).map(([, id, body]) => [id, body])
}

it('finds the same pages and headings, in the same order, with the same previews', () => {
	for (let run = 0; run < 60; run++) {
		const pages = Array.from({ length: r(12) }, (_, i) => page(i))
		for (let k = 0; k < 20; k++) {
			const w = WORDS[r(WORDS.length)]
			const query = ['', ' ', w, w.slice(0, 1 + r(w.length)), w.toUpperCase(), `${w}  ${WORDS[r(WORDS.length)]} `, 'none'][r(7)]
			expect(searchDocs(pages, query, () => {}).map((i) => [i.id, i.preview!.body]), JSON.stringify(query)).toEqual(plain(pages, query))
		}
	}
})

it('makes a preview when it is read, once', () => {
	let reads = 0
	const pages = Array.from({ length: 30 }, (_, i) => Object.defineProperty({ ...page(i), title: 'Table' }, 'text', { get: () => (reads++, 'one\ntable') }))
	const found = searchDocs(pages, 'table', () => {}).filter((i) => !i.id.includes('#'))
	reads = 0
	expect(found).toHaveLength(30)
	expect([found[4].preview!.body, found[4].preview!.body]).toEqual(['one\ntable', 'one\ntable'])
	expect(reads).toBe(1)
})
