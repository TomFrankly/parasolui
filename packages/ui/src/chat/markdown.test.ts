import { describe, expect, it } from 'vitest'
import { inlineHtml, MarkdownReader, parseMarkdown, safeHref } from './markdown'
import { answers, random } from './streamed.test-helper'

describe('chat markdown', () => {
	it('escapes HTML before adding marks', () => {
		expect(inlineHtml('<img src=x onerror=alert(1)> **bold**')).toBe('&lt;img src=x onerror=alert(1)&gt; <strong>bold</strong>')
	})

	it('keeps code spans literal', () => {
		expect(inlineHtml('use `**not bold** <b>` here')).toBe('use <code>**not bold** &lt;b&gt;</code> here')
	})

	it('links only to http(s) and mailto', () => {
		expect(inlineHtml('[ok](https://a.com/x?y=1&z=2)')).toBe(
			'<a href="https://a.com/x?y=1&amp;z=2" target="_blank" rel="noopener noreferrer">ok</a>',
		)
		expect(inlineHtml('[bad](javascript:alert(1))')).not.toContain('href')
		expect(safeHref('data:text/html,hi')).toBeNull()
	})

	it('italic, struck and bold', () => {
		expect(inlineHtml('*a* _b_ ~~c~~ __d__')).toBe('<em>a</em> <em>b</em> <s>c</s> <strong>d</strong>')
		expect(inlineHtml('snake_case_name 2 * 3 * 4')).toBe('snake_case_name 2 * 3 * 4')
	})

	it('reads blocks', () => {
		const blocks = parseMarkdown('# Title\n\nOne\ntwo\n\n- a\n  - a1\n- b\n\n1. x\n2. y\n\n> quoted\n\n---\n\n```ts\nconst a = 1\n```')
		expect(blocks.map((b) => b.type)).toEqual(['h', 'p', 'list', 'list', 'quote', 'hr', 'code'])
		expect(blocks[1]).toEqual({ type: 'p', html: 'One<br>two' })
		const list = blocks[2].type === 'list' ? blocks[2].list : null
		expect(list?.items.map((i) => i.html)).toEqual(['a', 'b'])
		expect(list?.items[0].children?.items[0].html).toBe('a1')
		expect(blocks[3].type === 'list' && blocks[3].list.ordered).toBe(true)
		expect(blocks[6]).toEqual({ type: 'code', lang: 'ts', text: 'const a = 1', open: false })
	})

	it('an unclosed fence (still streaming) is a code block to the end', () => {
		expect(parseMarkdown('```\nline 1\nline 2')).toEqual([{ type: 'code', lang: '', text: 'line 1\nline 2', open: true }])
	})

	it('reads a table with alignment', () => {
		const [table] = parseMarkdown('| Name | Size |\n|:--|--:|\n| a | 1 |\n| b |')
		expect(table).toEqual({ type: 'table', head: ['Name', 'Size'], align: ['left', 'right'], rows: [['a', '1'], ['b', '']] })
	})
})

describe('an answer made to break the page', () => {
	it('reads quotes nested without end', () => {
		expect(JSON.stringify(parseMarkdown('>'.repeat(6000) + ' x'))).toContain('x')
	})

	it('reads a long run of spaces at once', () => {
		const spaces = ' '.repeat(1500)
		const from = performance.now()
		parseMarkdown(`# a${spaces}x`)
		parseMarkdown(`|a|\n|--|${spaces}x`)
		expect(performance.now() - from).toBeLessThan(1000)
	})

	it('takes no placeholder of its own from the text', () => {
		const code = '`' + 'z'.repeat(1000) + '`'
		expect(inlineHtml(code + '\u00000\u0000'.repeat(1000)).length).toBeLessThan(5000)
		expect(inlineHtml('\u00017\u0001')).not.toContain('undefined')
	})

	it('still reads headings and tables as written', () => {
		expect(parseMarkdown('## Title ##  ')).toEqual([{ type: 'h', level: 2, html: 'Title' }])
		for (const line of ['|--|--|', '| :--: | --- |', '--|--', '|--|-|']) expect(parseMarkdown(`|a|b|\n${line}`)[0].type, line).toBe('table')
		for (const line of ['|a|--|', '||--|', '--', '|-|-|']) expect(parseMarkdown(`|a|b|\n${line}`)[0].type, line).not.toBe('table')
	})
})

describe('MarkdownReader', () => {
	it('reads an answer that grows, or is rewritten, as parseMarkdown reads the whole of it', () => {
		const next = random(7)
		for (let text of answers(next, 60)) {
			const reader = new MarkdownReader()
			for (let end = 0; end <= text.length; end += 1 + next(15)) {
				if (!next(80)) {
					text = text.slice(0, next(end + 1)) + answers(next, 1)[0]
					end = Math.min(end, text.length)
				}
				const shown = text.slice(0, end)
				const read = reader.read(shown)
				if (JSON.stringify(read) !== JSON.stringify(parseMarkdown(shown))) expect(read, shown).toEqual(parseMarkdown(shown))
			}
		}
	})

	it('hands back the same object for a block that is settled, and a new one once it changes', () => {
		const reader = new MarkdownReader()
		const [first] = reader.read('One\n\nTwo\n\nThr')
		const grown = reader.read('One\n\nTwo\n\nThree\n\nFour')
		expect(grown[0]).toBe(first)
		expect(reader.read('One\n\nTwo\n\nThree\n\nFour more')[1]).toBe(grown[1])
		expect(reader.read('Won\n\nTwo\n\nThree')[0]).toEqual({ type: 'p', html: 'Won' })
		// A list ends at the line after it, so a rewrite of that line opens it again.
		reader.read('- a\nx\n')
		expect(reader.read('- a\n- b\n')).toEqual(parseMarkdown('- a\n- b\n'))
	})
})
