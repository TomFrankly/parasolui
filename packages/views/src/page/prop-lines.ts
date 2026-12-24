/**
 * A row's properties as the kit's list (DetailFields), for its page and its property groups. Every
 * value of a row is read again when any of them is written, so a line that reads as it did is the
 * same object as before: typing in the title or in one property draws that one, not all of them.
 */
import type { DetailField } from '@parasolui/ui/desktop'
import { isOverride, type CellData, type Field, type Value } from '../core/model'
import { copyValueText } from '../core/commands'
import type { ViewModel } from '../view-model.svelte'

export type PropLine = DetailField & {
	field: Field
	data: CellData
	/** A calculated value that's empty: its own snippet draws "Empty", at the values' inset. */
	none: boolean
}

/** Types whose value has controls of its own. A picture too: in a button its double-click would edit, not open it large (rule 96). */
const LIVE = new Set(['checkbox', 'url', 'email', 'phone', 'ref', 'image'])
const empty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length)

/** A picture the source can store (`putImage`) is changed in place: dropped, pasted or picked. */
export const pictureSlot = (vm: ViewModel, f: Field) => f.type === 'image' && !f.computed && !!vm.source.putImage

/** Reads as it did. A list or a rich value never does: a source may have changed it in place. */
const plain = (v: Value | undefined) => v === null || typeof v !== 'object'
const sameData = (a: CellData, b: CellData) => plain(b.value) && plain(b.formula) && Object.is(a.value, b.value) && a.origin === b.origin && Object.is(a.formula, b.formula) && a.error === b.error

/** Reads the lines of `vm`'s row, keeping each that hasn't changed since the last read. `calculated`: a value is always drawn by the caller's snippet, Empty too. */
export function propLines(vm: () => ViewModel, row: () => string, calculated = false) {
	let was = new Map<string, { line: PropLine; def: unknown }>()
	let last: PropLine[] = []
	let from: ViewModel | undefined
	return (fields: Field[]): PropLine[] => {
		const m = vm()
		const id = row()
		if (m !== from) was = new Map()
		from = m
		const now: typeof was = new Map()
		const lines = fields.map((f) => {
			const line = lineOf(m, f, m.cell(id, f.id), calculated)
			// The same object until the field's kind is another, which may word the same value otherwise.
			const def = m.typeOf(f)
			const old = was.get(f.id)
			const kept = old?.def === def && same(old.line, line) ? old : { line, def }
			now.set(f.id, kept)
			return kept.line
		})
		was = now
		if (lines.length === last.length && lines.every((l, i) => l === last[i])) return last
		return (last = lines)
	}
}

const same = (a: PropLine, b: PropLine) =>
	a.field === b.field && a.label === b.label && a.icon === b.icon && a.live === b.live && a.editable === b.editable && a.marked === b.marked && a.empty === b.empty && a.none === b.none && Object.hasOwn(a, 'copy') === Object.hasOwn(b, 'copy') && sameData(a.data, b.data)

/** A value is a button that edits it, or, with controls of its own, has Edit beside it (a tick box is its own editor). */
function lineOf(vm: ViewModel, f: Field, data: CellData, calculated: boolean): PropLine {
	const line = { key: f.id, label: f.name, icon: vm.icon(f), testid: `page-prop-${f.id}`, marked: isOverride(data), field: f, data }
	if (pictureSlot(vm, f)) return { ...line, live: true, editable: false, empty: false, none: false }
	// A kind whose cell has a control of its own (a button) is live, value or not.
	const own = !!vm.kind(f)?.live
	// A tick box always has a value: no value is not ticked, drawn as an empty box.
	const none = f.type !== 'checkbox' && empty(data.value)
	const live = own || (LIVE.has(f.type) && !none)
	const blank = none && !own && !data.error
	return {
		...line,
		live,
		editable: vm.writes(f) && !f.computed && !(live && f.type === 'checkbox' && !own),
		empty: calculated ? false : blank,
		none: calculated && blank,
		// Read as the line is drawn, so a linked row's new name reaches its line alone.
		get copy() {
			return own ? '' : copyValueText(data.value, f, vm.kinds)
		},
	}
}
