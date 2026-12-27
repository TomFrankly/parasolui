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

/**
 * The width an example gets in the docs (`::example[part:x]`): the content box of
 * `.docs-example-live` in apps/docs/src/app.css, measured in the running docs. `column` is the
 * widest it gets (`.docs-main` at --container-3xl, 768px, less its padding and the example's border
 * and padding); `phone` is the same box on a 375px-wide phone. `#/solo/<id>?width=<px>` holds an
 * example to a width.
 */
export const DOCS_WIDTH = { column: 670, phone: 271 } as const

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
 * What opened that would move the window when clicked over an installed app's title strip: a
 * popup that isn't `app-region: no-drag` (styles/app.css), so over the strip's drag region its
 * clicks drag the window instead of landing.
 */
export function dragsWindow(page: Page, popups: Locator) {
	return popups.evaluateAll((els) =>
		els
			.filter((el) => {
				const s = getComputedStyle(el)
				return (s.getPropertyValue('app-region') || s.getPropertyValue('-webkit-app-region')) !== 'no-drag'
			})
			.map((el) => `${el.getAttribute('role') ?? el.getAttribute('data-slot')} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40)}"`),
	)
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

/**
 * What in the example doesn't fit its frame (the solo page's box, held to a width) sideways: the
 * frame scrolling sideways, a box past its left or right edge that no box inside the frame clips
 * (in the docs the example's box clips, so a reader can't see it), or a control cut off by a box
 * inside it that clips without scrolling sideways, as a pane too narrow for its header does.
 */
export function overflowing(page: Page) {
	return page.getByTestId('solo').evaluate((frame) => {
		const found: string[] = []
		const f = frame.getBoundingClientRect()
		const [left, right] = [f.left + frame.clientLeft, f.left + frame.clientLeft + frame.clientWidth]
		if (frame.scrollWidth > frame.clientWidth + 1) found.push(`the example is ${frame.scrollWidth - frame.clientWidth}px wider than its ${frame.clientWidth}px frame`)
		const name = (el: Element) => {
			const slot = el.getAttribute('data-slot') ?? el.getAttribute('role') ?? el.tagName.toLowerCase()
			const label = el.getAttribute('aria-label') ?? el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 30) ?? ''
			return `${slot}${typeof el.className === 'string' && el.className ? `.${el.className.split(' ')[0]}` : ''} "${label}"`
		}
		const CONTROL = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="combobox"], [role="menuitem"]'
		// A box that clips sideways: [left, right, fine], fine when a reader can scroll to what it hides
		// or it ends its text with an ellipsis, a line cut short on purpose.
		type Clip = [number, number, boolean]
		const walk = (el: Element, clips: Clip[]) => {
			for (const child of el.children) {
				const s = getComputedStyle(child)
				// Inert is a screen that is away: a stacked shell's or MasterDetail's other one, off the side until it slides in.
				if (s.position === 'fixed' || s.display === 'none' || s.visibility === 'hidden' || child.matches('[inert]')) continue
				const r = child.getBoundingClientRect()
				const drawn = r.width > 1 && r.height > 1
				if (drawn && !clips.length && (r.left < left - 1 || r.right > right + 1)) {
					found.push(`${name(child)} reaches ${Math.round(r.left - left)}…${Math.round(r.right - left)}px in a ${Math.round(right - left)}px frame`)
					continue
				}
				if (drawn && child.matches(CONTROL) && s.position !== 'absolute') {
					// The innermost box that hides some of it decides: a reader can scroll that one to it. A
					// link that wraps is a box per line.
					const cut = [...child.getClientRects()].map((b) => clips.findLast(([l, rr]) => b.left < l - 1 || b.right > rr + 1)).find(Boolean)
					if (cut && !cut[2]) {
						found.push(`${name(child)} is cut off: ${Math.round(r.left - left)}…${Math.round(r.right - left)}px in a box clipped at ${Math.round(cut[0] - left)}…${Math.round(cut[1] - left)}px`)
						continue
					}
				}
				const x = s.overflowX
				if (x === 'visible') walk(child, clips)
				else {
					const c = child.getBoundingClientRect()
					const cl = c.left + child.clientLeft
					const scrolls = (x === 'auto' || x === 'scroll') && child.scrollWidth > child.clientWidth
					walk(child, [...clips, [cl, cl + child.clientWidth, scrolls || s.textOverflow === 'ellipsis']])
				}
			}
		}
		walk(frame, [])
		return found
	})
}
