// What a rule's value picker lists and names, against the plain way: make every row, then look the picked ones up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TagOption } from '@parasolui/ui/tag-picker'
import type { Field } from '../core/model'
import { refInfo, refResolver, setRefResolver } from '../core/refs'
import { THIS_PAGE, THIS_PAGE_LABEL } from '../core/view'
import { choiceRows, joinPicked, pickedChoices, pickedLabel, refRow, refRows, refThings } from './pick-values'

afterEach(() => setRefResolver(null))

/** The same numbers each run. */
function random(seed: number) {
	let x = seed
	return (m: number) => ((x = (x * 48271) % 2147483647), x % m)
}
const pickFrom = <T>(r: (m: number) => number, all: T[]): T => all[r(all.length)]

function plainChoices(f: Field): TagOption[] {
	const groups = (f.optionGroups ?? []).filter((g) => (f.options ?? []).some((o) => o.group === g.id))
	return [...groups.map((g) => ({ id: `group:${g.id}`, label: g.label, hue: g.hue, note: 'Group' })), ...(f.options ?? []).map((o) => ({ id: o.id, label: o.label, hue: o.hue }))] as TagOption[]
}
function plainRefs(f: Field, picked: string[], page?: string): TagOption[] | undefined {
	const r = refResolver()
	const list = r?.groupList?.(f.refKinds) ?? r?.search?.('', f.refKinds).map((h) => h.id)
	if (!list?.length && !page && !picked.includes(THIS_PAGE)) return undefined
	const things = (list ?? []).filter((id) => id !== THIS_PAGE)
	const all = [...(page || picked.includes(THIS_PAGE) ? [THIS_PAGE] : []), ...things, ...picked.filter((id) => id !== THIS_PAGE && !things.includes(id))]
	return all.map((id) => (id === THIS_PAGE ? { id, label: THIS_PAGE_LABEL, ...(page ? {} : { note: 'No page here' }) } : { id, label: refInfo(id).name || id }))
}

describe('a choice rule', () => {
	it('lists its groups and options, and names the picked ones as the list does', () => {
		for (let seed = 1; seed <= 1500; seed++) {
			const r = random(seed)
			// Few ids, so there are repeats, options named like groups and groups nothing is in.
			const ids = ['a', 'b', 'c', 'group:g', 'group:h', '']
			const f = {
				id: 'f',
				name: 'F',
				type: 'choice',
				options: r(9) ? Array.from({ length: r(7) }, (_, i) => ({ id: pickFrom(r, ids), label: `O${i}`, ...(r(2) ? { hue: 'red' } : {}), ...(r(2) ? { group: pickFrom(r, ['g', 'h', 'lost']) } : {}) })) : undefined,
				optionGroups: r(3) ? Array.from({ length: r(4) }, (_, i) => ({ id: pickFrom(r, ['g', 'h', 'i']), label: `G${i}`, ...(r(2) ? { hue: 'blue' } : {}) })) : undefined,
			} as Field
			const rows = plainChoices(f)
			expect(choiceRows(f)).toEqual(rows)
			const picked = Array.from({ length: r(5) }, () => pickFrom(r, [...ids, 'group:i', 'gone']))
			expect(pickedChoices(f, picked)).toEqual(picked.map((id) => rows.find((x) => x.id === id)).filter((x) => !!x))
			for (const id of picked) if (!id.startsWith('group:')) expect(pickedLabel(f, id)).toBe(f.options?.find((o) => o.id === id)?.label ?? '')
		}
	})
})

describe('a ref rule', () => {
	it('lists its things, This Page and picks that left the list, and names the picked ones as the list does', () => {
		const f = { id: 'f', name: 'F', type: 'ref' } as Field
		for (let seed = 1; seed <= 1500; seed++) {
			const r = random(seed)
			const all = ['t:1', 't:2', 't:3', 't:4', THIS_PAGE]
			const list = [...new Set(Array.from({ length: r(6) }, () => pickFrom(r, all)))]
			const how = r(4)
			setRefResolver(how === 3 ? null : { resolve: (id) => (id === 't:4' ? null : { name: id === 't:3' ? '' : `Thing ${id}`, kind: 't' }), ...(how === 0 ? { groupList: () => list } : how === 1 ? { search: () => list.map((id) => ({ id, name: id, kind: 't' })) } : {}) })
			const picked = [...new Set(Array.from({ length: r(4) }, () => pickFrom(r, [...all, 't:gone'])))]
			const page = r(2) ? 't:1' : undefined
			const rows = plainRefs(f, picked, page)
			expect(refRows(f, picked, page)).toEqual(rows)
			if (rows) expect(picked.map((id) => refRow(id, page))).toEqual(picked.map((id) => rows.find((x) => x.id === id)))
		}
	})

	it('keeps the same rows as things are picked, so the list is made once', () => {
		const resolve = vi.fn((id: string) => ({ name: id, kind: 't' }))
		setRefResolver({ resolve, groupList: () => ['t:1', 't:2'] })
		const things = refThings({ id: 'f', name: 'F', type: 'ref' })!
		const rows = things.map((id) => refRow(id))
		resolve.mockClear()
		expect(joinPicked(rows, new Set(things), ['t:2'])).toBe(rows)
		expect(joinPicked(rows, new Set(things), ['t:gone'])).toHaveLength(3)
		expect(resolve).toHaveBeenCalledTimes(1)
	})
})
