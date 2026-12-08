/**
 * The token checks, live: every rule that checks itself (checks.ts), in every theme, against the
 * draft. `broken` is what the draft made fail, which is what stops a save.
 */
import { themeInfo } from '@parasolui/tokens/themes'
import snapshot, { type CodeChecks } from 'virtual:code-checks'
import { tokens, type Entry } from './catalog'
import { broken, colours, runChecks, type ThemeFinding } from './checks'
import { draft } from './draft.svelte'
import { cssColor } from './live'

/** Old names last: a failure reads better against `surface.bg-0` than its legacy twin. */
const tidy = (list: ThemeFinding[]) => [...list].sort((a, b) => Number(a.on.includes('legacy.')) - Number(b.on.includes('legacy.')))

class Checks {
	#files?: ThemeFinding[]
	/** As the token files stand, without the draft. */
	get files(): ThemeFinding[] {
		return (this.#files ??= runChecks({ tokens, themes: themeInfo }))
	}
	/** With the draft laid over the files. */
	now = $derived(draft.count ? runChecks({ tokens, themes: themeInfo, edits: draft.edits, parse: cssColor }) : this.files)
	failing = $derived(tidy(this.now.filter((f) => !f.pass)))
	/** Passing in the files, failing with the draft. */
	broken = $derived(draft.count ? tidy(broken(this.files, this.now)) : [])

	/** parasol-check over this repo's code: as it was when the catalog started, then as `refresh` finds it. */
	code = $state.raw<CodeChecks>(snapshot)
	/** Run the lints again (the dev server does it; a built catalog keeps what it was built with). */
	async refresh() {
		if (!import.meta.env.DEV) return
		try {
			const res = await fetch('/__catalog/code-checks')
			const body = await res.json()
			if (res.ok && body.byLint) this.code = body
		} catch {
			// The dev server is away: what we have stands.
		}
	}
}

export type Status = { tone: 'ok' | 'error' | 'warn' | 'neutral'; label: string; failing: number; baselined: number; total?: number }

/** Where a check stands right now: the token checks with the draft, the lints as last run. */
export function statusOf(e: Entry): Status {
	if (e.check?.source === 'tokens') {
		const mine = checks.now.filter((f) => f.check === e.check!.id)
		const failing = mine.filter((f) => !f.pass).length
		return { tone: failing ? 'error' : 'ok', label: failing ? 'Fails' : 'Passes', failing, baselined: 0, total: mine.length }
	}
	const lint = checks.code.byLint[e.check?.id ?? '']
	const failing = lint?.failing.length ?? 0
	const baselined = lint?.baselined.length ?? 0
	if (failing) return { tone: e.check?.level === 'warn' ? 'warn' : 'error', label: e.check?.level === 'warn' ? 'Warns' : 'Fails', failing, baselined }
	return { tone: baselined ? 'neutral' : 'ok', label: baselined ? 'Holds' : 'Passes', failing, baselined }
}

/** A status in a few words; `short` for a list row. */
export function statusLine(e: Entry, short = false): string {
	const s = statusOf(e)
	if (e.check?.source === 'tokens' && short) return s.failing ? `${s.failing.toLocaleString()} fail` : 'Passes'
	if (e.check?.source === 'tokens') return s.failing ? `${s.failing.toLocaleString()} of ${s.total!.toLocaleString()} pairs fail` : `${s.total!.toLocaleString()} pairs pass`
	if (s.failing) return `${s.failing.toLocaleString()} new${s.baselined && !short ? `, ${s.baselined.toLocaleString()} in the baseline` : ''}`
	if (short) return s.baselined ? `${s.baselined.toLocaleString()} in baseline` : 'Passes'
	return s.baselined ? `Nothing new, ${s.baselined.toLocaleString()} in the baseline` : 'Passes'
}

export const checks = new Checks()

/** A token's colour in a theme as `#rrggbb` (its transparency dropped), the draft included; null when it can't be read. */
export function hexIn(path: string, theme: string): string | null {
	const c = colours({ tokens, edits: draft.edits, parse: cssColor })(theme)(path)
	return c ? `#${[c.r, c.g, c.b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}` : null
}

/** `12 checks`, `1 check`. */
export const countOf = (n: number) => (n === 1 ? '1 check' : `${n.toLocaleString()} checks`)
/** `Nord Dark`, or `3 themes`. */
export function themesOf(findings: ThemeFinding[]): string {
	const ids = [...new Set(findings.map((f) => f.theme))]
	return ids.length === 1 ? themeInfo[ids[0] as keyof typeof themeInfo].label : `${ids.length} themes`
}
