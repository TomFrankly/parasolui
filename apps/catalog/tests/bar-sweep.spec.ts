import { expect, test } from '@playwright/test'
import { markKnown } from './known'
import { barEdges, sweepBar } from '@parasolui/checks/bar-sweep'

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

// In a DesktopShell page, stacked bars share both edges with no page CSS, at every width.
for (const size of [
	{ name: 'desktop', width: 1280, height: 900 },
	{ name: 'phone', width: 375, height: 812 },
]) {
	test(`part:baredges: the stacked bars share their edges at every width (${size.name})`, async ({ page }) => {
		await page.setViewportSize({ width: size.width, height: size.height })
		await page.goto('/#/solo/part:baredges')
		const stack = page.getByTestId('bar-stack')
		await expect(stack.getByTestId('toolbar')).toBeVisible()
		const bars = stack.locator(':scope > .parasol-notice, :scope > .parasol-page-header, :scope > [data-testid="page-tabs"], :scope [data-testid="toolbar"]')
		await expect(bars).toHaveCount(4)
		const widest = Math.floor((await stack.evaluate((el) => el.getBoundingClientRect().width)))
		const problems: string[] = []
		for (const count of ['2', 'Loading']) {
			await page.getByRole('radio', { name: count, exact: true }).click()
			for (let w = widest; w >= 320; w -= 60) {
				await stack.evaluate((el, width) => (el.style.width = `${width}px`), w)
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
				const { bad, seen } = await barEdges(page, { bars, ends: [true, true, false, true] })
				if (bad.length) problems.push(`${w}px, count ${count}: ${bad.join('; ')} (${seen.join(', ')})`)
			}
		}
		expect(problems, problems.join('\n')).toEqual([])
	})
}

// A view tab's count never moves the tabs: loading, one figure and two take the same width; three may grow it.
test('part:baredges: a view tab is as wide loading its count as with one or two figures', async ({ page }) => {
	await page.goto('/#/solo/part:baredges')
	const tab = page.getByTestId('bar-stack').getByRole('tab', { name: /^Open\b/ })
	const widthWith = async (count: string) => {
		await page.getByRole('radio', { name: count, exact: true }).click()
		await expect(tab).toHaveAccessibleName(count === 'Loading' ? 'Open' : `Open, ${count}`)
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
		return tab.evaluate((el) => el.getBoundingClientRect().width)
	}
	const loading = await widthWith('Loading')
	expect(await widthWith('2')).toBe(loading)
	expect(await widthWith('12')).toBe(loading)
	expect(await widthWith('120')).toBeGreaterThanOrEqual(loading)
})

markKnown()
