// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { createVitest } from 'vitest/node'
import { nearLimit, timeLimits } from './vitest-time-limits'

it('names a test over half of its time limit, and no other', () => {
	expect(nearLimit('a', 2501, 5000)).toBe('a: 2,501 ms of 5,000')
	expect(nearLimit('a', 2500, 5000)).toBeNull()
	expect(nearLimit('a', 2501, 60_000)).toBeNull()
	// No limit, and a skipped test.
	expect(nearLimit('a', 2501, 0)).toBeNull()
	expect(nearLimit('a', undefined, 5000)).toBeNull()
})

it('lists them once at the end of a run, against each test’s own limit, and the run still passes', async () => {
	// In the repo, where its tests find Vitest.
	const root = mkdtempSync(join(import.meta.dirname, 'node_modules/.time-limits-'))
	onTestFinished(() => rmSync(root, { recursive: true, force: true }))
	const wait = '() => new Promise((done) => setTimeout(done, 300))'
	writeFileSync(join(root, 'some.check.js'), `import { it } from 'vitest'\nit('near', ${wait}, 500)\nit('far', ${wait}, 60_000)\nit.skip('skipped', ${wait}, 500)\n`)
	const said: string[] = []
	const vitest = await createVitest('test', { root, config: false, watch: false, include: ['*.check.js'], reporters: [timeLimits((text) => said.push(text))] })
	onTestFinished(() => vitest.close())
	const { testModules } = await vitest.start()
	expect(testModules.map((m) => m.state())).toEqual(['passed'])
	expect(said).toHaveLength(1)
	expect(said[0].match(/^ {2}.*$/gm)).toEqual([expect.stringMatching(/^ {2}some\.check\.js > near: \d+ ms of 500$/)])
})
