import { flushSync } from 'svelte'
import { render, waitFor } from '@testing-library/svelte'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { CodeBlock } from './index'
import { codeLines, highlightCode } from './highlight'

beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }))

/** Each line as its runs: a colored one by its classes and text, plain text joined up. */
const drawn = (root: Element) =>
	[...root.querySelectorAll('.parasol-code-line')].map((line) => {
		const runs: string[] = []
		let plain = ''
		for (const node of line.childNodes) {
			if (node instanceof Element) {
				runs.push(plain, `${node.className}:${node.textContent}`)
				plain = ''
			} else if (node.nodeType === Node.TEXT_NODE) plain += node.textContent
		}
		return [...runs, plain].filter(Boolean)
	})

const wanted = async (code: string, language: string | null) =>
	codeLines(code, language === null ? null : await highlightCode(code, language)).map((row) => {
		const runs: string[] = []
		let plain = ''
		for (const run of row) {
			if (run.cls) {
				runs.push(plain, `${run.cls}:${run.text}`)
				plain = ''
			} else plain += run.text
		}
		return [...runs, plain].filter(Boolean)
	})

describe('CodeBlock lines', () => {
	it('colors each line, and draws plain again while new code waits for its colors', async () => {
		const first = 'const a = `x\n${1}`\n\n// done <b>'
		const { container, rerender } = render(CodeBlock, { code: first, language: 'ts' })
		expect(drawn(container)).toEqual(await wanted(first, null))
		await waitFor(() => expect(container.querySelector('[data-highlighted]')).not.toBeNull())
		expect(drawn(container)).toEqual(await wanted(first, 'ts'))

		const next = `${first}\nreturn "a"`
		await rerender({ code: next })
		await waitFor(() => expect(container.querySelector('[data-highlighted]')).not.toBeNull())
		expect(drawn(container)).toEqual(await wanted(next, 'ts'))

		await rerender({ code: 'plain', highlight: false })
		flushSync()
		expect(drawn(container)).toEqual([['plain']])
		expect(container.querySelector('pre')?.textContent).toBe('plain')
	})

	it('leaves the lines before a streamed one alone', async () => {
		const { container, rerender } = render(CodeBlock, { code: 'one\ntwo', language: 'ts', highlight: false })
		const before = [...container.querySelectorAll('.parasol-code-line')]
		const changed: Node[] = []
		const watch = new MutationObserver((records) => changed.push(...records.map((r) => r.target)))
		watch.observe(container.querySelector('code')!, { subtree: true, childList: true, characterData: true })
		await rerender({ code: 'one\ntwo three\nfour' })
		watch.takeRecords().forEach((r) => changed.push(r.target))
		expect(drawn(container)).toEqual([['one'], ['two three'], ['four']])
		expect([...container.querySelectorAll('.parasol-code-line')].slice(0, 2)).toEqual(before)
		expect(changed.some((n) => before[0].contains(n))).toBe(false)
		watch.disconnect()
	})
})
