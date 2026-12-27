// @vitest-environment node
/** What `::file[path]` may show: a file in the repo that git keeps, and nothing else on the machine. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { REPO, fileRegion } from './docs-source.mjs'

// A folder beside the repo whose name starts with the repo's.
const beside = mkdtempSync(`${REPO.slice(0, -1)}-file-region-`)
writeFileSync(join(beside, 'secret.txt'), 'not yours')
const ignored = join(REPO, `.env.file-region-${process.pid}`)
writeFileSync(ignored, 'KEY=made-up')
afterAll(() => {
	rmSync(beside, { recursive: true, force: true })
	rmSync(ignored, { force: true })
})

describe('::file', () => {
	it('shows a file in the repo', () => {
		expect(fileRegion('package.json').code).toContain('"workspaces"')
	})
	it('refuses a file outside it', () => {
		for (const path of [`../${basename(beside)}/secret.txt`, `docs/../../${basename(beside)}/secret.txt`, '../../../../../../../../etc/hosts']) expect(() => fileRegion(path), path).toThrow(/isn't a file in the repo/)
	})
	it('refuses a file git ignores, such as .env', () => {
		expect(() => fileRegion(basename(ignored))).toThrow(/isn't a file in the repo/)
	})
})
