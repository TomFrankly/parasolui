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

// A selection bar sits at a narrow pane's foot: its labels go, then icons, and it stays one line with nothing cut off.
test('part:bulkactionbar: the bar fits its pane at every width, and no row is under it', async ({ page }) => {
	await page.goto('/#/solo/part:bulkactionbar')
	const host = page.getByTestId('bulkactionbar-host')
	const bar = page.getByTestId('selection-bar')
	await expect(bar).toBeVisible()
	const { bad, seen } = await sweepBar(page, { bar, host, from: 480, to: 230, by: 10 })
	expect(bad, seen.join(' ')).toEqual([])
	expect([...new Set(seen.map((s) => s.split('/')[1]?.replace(/!.*/, '')))].sort(), seen.join(' ')).toEqual(['0', '1'])
	const [list, foot] = await Promise.all([page.getByRole('listbox').boundingBox(), bar.boundingBox()])
	expect(list!.y + list!.height).toBeLessThanOrEqual(foot!.y + 0.5)
	// ⌘A, Esc from the keys: the bar goes and the list takes its room back.
	await page.getByRole('option').first().click()
	await expect(bar).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+a')
	await expect(page.getByTestId('selection-count')).toHaveText('8 selected')
	await page.keyboard.press('Escape')
	await expect(bar).toHaveCount(0)
})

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

// A bar that starts and ends with a Select lines up by the Select's box, not the text in it.
for (const size of [
	{ name: 'desktop', width: 1280, height: 900 },
	{ name: 'phone', width: 375, height: 812 },
]) {
	test(`part:baredges: a header that starts and ends with a Select shares the edges by its box (${size.name})`, async ({ page }) => {
		await page.setViewportSize({ width: size.width, height: size.height })
		await page.goto('/#/solo/part:baredges')
		const stack = page.getByTestId('select-stack')
		const bars = stack.locator(':scope > .parasol-notice, :scope > .parasol-page-header')
		await expect(bars).toHaveCount(2)
		await expect(stack.getByRole('combobox', { name: 'Sort' })).toBeVisible()
		const problems: string[] = []
		const widest = Math.floor(await stack.evaluate((el) => el.getBoundingClientRect().width))
		for (let w = widest; w >= 320; w -= 60) {
			await stack.evaluate((el, width) => (el.style.width = `${width}px`), w)
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
			// The Notice has nothing at its end: only its start counts.
			const { bad, seen } = await barEdges(page, { bars, ends: [false, true] })
			if (bad.length) problems.push(`${w}px: ${bad.join('; ')} (${seen.join(', ')})`)
			// The header's first glyph is the Send to box's border, not the text in it.
			const box = await stack.getByRole('combobox', { name: 'Send to' }).evaluate((el) => el.getBoundingClientRect().left)
			const first = Number(seen[1].split(': ')[1].split(' ')[0])
			if (Math.abs(box - first) > 0.5) problems.push(`${w}px: the header starts at ${first}, the Send to box at ${box}`)
		}
		expect(problems, problems.join('\n')).toEqual([])
	})
}

// A tab's count never moves the tabs: loading, one figure and two take the same width; three may
// grow it. The same for a view's tab, a page's tab (PageTabs) and a SegmentedControl's.
for (const [kind, name, within] of [
	['view tab', 'Open', 'bar-stack'],
	['page tab', 'Orders', 'page-tabs'],
	['SegmentedControl tab', 'Inbox', 'folder-tabs'],
] as const) {
	test(`part:baredges: a ${kind} is as wide loading its count as with one or two figures`, async ({ page }) => {
		await page.goto('/#/solo/part:baredges')
		const tab = page.getByTestId(within).getByRole('tab', { name: new RegExp(`^${name}\\b`) })
		const widthWith = async (count: string) => {
			await page.getByRole('radio', { name: count, exact: true }).click()
			await expect(tab).toHaveAccessibleName(count === 'Loading' ? name : `${name}, ${count}`)
			// Measured once the page's fonts are in: a tab measured in the fallback font is narrower.
			await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))))
			// Once it has settled: a change of a tab's width plays out over a moment (the sliding pill's
			// motion), so read it until two reads 200ms apart agree.
			let w = -1
			await expect.poll(async () => {
				const before = w
				await page.waitForTimeout(200)
				w = await tab.evaluate((el) => el.getBoundingClientRect().width)
				return w === before
			}).toBe(true)
			const parts = await tab.evaluate((el) => [...el.children].map((c) => `${c.getAttribute('class')?.split(' ')[0] ?? c.tagName}:${Math.round(c.getBoundingClientRect().width)}${c.hasAttribute('data-wait') ? ' wait' : ''}`).join(' '))
			seen.push(`${count}: ${w} (${parts})`)
			return w
		}
		const seen: string[] = []
		const loading = await widthWith('Loading')
		expect(await widthWith('2'), seen.join('; ')).toBe(loading)
		expect(await widthWith('12'), seen.join('; ')).toBe(loading)
		expect(await widthWith('120'), seen.join('; ')).toBeGreaterThanOrEqual(loading)
	})
}

markKnown()
