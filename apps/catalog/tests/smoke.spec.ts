import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { DOCS_WIDTH, dragsWindow, eachOpened, exampleIds, opened, overflowing, squareSurfaces } from './examples'

// Every example, alone (#/solo/<entry id>): it draws, anything in it that opens opens on screen
// (never under a title strip's drag region) and closes again with the theme's corners, and nothing reaches the console as an error. Then the
// same at the docs column's width (DOCS_WIDTH.column) and at its width on a phone (DOCS_WIDTH.phone,
// in a phone-sized window), where nothing in it may stick out sideways.

/** The window the docs' phone width (DOCS_WIDTH.phone) was measured in. */
const PHONE = { width: 375, height: 812 }

function watchConsole(page: Page) {
	const errors: string[] = []
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
	page.on('pageerror', (e) => errors.push(e.message))
	return errors
}

/**
 * What opened past the window's edge. Only the part that shows counts: a list inside a scroller (a
 * picker's long listbox) is cut to the scroller's box, which is what has to stay on screen.
 */
async function offScreen(page: Page) {
	const size = page.viewportSize()!
	return opened(page).evaluateAll(
		(els, { width, height }) =>
			els
				.map((el) => {
					const b = el.getBoundingClientRect()
					const r = { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }
					for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
						const cs = getComputedStyle(up)
						if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
						const c = up.getBoundingClientRect()
						r.left = Math.max(r.left, c.left)
						r.top = Math.max(r.top, c.top)
						r.right = Math.min(r.right, c.right)
						r.bottom = Math.min(r.bottom, c.bottom)
					}
					return { el, r }
				})
				.filter(({ r }) => r.width > 0 && (r.left < -1 || r.top < -1 || r.right > width + 1 || r.bottom > height + 1))
				.map(({ el, r }) => `${el.getAttribute('role')} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40)}" at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`),
		size,
	)
}

async function drawsOpensCloses(page: Page, id: string, width?: number) {
	const errors = watchConsole(page)
	await page.goto(`/#/solo/${id}${width ? `?width=${width}` : ''}`)
	const solo = page.getByTestId('solo')
	await expect(solo).toHaveAttribute('data-entry', id)
	await expect(page.getByTestId('solo-error')).toHaveCount(0)
	await expect(page.getByTestId('solo-missing')).toHaveCount(0)
	await expect(solo).not.toBeEmpty()

	const problems: string[] = []
	if (width) {
		await page.waitForTimeout(150)
		for (const p of await overflowing(page)) problems.push(`at ${width}px: ${p}`)
	}
	const stuck = await eachOpened(page, async (name) => {
		for (const p of await offScreen(page)) problems.push(`"${name}" opened ${p}, past the window's edge`)
		for (const p of await squareSurfaces(page, opened(page))) problems.push(`"${name}" opened ${p} with square corners`)
		for (const p of await dragsWindow(page, opened(page))) problems.push(`"${name}" opened ${p}, which a title strip's drag region would take the clicks of (no app-region: no-drag)`)
	})
	for (const name of stuck) problems.push(`"${name}" opened something Escape doesn't close`)

	expect(problems, problems.join('\n')).toEqual([])
	expect(errors, errors.join('\n')).toEqual([])
}

for (const id of exampleIds) {
	test(`${id} draws, opens and closes with no console error`, ({ page }) => drawsOpensCloses(page, id))
	test(`${id} fits the docs column`, ({ page }) => drawsOpensCloses(page, id, DOCS_WIDTH.column))
	test(`${id} fits the docs column on a phone`, async ({ page }) => {
		await page.setViewportSize(PHONE)
		await drawsOpensCloses(page, id, DOCS_WIDTH.phone)
	})
}

markKnown()
