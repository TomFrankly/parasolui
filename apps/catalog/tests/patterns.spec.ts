import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'
// @ts-expect-error plain JS, no types
import { checkPattern, checkPopup, patternOf } from '../../../packages/checks/src/pattern.mjs'
import known from './patterns-known.json' with { type: 'json' }
import { exampleIds, remount } from './examples'

// Every composite and control in every example, alone (#/solo/<entry id>), against its
// WAI-ARIA pattern with @parasolui/checks' checkPattern: lists, tabs, radio groups and toolbars by
// arrows, Home and End; comboboxes, sliders, switches, checkboxes and disclosures by their
// keys; and every popup trigger by Enter, focus inside, and Escape back to the trigger. Each
// widget gets a fresh mount, so one's keys don't leave the next in another state.
//
// patterns-known.json lists problems we know about (`match` is part of the
// problem's text). One not on it fails; so does a listed one that's gone, unless it's marked
// `intermittent`: those show up in some runs and not others (#39), so only their presence is allowed.

const PER_KIND = 3
const KINDS: { kind: string; selector: string }[] = [
	{ kind: 'list', selector: '[role="listbox"], [role="tablist"], [role="radiogroup"], [role="toolbar"], [role="menubar"], [role="menu"]' },
	{ kind: 'control', selector: '[role="combobox"], [role="slider"], input[type="range"], [role="switch"], [role="checkbox"], input[type="checkbox"]' },
	{ kind: 'disclosure', selector: 'button[aria-expanded]:not([aria-haspopup]):not([role="combobox"]):not([role="tab"])' },
	{ kind: 'popup', selector: '[aria-haspopup]:not([aria-haspopup="false"]):not([role="combobox"])' },
]

type Known = { entry: string; match: string; reason: string; task: string; intermittent?: boolean }
const knownFor = (id: string) => (known as Known[]).filter((k) => k.entry === id)

const scope = (page: Page, selector: string) => page.getByTestId('solo').locator(`:is(${selector}):not([data-side="dont"] *):visible`)

async function patternFor(el: ReturnType<Page['locator']>, kind: string) {
	if (kind === 'disclosure') return 'disclosure'
	const role = await el.evaluate((n) => n.getAttribute('role') ?? (n instanceof HTMLInputElement ? (n.type === 'range' ? 'slider' : 'checkbox') : ''))
	return patternOf(role)
}

for (const id of exampleIds.filter((id) => !id.startsWith('theme:'))) {
	test(`${id} follows its patterns`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.goto(`/#/solo/${id}`)
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)

		const found: string[] = []
		for (const { kind, selector } of KINDS) {
			const count = Math.min(PER_KIND, await scope(page, selector).count())
			for (let i = 0; i < count; i++) {
				await remount(page, id)
				const el = scope(page, selector).nth(i)
				if (!(await el.count())) continue
				const problems: string[] = kind === 'popup' ? await checkPopup(page, el) : await checkPattern(page, el, await patternFor(el, kind))
				found.push(...problems)
			}
		}

		const allowed = knownFor(id)
		const fresh = [...new Set(found.filter((f) => !allowed.some((k) => f.includes(k.match))))]
		const gone = allowed.filter((k) => !k.intermittent && !found.some((f) => f.includes(k.match))).map((k) => `"${k.match}" is fixed: take it off patterns-known.json`)
		expect([...fresh, ...gone], [...fresh, ...gone].join('\n')).toEqual([])
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
