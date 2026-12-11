import { readdirSync } from 'node:fs'
import { expect, type Locator, type Page } from '@playwright/test'
import { themes } from '@parasolui/tokens/themes'

// What the specs that visit every example alone (#/solo/<id>) share: the ids, and how to find
// what an example opens.

const dir = new URL('../src/examples/', import.meta.url)
const files = readdirSync(dir, { withFileTypes: true })
	.filter((d) => d.isDirectory())
	.flatMap((d) =>
		readdirSync(new URL(`${d.name}/`, dir))
			.filter((f) => f.endsWith('.svelte') && !f.endsWith('.dont.svelte'))
			.map((f) => `${d.name}:${f.slice(0, -'.svelte'.length)}`),
	)

/** Every example file's entry, then every theme's preview. */
export const exampleIds = [...files, ...themes.map((t) => `theme:${t}`)]

/** What opens: a trigger the kit marks as one, closed now. */
export const TRIGGERS = '[data-testid="solo"] :is([aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded="false"]):not([disabled], [aria-disabled="true"])'
// A kit popover's content has no role, so it's found by its slot.
const POPUPS = ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot$="-content"][data-state="open"]):visible'
/** At most this many triggers are tried per example, so one with a long list stays quick. */
export const MAX_TRIGGERS = 12

/** Marks what is on the page now, so `opened` finds only what a trigger adds (not a list always shown). */
export const markPopups = (page: Page) => page.locator(POPUPS).evaluateAll((els) => els.forEach((el) => el.setAttribute('data-smoke-before', '')))
export const opened = (page: Page) => page.locator(`${POPUPS}:not([data-smoke-before])`)

/** Each trigger in turn, opened, handed to `inspect`, then closed with Escape. Returns the triggers Escape didn't close. */
export async function eachOpened(page: Page, inspect: (name: string) => Promise<void>) {
	const stuck: string[] = []
	await markPopups(page)
	for (const trigger of (await page.locator(TRIGGERS).all()).slice(0, MAX_TRIGGERS)) {
		if (!(await trigger.isVisible())) continue
		const name = (await trigger.getAttribute('aria-label')) ?? (await trigger.textContent())?.trim().slice(0, 40) ?? ''
		await trigger.click()
		await page.waitForTimeout(250)
		await inspect(name)
		for (let i = 0; i < 3 && (await opened(page).count()); i++) {
			await page.keyboard.press('Escape')
			await page.waitForTimeout(150)
		}
		if (await opened(page).count()) stuck.push(name)
	}
	return stuck
}

/**
 * The popup surfaces on the page drawn with square corners while the theme's --radius isn't 0:
 * each popup's own box, or the nearest box around it that draws a background, edge or shadow (a
 * listbox inside a picker's card). A surface against the window's edge (a sheet) may be square.
 */
export function squareSurfaces(page: Page, popups: string | Locator = POPUPS) {
	return (typeof popups === 'string' ? page.locator(popups) : popups).evaluateAll((els) => {
		// A transparent background computes to a color whose alpha is 0.
		const drawn = (s: CSSStyleDeclaration) => !/,\s*0\)$/.test(s.backgroundColor) || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0
		const found = new Set<string>()
		for (const popup of els) {
			let surface: Element | null = popup
			while (surface && surface !== document.body && !drawn(getComputedStyle(surface))) surface = surface.parentElement
			if (!surface || surface === document.body || surface.matches('[data-testid="solo"]')) continue
			const r = surface.getBoundingClientRect()
			if (r.left <= 1 || r.top <= 1 || r.right >= innerWidth - 1 || r.bottom >= innerHeight - 1) continue
			const probe = document.createElement('div')
			probe.style.cssText = 'position: absolute; visibility: hidden; border-radius: var(--radius)'
			surface.append(probe)
			const theme = parseFloat(getComputedStyle(probe).borderTopLeftRadius)
			probe.remove()
			const s = getComputedStyle(surface)
			const corners = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(parseFloat)
			if (theme > 0 && corners.every((c) => c === 0)) found.add(`${surface.getAttribute('data-slot') ?? surface.getAttribute('role') ?? surface.className} (${popup.getAttribute('role') ?? popup.getAttribute('data-slot')} "${popup.getAttribute('aria-label') ?? ''}")`)
		}
		return [...found]
	})
}

/**
 * The opened popups a reader can't see whole: one whose surface (its drawn box, as squareSurfaces
 * finds it, since a list inside one scrolls) crosses the window's edge, or whose edges show something
 * else in the middle, as when the pane it opens in clips it or another surface covers it.
 */
export function clippedSurfaces(page: Page, popups: string | Locator = POPUPS) {
	return (typeof popups === 'string' ? page.locator(popups) : popups).evaluateAll((els) => {
		const found = new Set<string>()
		const view = document.documentElement
		const drawn = (s: CSSStyleDeclaration) => !/,\s*0\)$/.test(s.backgroundColor) || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0
		for (const popup of els) {
			let surface: Element | null = popup
			while (surface && surface !== document.body && !drawn(getComputedStyle(surface))) surface = surface.parentElement
			if (!surface || surface === document.body) continue
			const r = surface.getBoundingClientRect()
			if (!r.width || !r.height) continue
			const name = `${popup.getAttribute('data-slot') ?? popup.getAttribute('role') ?? popup.className} "${popup.getAttribute('aria-label') ?? popup.getAttribute('data-testid') ?? ''}"`
			if (r.left < 0 || r.top < 0 || r.right > view.clientWidth || r.bottom > view.clientHeight) {
				found.add(`${name} past the window's edge`)
				continue
			}
			// Each edge's middle, 2px in (a rounded corner isn't part of the box). A toast sits over
			// everything on purpose, so one there doesn't count.
			const [mx, my] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2]
			const edges = [[mx, r.top + 2], [r.right - 2, my], [mx, r.bottom - 2], [r.left + 2, my]]
			if (edges.some(([x, y]) => { const hit = document.elementFromPoint(x, y); return !hit || !(surface.contains(hit) || hit.closest('.parasol-toaster')) })) found.add(`${name} cut off or covered`)
		}
		return [...found]
	})
}

/** Unmounts the example (through an entry that doesn't exist) and mounts it again, without a reload. */
export async function remount(page: Page, id: string) {
	await page.evaluate(() => (location.hash = '#/solo/__none'))
	await expect(page.getByTestId('solo-missing')).toBeVisible()
	await page.evaluate((id) => (location.hash = `#/solo/${id}`), id)
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)
	await expect(page.getByTestId('solo-missing')).toHaveCount(0)
	await markPopups(page)
}
