/** How field types look in the UI: an icon each, and what the add menus list. */
import type { IconName } from '@parasolui/ui/icons'
import type { FieldType } from '../core/model'
import type { FieldKinds, FieldKindSpec } from '../core/kinds'
import { TYPES } from '../core/types'

export const TYPE_ICON: Record<FieldType, IconName> = {
	text: 'lucide:type',
	number: 'lucide:hash',
	date: 'lucide:calendar',
	choice: 'lucide:circle-chevron-down',
	multi: 'lucide:tags',
	checkbox: 'lucide:square-check-big',
	url: 'lucide:link',
	image: 'lucide:image',
	ref: 'lucide:at-sign',
}

/**
 * A field's icon: its kind's, when the source's registry (`kinds`) gives the kind one; else Σ for a
 * calculated field (`computed`), else its type's.
 */
export const fieldIcon = (f: { type: FieldType; computed?: string; kind?: string }, kinds?: FieldKinds): IconName =>
	(kinds?.of(f)?.icon as IconName | undefined) ?? (f.computed ? 'lucide:sigma' : TYPE_ICON[f.type])

/** What a ticked checkbox shows among a card's or list row's values: the property's own icon, else a tick. */
export const checkedIcon = (f: { icon?: string }): IconName => (f.icon as IconName | undefined) ?? 'lucide:check'

/** The types a person can add from a view. A ref field only makes sense when the app has a resolver. */
export const ADDABLE: FieldType[] = ['text', 'number', 'date', 'choice', 'multi', 'checkbox', 'url']

/** One entry of the add menus and the Type submenu: a Parasol UI type, or one of the app's kinds. */
export type AddChoice = {
	/** Unique in the list: the type's name, or `kind:` and the kind's id. */
	key: string
	label: string
	icon: IconName
	/** The type a field of it is stored as. */
	type: FieldType
	/** The app's kind, when it is one. */
	kind?: FieldKindSpec
}

/**
 * What "+", Insert, New property and the header's Type submenu list, the same in all four: Parasol UI's
 * addable types (the registry's `addTypes`, when it names them), then the registry's addable kinds
 * in the order they were added. Without a registry, Parasol UI's types.
 */
export function addChoices(kinds?: FieldKinds): AddChoice[] {
	const types = (kinds?.addTypes ?? ADDABLE).map((t): AddChoice => ({ key: t, label: TYPES[t].label, icon: TYPE_ICON[t], type: t }))
	const own = (kinds?.addable() ?? []).map((k): AddChoice => ({ key: `kind:${k.id}`, label: k.label, icon: (k.icon as IconName | undefined) ?? TYPE_ICON[k.type], type: k.type, kind: k }))
	return [...types, ...own]
}

/** Whether a field is what an entry adds: that kind, or that type with no kind the registry knows. */
export const isChoice = (c: AddChoice, f: { type: FieldType; kind?: string }, kinds?: FieldKinds): boolean => (c.kind ? kinds?.of(f)?.id === c.kind.id : !kinds?.of(f) && f.type === c.type)
