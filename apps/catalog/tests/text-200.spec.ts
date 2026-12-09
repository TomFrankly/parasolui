import { expect, test } from '@playwright/test'
import { fixmeKnown } from './fixme'

// Survives 200% text (flourish 45, WCAG 1.4.4): the parts that hold labels and values, alone
// (#/solo/<id>) in a 360px box with the page's text at 200%, as Chrome's font size setting makes
// it. Rows grow instead of clipping: no line is shorter than its text (wrapped lines would run into
// each other), no label or value is squeezed to nothing or spills into its neighbour, and nothing
// with text is cut off. ListPane's rows are one height by design (their rowHeight is in rem, so
// they grow with the text as a whole) and may end a title in "…".

// Not part:listrows: its example draws a data view in a fixed 250px box, which at 200% text is a
// 125px list; WCAG's reflow line is 320px.
const PARTS = ['part:detailfields', 'part:detailfield', 'part:detailsection', 'part:settingrow', 'part:listrow']

for (const id of PARTS) {
	test(`${id} survives 200% text`, async ({ page }) => {
		await page.goto(`/#/solo/${id}`)
		const solo = page.getByTestId('solo')
		await expect(solo).toHaveAttribute('data-entry', id)
		await page.evaluate(() => {
			document.documentElement.style.fontSize = '200%'
			document.querySelector<HTMLElement>('[data-testid="solo"]')!.style.width = '360px'
		})
		await page.waitForTimeout(300)

		const problems = await solo.evaluate((root) => {
			const out: string[] = []
			const name = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].filter((c) => !c.startsWith('s-')).join('.')} "${el.textContent!.trim().slice(0, 24)}"`
			for (const el of root.querySelectorAll<HTMLElement>('*')) {
				if (el.closest('.sr-only, .parasol-list-row, [aria-hidden="true"]')) continue
				const text = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())
				if (!text || !el.getClientRects().length) continue
				const cs = getComputedStyle(el)
				const size = parseFloat(cs.fontSize)
				const line = parseFloat(cs.lineHeight)
				if (!Number.isNaN(line) && line < size) out.push(`${name(el)}: line ${line}px under its ${size}px text`)
				if (el.scrollWidth > el.clientWidth + 1 && !el.matches('.parasol-tag')) out.push(`${name(el)}: ${cs.overflowX === 'visible' ? 'spills' : 'is cut off'} (${el.scrollWidth} in ${el.clientWidth}px)`)
				if (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1) out.push(`${name(el)}: cut off at the bottom`)
			}
			for (const el of root.querySelectorAll('dt, dd, .parasol-setting-label, .parasol-setting-control')) {
				if (getComputedStyle(el).display === 'contents') continue
				if (el.getBoundingClientRect().width < parseFloat(getComputedStyle(el).fontSize)) out.push(`${name(el)}: squeezed to ${Math.round(el.getBoundingClientRect().width)}px`)
			}
			return out
		})
		expect(problems, problems.join('\n')).toEqual([])
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
