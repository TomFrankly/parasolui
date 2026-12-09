import { expect, test } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { eachOpened, exampleIds, opened } from './examples'

// Every example, alone (#/solo/<entry id>): its accessibility tree as it loads, and the tree of
// each thing it opens, against a snapshot in aria.spec.ts-snapshots/. A change to a role, a name
// or a state shows up as a diff to review; `npm run test:aria -- --update-snapshots` takes it.
// Theme previews are left out: a theme changes how things look, not the tree. The clock is
// pinned, so an example that shows today (the calendar) reads the same on any day.
// The snapshots are recorded on Linux, where CI runs them. A few differ on macOS (key names
// follow the OS, and example code shows the checkout's absolute path: #40), so record changes
// on Linux too, for example in Playwright's Docker image.

const DAY = new Date('2026-06-15T12:00:00')

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unnamed'

for (const id of exampleIds.filter((id) => !id.startsWith('theme:'))) {
	test(`${id} keeps its accessibility tree`, async ({ page }) => {
		// The picture picker opens a ⋯ menu on each of its cards (up to MAX_TRIGGERS), the calendar a whole view's menus and the date picker three panels, which takes longer than one example usually may.
		if (id === 'part:picturepicker' || id === 'part:calendarof' || id === 'part:datepicker') test.slow()
		await page.clock.setFixedTime(DAY)
		await page.goto(`/#/solo/${id}`)
		const solo = page.getByTestId('solo')
		await expect(solo).toHaveAttribute('data-entry', id)
		await page.waitForTimeout(250)
		const base = slug(id)
		await expect(solo).toMatchAriaSnapshot({ name: `${base}.aria.yml` })
		const seen = new Map<string, number>()
		await eachOpened(page, async (name) => {
			const popup = opened(page).first()
			if (!(await popup.count())) return
			const key = slug(name)
			const n = (seen.get(key) ?? 0) + 1
			seen.set(key, n)
			await expect(popup).toMatchAriaSnapshot({ name: `${base}--${key}${n > 1 ? `-${n}` : ''}.aria.yml` })
		})
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
