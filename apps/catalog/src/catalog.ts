/**
 * The catalog's data: one entry for every piece of the kit, generated from the repo by
 * scripts/build-data.mjs (`npm run catalog:data`). Never edited by hand.
 */
import type { Theme } from '@parasolui/tokens/themes'
import type { IconName } from '@parasolui/ui/icons'
import type { Family, Kind } from './catalog-index'
import data from './data/catalog.json'
import tokenData from './data/tokens.json'

// The kinds, the Foundations families and an entry's home view are in catalog-index.ts, which the
// window loads at start without this file's data.
export { FAMILIES, KINDS, familyOf, homeView, isFamily, kindOf, type Family, type Kind } from './catalog-index'

/** One value when every theme has the same, else theme → value. */
export type PerTheme<T> = T | Partial<Record<Theme, T>>

export type Entry = {
	id: string
	kind: Kind
	name: string
	group: string
	summary: string
	origin: string
	number?: number
	/** part */
	import?: string
	also?: string[]
	/** rule */
	date?: string
	body?: string
	/** The longer explanation, from docs/rules/<N>.md. */
	explain?: string
	/** theme */
	theme?: Theme
	icon?: IconName
	scheme?: 'light' | 'dark'
	credit?: string
	seed?: string
	/** flourish */
	state?: 'On' | 'Off' | 'Proposed'
	applies?: string[]
	code?: string
	ios?: string
	/** token: `name` is its CSS custom property, `path` its place in the token JSON. */
	path?: string
	family?: Family
	tier?: 'primitive' | 'semantic' | 'component'
	type?: string
	themed?: boolean
	values?: PerTheme<string>
	/** Its value at desktop density, when that differs. */
	desktop?: string
	/** The token it is a plain alias of. */
	aliasOf?: PerTheme<string>
	/** Every token its value is built from (paths). */
	refs?: PerTheme<string[]>
	file?: string
	/** The file that sets it, relative to the token folder; per theme when the themes differ. */
	src?: string
	files?: PerTheme<string>
	/** The file that sets its desktop-density value, when it has its own. */
	desktopFile?: string
	deprecated?: boolean | string
	contrast?: { min: number; on: string }
	knob?: string
	derive?: string
	settleMs?: number
	/** Kit files that name it. */
	usedIn?: string[]
	/** Design rules that name it; for a check, the rules it enforces. */
	rules?: number[]
	/** check: where it runs (the token files, or parasol-check over source code) and how hard it fails. */
	/** check (a lint): code it flags and the same thing done right, in a file of this name. */
	sample?: { file: string; bad: string; good: string }
	check?: { source: 'tokens' | 'code'; id: string; level: 'error' | 'warn'; kit?: boolean; anyRepo?: string }
}

export const tokens = tokenData.entries as Entry[]
export const entries = [...(data.entries as Entry[]), ...tokens]
export const byId = new Map(entries.map((e) => [e.id, e]))
export const tokenByPath = new Map(tokens.map((t) => [t.path!, t]))

/** A per-theme field's value in one theme. */
export function per<T>(v: PerTheme<T> | undefined, theme: Theme): T | undefined {
	if (v === undefined || typeof v !== 'object' || Array.isArray(v)) return v as T | undefined
	return (v as Partial<Record<Theme, T>>)[theme]
}

/** What a search looks through. */
export const haystack = new Map(entries.map((e) => [e.id, `${e.name} ${e.path ?? ''} ${e.also?.join(' ') ?? ''} ${e.group} ${e.summary} ${e.import ?? ''} ${e.origin} ${e.number ? `#${e.number}` : ''}`.toLowerCase()]))

/** Where most entries came from (scripts/build-data.mjs): the rest are tagged with their own origin. */
export const KIT_ORIGIN = (() => {
	const counts = new Map<string, number>()
	for (const e of entries) counts.set(e.origin, (counts.get(e.origin) ?? 0) + 1)
	return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
})()
