/**
 * A view's rules (its scope, filters and quick filters) as tests of whole lists of rows: each rule
 * tests each distinct value once, and what it says of a value is kept with the column's values
 * (core/columns Vocab), so a rule asked again (the sort flipped, a letter typed, a cell edited)
 * tests only values it hasn't seen.
 */
import type { DataSource, Field, Value } from './model'
import { isFilterGroup, ruleApplies, throughField, type FilterItem, type FilterRule } from './view'
import { choiceArgs, dayOf, GROUP_ARG, isEmpty, TYPES, typeOf, type FilterOp } from './types'
import { refResolver } from './refs'
import { clockKey } from './clock'
import { dateRange, relativeDay, relativeSpan } from './relative-dates'
import { utcMoment } from './iso'
import { standing, type Dict } from './columns'

/** One rule: the field it reads, and its test of a value. `key` says all that its answers hang on (null: they can't be kept). */
type Leaf = { field: string; key: string | null; test: (v: Value) => boolean }
type Node = Leaf | { any: boolean; parts: Node[] }
/** A list of rules that apply, as one test: `any` of its parts, or all of them. */
export type Rules = { any: boolean; parts: Node[]; key: string | null; fields: string[] }

/** A value as text that tells any two apart (JSON has no NaN or Infinity). */
const written = (v: unknown): string => JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isFinite(x) ? `\u0000${x}` : x)) ?? ''

/**
 * The rules of `list` that say something: one on a field that's gone has nothing to say, nor does
 * one whose value isn't set yet (it's left out, not counted as a match, so it doesn't let every row
 * through under "any"); a group with none left neither. Null when none do.
 */
export function rulesOf(source: DataSource, byId: Map<string, Field>, list: FilterItem[], rules: FilterRule[], any: boolean): Rules | null {
	const applies = new Set(rules.filter((r) => ruleApplies(r, source.fields, source.kinds)).map((r) => r.id))
	const live = (x: FilterItem): boolean => (isFilterGroup(x) ? x.rules.some(live) : applies.has(x.id))
	const fields = new Set<string>()
	let key: string | null = ''
	const add = (k: string | null) => (key = key === null || k === null ? null : key + k)
	const node = (x: FilterItem): Node => {
		if (isFilterGroup(x)) {
			add(x.match === 'any' ? '(any' : '(all')
			const parts = x.rules.filter(live).map(node)
			add(')')
			return { any: x.match === 'any', parts }
		}
		fields.add(x.field)
		const f = byId.get(x.field)!
		const leaf = x.through ? { field: x.field, key: null, test: throughTest(f, x) } : ruleLeaf(source, f, x)
		add(leaf.key === null ? null : ` ${JSON.stringify(x.field)} ${leaf.key}`)
		return leaf
	}
	add(any ? 'any' : 'all')
	const parts = list.filter(live).map(node)
	return parts.length ? { any, parts, key, fields: [...fields] } : null
}

function ruleLeaf(source: DataSource, f: Field, rule: FilterRule): Leaf {
	const op = typeOf(f, source.kinds).ops.find((o) => o.id === rule.op)
	if (!op) return { field: f.id, key: 'every', test: () => true }
	const want = rule.value ?? null
	// A type's own test depends on the value and what it's compared with: for a date also on the day,
	// for a choice compared with a group also on its options. A ref's names and a kind's test can
	// change with nothing here changing.
	const own = f.type !== 'ref' && !!TYPES[f.type]?.ops.includes(op)
	const groups = own && (f.type === 'choice' || f.type === 'multi') && (Array.isArray(want) ? (want as unknown[]) : [want]).some((x) => typeof x === 'string' && x.startsWith(GROUP_ARG))
	const key = own ? `${f.type} ${op.id} ${written(want)}${f.type === 'date' ? clockKey() : groups ? written([f.options, f.optionGroups]) : ''}` : null
	return { field: f.id, key, test: (own ? testing(op, want, f) : undefined) ?? ((v) => op.test(v, want, f)) }
}

const HOUR = 3_600_000
/** Further than this from a day's midnight, a moment is on the side of it that it looks: no clock change is as long. */
const NEAR = 26 * HOUR
const YEAR_1000 = Date.UTC(1000, 0, 3)
const YEAR_9999 = Date.UTC(9999, 11, 29)
/**
 * A value's local day against `day`: below 0 before it, 0 that day, above 0 after it, NaN when it
 * has none. A moment well clear of the day is told by its number alone. Undefined when `day` isn't one on the calendar.
 */
function against(day: string): ((v: Value) => number) | undefined {
	if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return undefined
	const [y, m, d] = day.split('-').map(Number)
	const start = new Date(y, m - 1, d)
	if (start.getMonth() !== m - 1 || start.getDate() !== d) return undefined
	const from = start.getTime() - NEAR
	const to = start.getTime() + 24 * HOUR + NEAR
	return (v) => {
		const t = typeof v === 'string' ? utcMoment(v) : NaN
		if (t > YEAR_1000 && t < YEAR_9999) {
			if (t < from) return -1
			if (t > to) return 1
		}
		const at = dayOf(v)
		return !at ? NaN : at < day ? -1 : at > day ? 1 : 0
	}
}
/**
 * A type's own test with what it's compared with read once, rather than for every value (a date
 * worked out from "One week ago", a choice's group of options): the same answers as `op.test`.
 * Undefined for one with nothing to gain.
 */
function testing(op: FilterOp, want: Value, f: Field): ((v: Value) => boolean) | undefined {
	const text = TYPES.text.format
	const list = (v: Value) => (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : [])
	if (f.type === 'choice' || f.type === 'multi') {
		if (op.id !== 'is' && op.id !== 'is-not') return undefined
		const any = choiceArgs(f, want)
		const yes = op.id === 'is'
		return (v) => list(v).some((id) => any.has(id)) === yes
	}
	if (op.arg === 'text') {
		const a = text(want, f).toLowerCase()
		const low = (v: Value) => text(v, f).toLowerCase()
		if (op.id === 'contains') return (v) => low(v).includes(a)
		if (op.id === 'not-contains') return (v) => !low(v).includes(a)
		return undefined
	}
	if (f.type !== 'date' || !op.arg) return undefined
	const range = op.id === 'between' ? dateRange(want) : op.id === 'within' ? relativeSpan(want, new Date()) : undefined
	const day = relativeDay(want, new Date()) ?? dayOf(want)
	const first = against(range ? range[0] : day)
	const last = range ? against(range[1]) : first
	if (!first || !last || (!range && (op.id === 'between' || op.id === 'within'))) return undefined
	if (range) return (v) => first(v) >= 0 && last(v) <= 0
	if (op.id === 'is') return (v) => !isEmpty(v) && first(v) === 0
	if (op.id === 'before') return (v) => first(v) < 0
	if (op.id === 'after') return (v) => first(v) > 0
	if (op.id === 'on-or-before') return (v) => first(v) <= 0
	if (op.id === 'on-or-after') return (v) => first(v) >= 0
	return undefined
}

/**
 * A rule through a relation (FilterRule.through) as a test of a value: whether any row the ref
 * points at passes the rule on its own field. Each related row is tested once.
 */
function throughTest(f: Field, rule: FilterRule): (v: Value) => boolean {
	const t = throughField(f, rule.through!)
	const rel = t && refResolver()?.related?.(t.kind)
	const op = t && typeOf(t.field, t.kinds).ops.find((o) => o.id === rule.op)
	if (!t || !rel?.cell || !op) return () => false
	const want = rule.value ?? null
	const prefix = `${t.kind}:`
	const passes = new Map<string, boolean>()
	const one = (id: string) => {
		let p = passes.get(id)
		if (p === undefined) {
			const c = id.startsWith(prefix) ? rel.cell!(id.slice(prefix.length), t.field.id) : null
			passes.set(id, (p = !!c && op.test(c.value ?? null, want, t.field)))
		}
		return p
	}
	return (v) => (Array.isArray(v) ? (v as string[]) : typeof v === 'string' && v ? [v] : []).some((id) => one(String(id)))
}

/** How many rules' answers a column's values keep. */
const KEPT = 8
/** What a rule says of each distinct value: 0 not tested yet, 1 passes, 2 doesn't. */
function answers(leaf: Leaf, d: Dict): Uint8Array {
	const n = d.distinct.length
	// (A long value is held only when `odd`: all of them are looked at then.)
	if (leaf.key === null || !standing(d, d.vocab.odd)) return new Uint8Array(n)
	const kept = (d.vocab.kept.get('rules') ?? new Map()) as Map<string, Uint8Array>
	d.vocab.kept.set('rules', kept)
	let memo = kept.get(leaf.key)
	if (!memo || memo.length < n) {
		const more = new Uint8Array(n)
		if (memo) more.set(memo)
		memo = more
	}
	// The newest last, so the first is the one asked longest ago.
	kept.delete(leaf.key)
	kept.set(leaf.key, memo)
	if (kept.size > KEPT) kept.delete(kept.keys().next().value!)
	return memo
}

/** A field's distinct values and each row's. */
export type DictOf = (field: string) => Dict

/** Which of `idx`'s rows pass, of those `ask` marks (1). */
function marks(node: Node, idx: Int32Array, ask: Uint8Array, dict: DictOf): Uint8Array {
	const n = idx.length
	if ('test' in node) {
		const out = new Uint8Array(n)
		// A rule no row gets to doesn't read its column.
		if (!ask.includes(1)) return out
		const d = dict(node.field)
		const memo = answers(node, d)
		const { slot, distinct } = d
		for (let k = 0; k < n; k++) {
			if (!ask[k]) continue
			const s = slot[idx[k]]
			let m = memo[s]
			if (!m) memo[s] = m = node.test(distinct[s]) ? 1 : 2
			if (m === 1) out[k] = 1
		}
		return out
	}
	if (!node.any) return node.parts.reduce((left, part) => marks(part, idx, left, dict), ask)
	const out = new Uint8Array(n)
	const left = ask.slice()
	for (const part of node.parts) {
		const got = marks(part, idx, left, dict)
		for (let k = 0; k < n; k++) if (got[k]) (out[k] = 1), (left[k] = 0)
	}
	return out
}
const passing = (idx: Int32Array, rules: Rules, dict: DictOf): Uint8Array => marks(rules, idx, new Uint8Array(idx.length).fill(1), dict)

/** The rows of `idx` a mark is set for: `idx` itself when it's every one. */
export function picks(idx: Int32Array, mark: Uint8Array): Int32Array {
	let n = 0
	for (let k = 0; k < mark.length; k++) n += mark[k]
	if (n === idx.length) return idx
	const out = new Int32Array(n)
	for (let k = 0, o = 0; k < idx.length; k++) if (mark[k]) out[o++] = idx[k]
	return out
}
/** The rows of `idx` the rules let through. */
export const narrow = (idx: Int32Array, rules: Rules | null, dict: DictOf): Int32Array => (rules && idx.length ? picks(idx, passing(idx, rules, dict)) : idx)
