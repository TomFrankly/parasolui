// The new-app script makes a copy of the starter that differs in each of the four things two apps
// can't share. It runs against a throwaway copy of apps/, never the repo's own.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error: a plain .mjs script, no types
import { makeApp, titleOf } from './new-app.mjs'

const repo = join(import.meta.dirname, '..')
let root = ''

function fakeRepo() {
	root = mkdtempSync(join(tmpdir(), 'new-app-'))
	cpSync(join(repo, 'apps', 'starter'), join(root, 'apps', 'starter'), { recursive: true, filter: (s) => !/node_modules|dist/.test(s) })
	return root
}
const read = (...path: string[]) => readFileSync(join(root, ...path), 'utf8')

afterEach(() => root && rmSync(root, { recursive: true, force: true }))

describe('new-app', () => {
	it('titles a name', () => {
		expect(titleOf('my-notes')).toBe('My Notes')
	})

	it('copies the starter and changes its name, port, saved-theme key and title', () => {
		fakeRepo()
		const made = makeApp({ root, name: 'my-notes' })
		expect(made).toEqual({ dir: 'apps/my-notes', port: 5400, title: 'My Notes' })
		expect(JSON.parse(read('apps/my-notes/package.json')).name).toBe('my-notes')
		expect(read('apps/my-notes/vite.config.ts')).toContain('|| 5400')
		expect(read('apps/my-notes/vite.config.ts')).not.toContain('5345')
		expect(read('apps/my-notes/src/theme-options.ts')).toContain("APP_KEY = 'my-notes'")
		expect(read('apps/my-notes/index.html')).toContain('<title>My Notes</title>')
		expect(read('apps/my-notes/src/App.svelte')).not.toContain('Parasol Starter')
		expect(read('apps/starter/vite.config.ts')).toContain('5345')
	})

	it('takes a port no other app uses', () => {
		fakeRepo()
		makeApp({ root, name: 'one' })
		expect(makeApp({ root, name: 'two' }).port).toBe(5401)
	})

	it('refuses a name that is taken or not a package name', () => {
		fakeRepo()
		expect(() => makeApp({ root, name: 'starter' })).toThrow(/already exists/)
		expect(() => makeApp({ root, name: 'My App' })).toThrow(/can't be an app's name/)
	})

	it('says so when the starter no longer has what it changes', () => {
		fakeRepo()
		writeFileSync(join(root, 'apps/starter/index.html'), '<title>Something else</title>')
		expect(() => makeApp({ root, name: 'x' })).toThrow(/update tools\/new-app.mjs/)
	})
})
