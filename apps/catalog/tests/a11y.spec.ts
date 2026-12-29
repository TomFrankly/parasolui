import AxeBuilder from '@axe-core/playwright'
import { markKnown } from './known'
import { expect, test, type Page } from '@playwright/test'
import known from './a11y-known.json' with { type: 'json' }
import { eachOpened, exampleIds } from './examples'

// Every example, alone (#/solo/<entry id>), through axe: as it loads, and with each thing it
// opens open. The rules about a whole page's structure are off, since an example isn't a page,
// and the don't side of a Compare is left out, since it's wrong on purpose.
//
// a11y-known.json lists findings we know about and have a task for. A finding not on it fails;
// so does a listed one that's gone, so the list can't outlive the fix.

const PAGE_RULES = ['region', 'landmark-one-main', 'page-has-heading-one']
/** Off in axe by default: a control's name holds the words it shows, so it can be pressed by voice. */
const MORE_RULES = { 'label-content-name-mismatch': { enabled: true } }

type Known = { entry: string; rule: string; reason: string; task: string }
const knownFor = (id: string) => (known as Known[]).filter((k) => k.entry === id)

/** Waits for what the example loads on first show (an editor's code) and for every transition that ends, so axe reads the colors the page settles on, not a fade halfway. */
async function settle(page: Page) {
	await page.waitForLoadState('networkidle')
	// Only time-based ones that are playing: a scroll-driven animation ends only when its scroller does.
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((a) => a.timeline === document.timeline && a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity)
				.map((a) => a.finished.catch(() => {})),
		),
	)
}

async function axe(page: Page, state: string) {
	await settle(page)
	const { violations } = await new AxeBuilder({ page }).options({ rules: MORE_RULES }).disableRules(PAGE_RULES).exclude('[data-side="dont"]').analyze()
	return violations.flatMap((v) => v.nodes.map((n) => ({ rule: v.id, text: `${state}: ${v.id} (${v.impact}) ${n.target.join(' ')}: ${v.help}` })))
}

/** Two days before a month's end: a month grid then shows days of the next month that can be picked, which on most dates are past or out of range, and axe skips a disabled day. */
const MONTH_END = new Date('2026-12-29T12:00:00')
const runs = [
	...exampleIds.map((id) => ({ id, at: null as Date | null, when: '' })),
	...['part:calendar', 'part:datepicker'].map((id) => ({ id, at: MONTH_END, when: " at a month's end" })),
]

for (const { id, at, when } of runs) {
	test(`${id} passes axe, closed and open${when}`, async ({ page }) => {
		if (at) await page.clock.setFixedTime(at)
		await page.goto(`/#/solo/${id}`)
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)
		const found = await axe(page, 'as loaded')
		await eachOpened(page, async (name) => {
			found.push(...(await axe(page, `with "${name}" open`)))
		})

		const allowed = knownFor(id)
		const fresh = [...new Set(found.filter((f) => !allowed.some((k) => k.rule === f.rule)).map((f) => f.text))]
		const gone = allowed.filter((k) => !found.some((f) => f.rule === k.rule)).map((k) => `${k.rule} is fixed: take it off a11y-known.json`)
		expect([...fresh, ...gone], [...fresh, ...gone].join('\n')).toEqual([])
	})
}

markKnown()
