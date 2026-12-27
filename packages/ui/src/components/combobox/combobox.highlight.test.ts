// An arrow key wakes the row the highlight left and the one it reached, however many options there are.
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import Combobox from './combobox.svelte'
import { setKitHost } from '../../host'

const read = vi.hoisted(() => ({ signals: 0 }))
vi.mock('svelte/internal/client', async (real) => {
	const svelte = await real<{ get(...a: unknown[]): unknown }>()
	return { ...svelte, get: (...a: unknown[]) => (read.signals++, svelte.get(...a)) }
})

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(cleanup)
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

/** The signals read for five arrow keys, with `count` options. */
async function arrows(count: number) {
	render(Combobox, { open: true, search: true, items: Array.from({ length: count }, (_, i) => `Option ${i}`), key: (o: unknown) => o as string, label: (o: unknown) => o as string, onSelect: () => {} } as never)
	await settle()
	const input = document.querySelector<HTMLInputElement>('input[role=combobox]')!
	const active = () => document.getElementById(input.getAttribute('aria-activedescendant')!)?.textContent?.trim()
	const from = Number(active()!.split(' ')[1])
	read.signals = 0
	for (let i = 1; i <= 5; i++) {
		await fireEvent.keyDown(input, { key: 'ArrowDown' })
		await tick()
		expect(active()).toBe(`Option ${from + i}`)
		expect([...document.querySelectorAll('[role=option][data-highlighted]')].map((o) => o.textContent?.trim())).toEqual([active()])
	}
	const { signals } = read
	cleanup()
	return signals
}

it('does as much for an arrow key with 150 options as with 20', async () => {
	const few = await arrows(20)
	expect(few).toBeGreaterThan(0)
	expect(await arrows(150)).toBeLessThanOrEqual(few + 5)
})

it('does as much for an arrow key with 4,000 options as with 200, past where the list draws a part of them', async () => {
	expect(await arrows(4000)).toBeLessThanOrEqual((await arrows(200)) + 5)
})
