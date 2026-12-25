// The marks look.css's Islands draws cards from: the row with a docked pane in it, and each element beside its panes.
import { afterEach, describe, expect, it } from 'vitest'
import { markDockRow } from './dockRow.svelte'

const undo: (() => void)[] = []
afterEach(() => {
	for (const u of undo.splice(0)) u()
	document.body.replaceChildren()
})
const el = (cls = '') => Object.assign(document.createElement('div'), { className: cls })
function row(...children: Element[]) {
	const r = document.body.appendChild(el())
	r.append(...children)
	return r
}
/** The marks are what `[data-parasol-dock-row] > :not(.parasol-dock)` would find, whatever happened. */
const sameAsAsked = () => expect([...document.querySelectorAll('[data-parasol-dock-beside]')]).toEqual([...document.querySelectorAll('[data-parasol-dock-row] > :not(.parasol-dock)')])

describe('markDockRow', () => {
	it('marks what sits beside the panes, not the panes, until the last pane goes', () => {
		const main = el(), start = el('parasol-dock'), end = el('parasol-dock')
		main.append(el())
		const r = row(start, main, end)
		const one = markDockRow(r), two = markDockRow(r)
		expect(r.hasAttribute('data-parasol-dock-row')).toBe(true)
		expect([...document.querySelectorAll('[data-parasol-dock-beside]')]).toEqual([main])
		one()
		sameAsAsked()
		two()
		expect(document.querySelector('[data-parasol-dock-beside], [data-parasol-dock-row]')).toBeNull()
	})

	it('hears of elements added, moved and taken away later', async () => {
		const main = el(), late = el(), pane = el('parasol-dock')
		const a = row(main, pane), b = row(el(), el('parasol-dock'))
		undo.push(markDockRow(a), markDockRow(b))
		a.append(late, el('parasol-dock'), 'text')
		await Promise.resolve()
		expect(late.hasAttribute('data-parasol-dock-beside')).toBe(true)
		sameAsAsked()
		b.append(late)
		await Promise.resolve()
		sameAsAsked()
		document.body.append(late)
		await Promise.resolve()
		expect(late.hasAttribute('data-parasol-dock-beside')).toBe(false)
		sameAsAsked()
	})

	it('leaves no mark on an element taken away as the last pane goes', () => {
		const main = el(), r = row(main, el('parasol-dock'))
		const stop = markDockRow(r)
		main.remove()
		stop()
		expect(main.hasAttribute('data-parasol-dock-beside')).toBe(false)
	})

	it('any order of rows, panes and elements comes out as the selector it stands for', async () => {
		let seed = 7
		const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n
		const rows = [row(), row(), row()]
		rows[0].append(rows[2])
		const live: (() => void)[] = []
		for (let i = 0; i < 2000; i++) {
			const r = rows[pick(3)]
			const kids = [...r.children].filter((c) => !rows.includes(c as HTMLDivElement))
			const what = pick(6)
			if (what === 0) live.push(markDockRow(r))
			else if (what === 1) live.splice(pick(live.length || 1), 1)[0]?.()
			else if (what === 2) r.append(el(pick(3) ? '' : 'parasol-dock'))
			else if (what === 3) kids[pick(kids.length || 1)]?.remove()
			else if (what === 4 && kids.length) rows[pick(2)].prepend(kids[pick(kids.length)])
			else if (kids.length > 12) r.replaceChildren(...rows.filter((x) => x.parentElement === r))
			if (pick(3)) {
				await Promise.resolve()
				sameAsAsked()
			}
		}
		for (const stop of live) stop()
		expect(document.querySelector('[data-parasol-dock-beside], [data-parasol-dock-row]')).toBeNull()
	})
})
