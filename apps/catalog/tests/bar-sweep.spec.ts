import { expect, test } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { sweepBar } from '../../../packages/checks/src/bar-sweep.mjs'

// Rule 58 with the reusable sweep (@parasolui/checks/bar-sweep): the fitBar example's bar, from
// its widest to its narrowest and back, is one line with nothing cut off or overlapping, and it
// takes each of its forms on the way.
test('the fitBar example steps down through every width and back', async ({ page }) => {
	await page.goto('/#/solo/part:fitbar')
	const bar = page.getByTestId('fitbar')
	await expect(bar).toBeVisible()
	const { bad, seen } = await sweepBar(page, { bar, host: bar, from: 520, to: 200, by: 10 })
	expect(bad, seen.join(' ')).toEqual([])
	const steps = new Set(seen.map((s) => s.split('/')[1]?.replace(/!.*/, '')))
	expect([...steps].sort()).toEqual(['0', '1', '2'])
	await expect(bar).toHaveAttribute('data-step', '0')
})

// The kit's own bars fit themselves. PageHeader's actions (the room the title leaves) and
// ListToolbar step their kit parts down (short labels, icons, the switcher as a menu) with no
// snippet in the example; each sweep must pass through all four forms and come back to the first.
const kitBars = [
	{ id: 'part:pageheader', host: 'pageheader-host', bar: '.parasol-page-header-actions', from: 640, to: 360 },
	{ id: 'part:listtoolbar', host: 'listtoolbar-host', bar: '.parasol-list-toolbar', from: 780, to: 180 },
	{ id: 'part:barbutton', host: 'barbutton-bar', bar: '[data-testid="barbutton-bar"]', from: 520, to: 180 },
]
for (const k of kitBars) {
	test(`${k.id}: the kit bar steps down through every width and back`, async ({ page }) => {
		await page.goto(`/#/solo/${k.id}`)
		const host = page.getByTestId(k.host)
		await expect(host).toBeVisible()
		const bar = k.host === 'barbutton-bar' ? host : host.locator(k.bar)
		const { bad, seen } = await sweepBar(page, { bar, host, from: k.from, to: k.to, by: 10 })
		expect(bad, seen.join(' ')).toEqual([])
		const steps = new Set(seen.map((s) => s.split('/')[1]?.replace(/!.*/, '')))
		expect([...steps].sort(), seen.join(' ')).toEqual(['0', '1', '2', '3'])
		await expect(bar).toHaveAttribute('data-step', '0')
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
