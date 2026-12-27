import { afterEach, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import Rows from './ContextRowsFixture.test.svelte'

let app: Record<string, unknown> | undefined
afterEach(async () => {
	if (app) await unmount(app)
	app = undefined
	document.body.replaceChildren()
})

it('draws the row its menu opens for, and the one it leaves, whatever the length of the list', async () => {
	for (const n of [10, 200]) {
		let drawn = 0
		app = mount(Rows, { target: document.body, props: { n, seen: { get drawn() { return drawn++, '' } } } })
		flushSync()
		expect(drawn).toBe(n)
		const row = (i: number) => document.querySelector<HTMLElement>(`[data-row="${i}"]`)!
		const press = (i: number) => {
			drawn = 0
			row(i).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 }))
			flushSync()
			expect([...document.querySelectorAll('[data-row][data-state="open"]')]).toEqual([row(i)])
			return drawn
		}
		expect(press(3)).toBe(1)
		expect(press(5)).toBe(2)
		await unmount(app)
		app = undefined
		document.body.replaceChildren()
	}
})
