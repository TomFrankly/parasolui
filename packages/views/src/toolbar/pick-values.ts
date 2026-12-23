/**
 * What a choice or ref rule's value picker lists, and how the picked rows become the rule's value.
 * A rule holds one option (or thing) as a string, as it always has, and several as a list.
 *
 * A choice field's picker lists its groups of options first (Field.optionGroups, picked as
 * `group:<id>`, core/types' GROUP_ARG), then its options. A ref field's lists every thing its
 * resolver offers as a group (RefResolver.groupList, else what its search lists with no query), by
 * name, after This Page where the view sits on a page.
 */
import type { TagOption } from '@parasolui/ui/tag-picker'
import type { Choice, ChoiceGroup, Field, Value } from '../core/model'
import { GROUP_ARG, optionOf } from '../core/types'
import { refInfo, refResolver } from '../core/refs'
import { THIS_PAGE, THIS_PAGE_LABEL } from '../core/view'

/** The ids a rule's value holds: none, one, or a list. */
export const pickedIds = (v: Value): string[] => (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : [])

/** Picked ids as a rule's value: nothing as null, one as itself, several as a list. */
export const asRuleValue = (ids: string[]): Value => (ids.length === 0 ? null : ids.length === 1 ? ids[0] : ids)

const groupRow = (g: ChoiceGroup): TagOption => ({ id: GROUP_ARG + g.id, label: g.label, hue: g.hue, note: 'Group' })
const optionRow = (o: Choice): TagOption => ({ id: o.id, label: o.label, hue: o.hue })

/** A choice rule's rows: each group of options that holds any (noted "Group"), then the options. */
export function choiceRows(f: Field): TagOption[] {
	const held = f.optionGroups?.length ? new Set(f.options?.map((o) => o.group)) : null
	return [...(f.optionGroups ?? []).filter((g) => held!.has(g.id)).map(groupRow), ...(f.options ?? []).map(optionRow)]
}

/** The things a ref field can point at, by id (This Page aside), or undefined when the resolver can't list any. */
export function refThings(f: Field): string[] | undefined {
	const r = refResolver()
	const list = r?.groupList?.(f.refKinds) ?? r?.search?.('', f.refKinds).map((h) => h.id)
	return list?.length ? list.filter((id) => id !== THIS_PAGE) : undefined
}

/** One thing's row. */
export const refRow = (id: string, page?: string): TagOption => (id === THIS_PAGE ? { id, label: THIS_PAGE_LABEL, ...(page ? {} : { note: 'No page here' }) } : { id, label: refInfo(id).name || id })

/**
 * A ref rule's rows: the things the field can point at, or undefined when the resolver can't list
 * them (the rule then takes a typed name). On a view that sits on a page (`page`, ViewConfig.page),
 * This Page comes first (core/view THIS_PAGE, Notion's "This page"): the page the view is on,
 * whichever it is. Elsewhere it's listed only while the rule holds it, so it can be unpicked.
 */
export function refRows(f: Field, picked: string[] = [], page?: string): TagOption[] | undefined {
	const things = refThings(f)
	if (!things && !page && !picked.includes(THIS_PAGE)) return undefined
	return joinPicked((things ?? []).map((id) => refRow(id)), new Set(things), picked, page)
}

/**
 * The things' rows (`rows`, whose ids are `things`) with what a rule adds to them: This Page first,
 * and last a thing picked before it left the list (deleted, renamed away), so it can be unpicked.
 * With nothing to add, the same array, so a pick doesn't make the list again.
 */
export function joinPicked(rows: TagOption[], things: ReadonlySet<string>, picked: string[], page?: string): TagOption[] {
	const here = !!page || picked.includes(THIS_PAGE)
	const gone = picked.filter((id) => id !== THIS_PAGE && !things.has(id))
	return here || gone.length ? [...(here ? [refRow(THIS_PAGE, page)] : []), ...rows, ...gone.map((id) => refRow(id))] : rows
}

/** The rows of a choice rule's picked ids, as choiceRows has them, without making the list. */
export function pickedChoices(f: Field, ids: string[]): TagOption[] {
	return ids.flatMap((id) => {
		const g = id.startsWith(GROUP_ARG) ? f.optionGroups?.find((g) => GROUP_ARG + g.id === id && f.options?.some((o) => o.group === g.id)) : undefined
		if (g) return [groupRow(g)]
		const o = optionOf(f, id)
		return o ? [optionRow(o)] : []
	})
}

/** The label a picked id reads as: a group's or an option's, or a thing's name (This Page by that name). */
export function pickedLabel(f: Field, id: string): string {
	if (id === THIS_PAGE) return THIS_PAGE_LABEL
	if (f.type === 'ref') return refInfo(id).name || id
	if (id.startsWith(GROUP_ARG)) return f.optionGroups?.find((g) => GROUP_ARG + g.id === id)?.label ?? ''
	return optionOf(f, id)?.label ?? ''
}
