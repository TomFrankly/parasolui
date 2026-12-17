import { expect, test, type Page } from '@playwright/test'

// DataTable's default column sizes (dataTable.ts gridTracks): a column without a width is as wide
// as its widest cell, up to the cap, and a column of numbers lines its header up with its digits:
// the label, or after it what the example's `header` adds (an icon button, lined up by its glyph).
// Checked in two themes and at each density, since the cell padding comes from density tokens.

const THEMES = ['', 'nordDark']
const DENSITIES = ['', 'desktop', 'large']

type Measure = {
	columns: { label: string; width: number; content: number; truncated: string[] }[]
	cap: number
	ends: { label: string; header: number; more: boolean; cells: number[] }[]
}

const measure = (page: Page, density: string) =>
	page.getByRole('grid').evaluate((grid, density): Measure => {
		if (density) grid.parentElement!.setAttribute('data-parasol-density', density)
		const heads = [...grid.querySelectorAll<HTMLElement>('[role="columnheader"]')]
		const rows = [...grid.querySelectorAll<HTMLElement>('[role="row"]')].slice(1)
		const cellsOf = (i: number) => rows.map((r) => r.querySelectorAll<HTMLElement>('[role="gridcell"]')[i]!)
		const pad = (el: HTMLElement) => {
			const s = getComputedStyle(el)
			return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight)
		}
		const outer = (el: HTMLElement) => {
			const s = getComputedStyle(el)
			return el.scrollWidth + parseFloat(s.marginLeft) + parseFloat(s.marginRight)
		}
		// The width a cell's content asks for: its text's full width (and margins) plus the cell's padding,
		// and in a header what the app adds after the label (`header`, an info button).
		const wants = (el: HTMLElement) => {
			const inner = el.querySelector<HTMLElement>('button, span') ?? el
			const more = el.querySelector<HTMLElement>(':scope > .parasol-table-th-more')
			return outer(inner) + (more && more.offsetWidth ? outer(more) : 0) + pad(el)
		}
		// The cap: --parasol-table-column-max where an app sets it, else 24em of the table's text.
		const probe = document.createElement('div')
		probe.style.width = 'var(--parasol-table-column-max, 24em)'
		probe.style.position = 'absolute'
		grid.append(probe)
		const cap = probe.getBoundingClientRect().width
		probe.remove()
		const columns = heads.map((h, i) => {
			const cells = [h, ...cellsOf(i)]
			const truncated = cells
				.flatMap((c) => [...c.querySelectorAll<HTMLElement>('span')])
				.filter((s) => s.scrollWidth > s.clientWidth + 1)
				.map((s) => s.textContent ?? '')
			return { label: h.textContent!.trim(), width: h.getBoundingClientRect().width, content: Math.max(...cells.map(wants)), truncated }
		})
		const ends = heads
			.map((h, i) => ({ h, i }))
			.filter(({ h }) => h.dataset.align === 'end')
			.map(({ h, i }) => {
				// The last thing in the header: what `header` adds (an icon button's glyph), else the label.
				const glyph = h.querySelector<SVGElement>('.parasol-table-th-more [data-slot="button"] svg')
				const label = h.querySelector('span')!
				return {
					label: label.textContent!.trim(),
					header: (glyph ?? label).getBoundingClientRect().right,
					more: !!glyph,
					cells: cellsOf(i).map((c) => c.querySelector('span')!.getBoundingClientRect().right),
				}
			})
		return { columns, cap, ends }
	}, density)

for (const theme of THEMES) {
	for (const density of DENSITIES) {
		test.describe(`DataTable columns (${theme || 'default theme'}, ${density || 'default density'})`, () => {
			test.beforeEach(async ({ page }) => {
				await page.goto(`/#/solo/part:datatable${theme ? `?theme=${theme}` : ''}`)
				await expect(page.getByRole('grid')).toBeVisible()
			})

			test('columns follow their content up to the cap, and nothing truncates when there is room', async ({ page }) => {
				const m = await measure(page, density)
				expect(m.cap).toBeGreaterThan(0)
				for (const c of m.columns) {
					expect(c.truncated, `${c.label}: truncated cells`).toEqual([])
					expect(c.width, `${c.label}: wider than its content`).toBeLessThanOrEqual(Math.min(c.content, m.cap) + 1)
					expect(c.width, `${c.label}: wider than the cap`).toBeLessThanOrEqual(m.cap + 1)
				}
			})

			test("a column of numbers lines its header up with its digits' right edge", async ({ page }) => {
				const m = await measure(page, density)
				expect(m.ends.length).toBeGreaterThan(0)
				// The example's Captures column has a control after its label: that is what ends on the digits.
				expect(m.ends.some((e) => e.more)).toBe(true)
				for (const e of m.ends) for (const right of e.cells) expect(Math.abs(e.header - right), e.label).toBeLessThanOrEqual(1)
			})
		})
	}
}
