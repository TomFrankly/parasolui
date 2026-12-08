/**
 * What the window needs of the catalog before any page opens: every entry's id, kind, name and
 * Foundations family (data/catalog-index.json, written by `npm run catalog:data` with the rest),
 * for the sidebar's counts, ⌘K's names and an address's entry. The whole of each entry is in
 * catalog.ts, which loads with the first page that shows entries: its data is 2.6 MB.
 */
import type { Hue } from '@parasolui/tokens/hues'
import type { IconName } from '@parasolui/ui/icons'
import data from './data/catalog-index.json'

export type Kind = 'part' | 'rule' | 'theme' | 'flourish' | 'token' | 'check'
/** A Foundations page: one family of tokens, shown as specimens. */
export type Family = 'colour' | 'type' | 'space' | 'radius' | 'elevation' | 'motion' | 'shape'
/** An entry as the window knows it at start. */
export type IndexEntry = { id: string; kind: Kind; name: string; family?: Family }

/** Every entry, parts first and tokens last, as in catalog.ts. */
export const index = data.entries as IndexEntry[]
export const indexById = new Map(index.map((e) => [e.id, e]))

export const KINDS: { id: Kind; label: string; one: string; icon: IconName; hue: Hue }[] = [
	{ id: 'part', label: 'Parts', one: 'Part', icon: 'lucide:puzzle', hue: 'blue' },
	{ id: 'rule', label: 'Rules', one: 'Rule', icon: 'lucide:ruler', hue: 'amber' },
	{ id: 'theme', label: 'Themes', one: 'Theme', icon: 'lucide:palette', hue: 'violet' },
	{ id: 'flourish', label: 'Flourishes', one: 'Flourish', icon: 'lucide:sparkles', hue: 'pink' },
	{ id: 'token', label: 'Tokens', one: 'Token', icon: 'lucide:hash', hue: 'green' },
	{ id: 'check', label: 'Checks', one: 'Check', icon: 'lucide:list-checks', hue: 'teal' },
]
export const kindOf = (id: Kind) => KINDS.find((k) => k.id === id)!

/** `rows`: one specimen a line (a type ramp, bars to compare); else tiles. */
export const FAMILIES: { id: Family; label: string; icon: IconName; rows?: boolean }[] = [
	{ id: 'colour', label: 'Color', icon: 'lucide:droplets' },
	{ id: 'type', label: 'Type', icon: 'lucide:type', rows: true },
	{ id: 'space', label: 'Spacing and sizes', icon: 'lucide:move-horizontal', rows: true },
	{ id: 'radius', label: 'Radius', icon: 'lucide:square' },
	{ id: 'elevation', label: 'Elevation', icon: 'lucide:layers' },
	{ id: 'motion', label: 'Motion', icon: 'lucide:zap', rows: true },
	{ id: 'shape', label: 'Shape and effects', icon: 'lucide:circle-dot' },
]
export const familyOf = (id: Family) => FAMILIES.find((f) => f.id === id)!
export const isFamily = (v: string): v is Family => FAMILIES.some((f) => f.id === v)

/** The view an entry is at home in: a token's Foundations page, else its kind's list. */
export const homeView = (e: { kind: Kind; family?: Family }): Kind | Family => (e.kind === 'token' ? e.family! : e.kind)
