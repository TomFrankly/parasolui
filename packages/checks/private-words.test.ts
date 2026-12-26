// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { findWords, loadWords } from './src/private-words.mjs'

describe('private words', () => {
	it('finds a word on any line, case ignored, and reports its number in the list, not the word', () => {
		expect(findWords('one\nThe Zebra ran\nzebras and yaks', ['zebra', 'yak'])).toEqual([
			{ line: 2, word: 1 },
			{ line: 3, word: 1 },
			{ line: 3, word: 2 },
		])
		expect(findWords('nothing here', ['zebra'])).toEqual([])
	})

	it('reads the env var first, then the file, and skips blanks and # comments', () => {
		const dir = mkdtempSync(join(tmpdir(), 'pw-'))
		const file = join(dir, 'words.txt')
		writeFileSync(file, '# names\nZebra\n\n  yak \n')
		expect(loadWords({ PRIVATE_WORDS: 'Okapi\n' })).toEqual(['okapi'])
		expect(loadWords({ PRIVATE_WORDS_FILE: file })).toEqual(['zebra', 'yak'])
		expect(loadWords({ PRIVATE_WORDS_FILE: join(dir, 'none.txt') })).toBeNull()
	})
})

describe('a run with no list', () => {
	const home = mkdtempSync(join(tmpdir(), 'pw-home-'))
	afterAll(() => rmSync(home, { recursive: true, force: true }))
	const MAIN = { CI: 'true', GITHUB_REF: 'refs/heads/main' }
	/** The check as a step runs it, with this environment and a home folder that has no list. */
	const run = (env: Record<string, string>) => {
		const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, 'bin/private-words.mjs')], { cwd: import.meta.dirname, env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ...env }, encoding: 'utf8' })
		return { status, said: stdout + stderr }
	}

	it('fails on a push to main, naming the missing secret', () => {
		// GitHub gives a step an empty string for a secret that isn't set.
		for (const PRIVATE_WORDS of ['', '\n', '# only a note\n']) {
			const { status, said } = run({ ...MAIN, PRIVATE_WORDS })
			expect(status, JSON.stringify(PRIVATE_WORDS)).toBe(1)
			expect(said).toContain('repository secret PRIVATE_WORDS is missing or empty')
		}
	})

	it('skips, and passes, everywhere else', () => {
		const skips: Record<string, Record<string, string>> = {
			'a pull request, a fork’s too': { ...MAIN, GITHUB_REF: 'refs/pull/7/merge', PRIVATE_WORDS: '' },
			'a push to another branch': { ...MAIN, GITHUB_REF: 'refs/heads/main-menu', PRIVATE_WORDS: '' },
			'a laptop': {},
			'check:design on main, which is never given the secret': MAIN,
		}
		for (const [where, env] of Object.entries(skips)) {
			const { status, said } = run(env)
			expect([status, said], where).toEqual([0, expect.stringContaining('skipped')])
		}
	})

	it('has the list on main when the secret is set', () => {
		const { status, said } = run({ ...MAIN, PRIVATE_WORDS: `no-file-holds-${'this'.repeat(3)}` })
		expect([status, said]).toEqual([0, expect.stringContaining('none holds a private word')])
	})

	it('is given the secret by CI’s own step for it', () => {
		const ci = readFileSync(join(import.meta.dirname, '../../.github/workflows/ci.yml'), 'utf8')
		expect(ci).toMatch(/run: node packages\/checks\/bin\/private-words\.mjs\n\s+env:\n\s+PRIVATE_WORDS: \$\{\{ secrets\.PRIVATE_WORDS \}\}/)
	})
})
