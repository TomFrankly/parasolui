import { describe, expect, it } from 'vitest'
import { codeLines, type CodeRun } from './highlight'
import { keepLines } from './keep-lines'

describe('keepLines', () => {
	it('gives the new lines exactly, each unchanged one as the array it was', () => {
		const a = codeLines('one\ntwo\nthree', null)
		const b = codeLines('one\ntwo!\nthree\nfour', null)
		const kept = keepLines(a, b)
		expect(kept).toEqual(codeLines('one\ntwo!\nthree\nfour', null))
		expect(kept.map((line, i) => line === a[i])).toEqual([true, false, true, false])
	})

	it('reads as the new lines whatever came before (seeded)', () => {
		let seed = 7
		const rnd = (n: number) => (seed = (seed * 1664525 + 1013904223) >>> 0) % n
		const words = ['a', '', 'b\n', '\n', 'é', '👩‍💻', ' ', 'const']
		const lines = (): CodeRun[][] => {
			const code = Array.from({ length: rnd(9) }, () => words[rnd(words.length)]).join('')
			const at = rnd(code.length + 1)
			const cls = ['', 'hljs-keyword', 'hljs-string'][rnd(3)]
			return rnd(2) ? codeLines(code, null) : codeLines(code, { type: 'root', children: [{ type: 'text', value: code.slice(0, at) }, { type: 'element', tagName: 'span', properties: { className: [cls] }, children: [{ type: 'text', value: code.slice(at) }] }] })
		}
		let last: CodeRun[][] = []
		for (let i = 0; i < 2000; i++) {
			const next = lines()
			const plain = JSON.stringify(next)
			last = keepLines(last, next)
			if (JSON.stringify(last) !== plain) expect(JSON.stringify(last)).toBe(plain)
		}
	})
})
