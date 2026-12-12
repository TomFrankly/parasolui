/**
 * index.md, the agents' index a build writes beside the pages: it lists every page the build
 * publishes, and every docs page it links to is one of them. Its list is generated from nav.json, so
 * this fails only if the generator or the words above the list drift from the pages.
 */
import { describe, expect, it } from 'vitest'
import { agentsIndex, navIds, readPage, shown } from '../scripts/docs-source.mjs'

const SITE = 'https://example.test'
const BASE = '/docs/'
const built = navIds()
	.map(({ id }) => id)
	.filter((id) => {
		const page = readPage(id)
		return page && shown(page, false)
	})
const index = agentsIndex({ site: SITE, base: BASE })

describe('index.md', () => {
	it('lists every published page as Markdown', () => {
		for (const id of built) expect(index, id).toContain(`${SITE}${BASE}${id}.md`)
	})
	it('links only to pages that are published', () => {
		const linked = [...index.matchAll(/\]\(https:\/\/example\.test\/docs\/(.+?)\.md\)/g)].map((m) => m[1])
		expect(linked.length).toBeGreaterThan(0)
		for (const id of linked) expect(built, id).toContain(id)
	})
	it('starts with a title and a summary, as llms.txt does', () => {
		expect(index).toMatch(/^# .+\n\n> .+/)
	})
})
