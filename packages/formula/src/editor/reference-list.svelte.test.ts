// The list keeps its rows between keys: what it shows must still be what a new list would.
import { describe, expect, it } from 'vitest'
import { flushSync, mount, unmount, type ComponentProps } from 'svelte'
import { builtinFormulaRegistry } from '..'
import FormulaReferenceList from './FormulaReferenceList.svelte'
import { formulaListBlocks, listKeeper, referenceRows } from './referenceFilter'

const noop = () => {}
type Props = ComponentProps<typeof FormulaReferenceList>

function drawn(props: Props) {
	const target = document.createElement('div')
	document.body.append(target)
	const list = mount(FormulaReferenceList, { target, props })
	flushSync()
	return { target, done: () => (unmount(list), target.remove()) }
}

/** The list's HTML, its attributes by name (a kept row gets some later than a new one does). */
function html(target: HTMLElement): string {
	const copy = target.cloneNode(true) as HTMLElement
	for (const el of copy.querySelectorAll('*')) {
		const all = [...el.attributes].map(({ name, value }) => [name, value]).sort(([a], [b]) => (a < b ? -1 : 1))
		for (const [name] of all) el.removeAttribute(name)
		for (const [name, value] of all) el.setAttribute(name, value)
	}
	return copy.innerHTML.replace(/<!--.*?-->/g, '')
}

const rowsFor = (word: string, name: string, value = 'Tides') =>
	referenceRows({
		context: { mode: 'word', word },
		receiverType: null,
		variables: ['Title', name, 'Title'].map((n, i) => ({ key: `p${i}`, name: n, value: i ? '' : value, ref: { id: `p${i}`, name: n } })),
		registry: builtinFormulaRegistry,
	})

describe('the reference list', () => {
	it('shows what a new list would after any run of changes', () => {
		const keep = listKeeper()
		const words = ['', 't', 'ti', 'up', 'zzz', 'date']
		const first = formulaListBlocks(rowsFor('', 'Year'), {}, false)
		const props: Props = $state({ blocks: first, highlight: 0, query: '', onToggle: noop, onHighlight: noop, onInsert: noop, onDocs: noop, listId: 'x' })
		const kept = drawn(props)
		let seed = 11
		const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
		for (let step = 0; step < 20; step++) {
			const word = words[next(words.length)]
			const rows = rowsFor(word, next(2) ? 'Year' : 'Era', next(2) ? 'Tides' : '')
			const collapsed: Record<string, boolean> = next(3) ? {} : { [first[0].section]: true }
			const plain = formulaListBlocks(rows, collapsed, !!word)
			const count = plain.flatMap((block) => block.rows).length
			const highlight = count ? next(Math.min(count, 12)) : -1
			props.blocks = keep.blocks(formulaListBlocks(keep.rows(rows), collapsed, !!word))
			props.highlight = highlight
			props.query = word
			props.info = next(4) > 0
			flushSync()
			// The focus ring says how the highlight came, which a new list can't know.
			const now = html(kept.target).replaceAll(' data-ring="true"', '')
			const fresh = drawn({ ...props, blocks: plain })
			expect(now, `step ${step}`).toBe(html(fresh.target))
			fresh.done()
		}
		kept.done()
	})

	it('moves the highlight by redrawing the two rows it touches', async () => {
		const props: Props = $state({ blocks: formulaListBlocks(rowsFor('', 'Year'), {}, false), highlight: 1, query: '', onToggle: noop, onHighlight: noop, onInsert: noop, onDocs: noop })
		const { target, done } = drawn(props)
		const rows = [...target.querySelectorAll('.row')]
		expect(rows.length).toBeGreaterThan(50)
		await Promise.resolve()
		const touched = new Set<Element>()
		const watch = new MutationObserver((list) => list.forEach((m) => touched.add((m.target as Element).closest('.row')!)))
		watch.observe(target, { subtree: true, childList: true, attributes: true })
		props.highlight = 5
		flushSync()
		for (const m of watch.takeRecords()) touched.add((m.target as Element).closest('.row')!)
		expect(touched).toEqual(new Set([rows[1], rows[5]]))
		expect([...target.querySelectorAll('.info button')].map((b) => b.closest('.row'))).toEqual([rows[5]])
		watch.disconnect()
		done()
	})

	it('follows the pointer back to a row it was on before a click filtered the list', () => {
		const keep = listKeeper()
		const listed = (word: string) => keep.blocks(formulaListBlocks(keep.rows(rowsFor(word, 'Year')), {}, !!word))
		const took: string[] = []
		const rowOf = (name: string) => [...target.querySelectorAll<HTMLElement>('.row')].find((row) => row.textContent?.includes(name))!
		const props: Props = $state({ blocks: listed('date'), highlight: 0, query: 'date', onToggle: noop, onInsert: noop, onDocs: noop, onHighlight: (index) => took.push(target.querySelector(`[data-index="${index}"]`)!.textContent!.trim()) })
		const { target, done } = drawn(props)
		let at = 5000
		const point = (name: string) => {
			at += 50
			rowOf(name).dispatchEvent(new MouseEvent('pointermove', { bubbles: true, cancelable: true, screenX: at, screenY: at, clientX: at, clientY: at }))
		}
		point('dateAdd')
		point('dateAdd')
		const row = rowOf('dateAdd')
		expect(took).toHaveLength(1)
		props.blocks = listed('da')
		props.query = 'da'
		flushSync()
		expect(rowOf('dateAdd')).toBe(row)
		point('dateAdd')
		expect(took).toHaveLength(2)
		expect(took[1]).toBe(took[0])
		done()
	})
})
