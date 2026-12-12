/**
 * Every docs page reads into the editor and writes back as the same Markdown, byte for byte: Edit
 * opens a page with the editor's reader and Save writes it with its writer, so a page nobody
 * changed is never rewritten by a save. A page that fails here is written in a form the editor
 * doesn't keep; write it the way the failure's diff shows.
 */
import { describe, expect, it } from 'vitest'
import { writeMarkdown } from '@parasolui/editor/markdown'
import { generatedOf, navIds, readPage } from '../scripts/docs-source.mjs'
import { docsSchema, readBody } from './markdown'

const ids = navIds()
	.map((p) => p.id)
	.filter((id) => !generatedOf(id))

describe('docs pages survive Edit and Save unchanged', () => {
	it('has pages', () => {
		expect(ids.length).toBeGreaterThan(0)
		expect(readBody('x').type.schema).toBe(docsSchema)
	})
	it.each(ids)('%s', (id) => {
		const page = readPage(id)
		expect(page, `docs/nav.json lists ${id}, which has no file`).not.toBeNull()
		expect(writeMarkdown(readBody(page.body))).toBe(page.body)
	})
})
