import { describe, expect, it } from 'vitest'

import type { FormulaError, FormulaFunctionSpec, FormulaNode, FormulaRegistry, FormulaValue } from './types'

import { prepareFormula, runFormula, runOwnFormula, runParsedFormula } from './evaluator'
import { parseFormula } from './parser'
import { builtinFormulaFunctions, builtinFormulaRegistry, createFormulaRegistry } from './registry'

const num = (value: number): FormulaValue => ({ type: 'number', value })
const text = (value: string): FormulaValue => ({ type: 'text', value })
const bool = (value: boolean): FormulaValue => ({ type: 'boolean', value })
const EMPTY: FormulaValue = { type: 'empty' }

function seeded(seed: number) {
	let s = seed
	const int = (n: number) => {
		s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
		return Math.floor((s / 0x80000000) * n)
	}
	return { int, pick: <T,>(items: T[]) => items[int(items.length)] }
}

/** The language's own words for a part of it, walked node by node with nothing kept between rows. */
function reference(source: string, row: Record<string, FormulaValue>): { value: FormulaValue | null; errors: FormulaError[] } {
	const errors: FormulaError[] = []
	const label: Record<string, string> = { text: 'text', number: 'a number', boolean: 'true or false', list: 'a list', empty: 'an empty value' }
	class Stop extends Error {}
	const say = (kind: FormulaError['kind'], message: string, { from, to }: { from: number; to: number }) => {
		if (!errors.some((e) => e.kind === kind && e.from === from && e.to === to && e.message === message)) errors.push({ kind, message, from, to })
		return EMPTY
	}
	const stop = (message: string, node: FormulaNode): never => {
		if (!errors.some((e) => e.kind === 'runtime' && e.from === node.from && e.message === message)) say('runtime', message, node)
		throw new Stop()
	}
	const truth = (value: FormulaValue, node: FormulaNode): boolean | null => {
		if (value.type === 'boolean') return value.value
		if (value.type === 'empty') return false
		say('type', `Expected true or false, but got ${label[value.type]}.`, node)
		return null
	}
	const plain = (value: FormulaValue): string => (value.type === 'empty' ? '' : value.type === 'list' ? value.value.map(plain).join(', ') : String((value as { value: unknown }).value))
	const same = (a: FormulaValue, b: FormulaValue): boolean => JSON.stringify(a) === JSON.stringify(b)
	const walk = (node: FormulaNode, names: Record<string, FormulaValue>): FormulaValue => {
		switch (node.kind) {
			case 'number':
				return num(node.value)
			case 'text':
				return text(node.value)
			case 'boolean':
				return bool(node.value)
			case 'reference':
				return row[node.key] ?? EMPTY
			case 'variable':
				return names[node.name] ?? stop(`"${node.name}" has no value here. Use let() to set a name, or @ to insert a field.`, node)
			case 'list':
				return { type: 'list', value: node.items.map((item) => walk(item, names)) }
			case 'unary': {
				const is = truth(walk(node.expr, names), node.expr)
				return is === null ? EMPTY : bool(!is)
			}
			case 'binary': {
				const { op } = node
				const a = walk(node.left, names)
				if (op === 'and' || op === 'or') {
					const x = truth(a, node.left)
					if (x === null) return EMPTY
					if (x === (op === 'or')) return bool(x)
					const y = truth(walk(node.right, names), node.right)
					return y === null ? EMPTY : bool(y)
				}
				if (op !== '+' && op !== '==' && op !== '<') {
					if (a.type !== 'number') return say('type', `"${op}" needs numbers, but got ${label[a.type]}.`, node.left)
					const b = walk(node.right, names)
					if (b.type !== 'number') return say('type', `"${op}" needs numbers, but got ${label[b.type]}.`, node.right)
					if (op === '*') return num(a.value * b.value)
					return b.value === 0 ? stop("Can't divide by zero.", node.right) : num(a.value / b.value)
				}
				const b = walk(node.right, names)
				if (op === '==') return bool(same(a, b))
				if (a.type === 'number' && b.type === 'number') return op === '+' ? num(a.value + b.value) : bool(a.value < b.value)
				if (op === '<') return a.type === 'text' && b.type === 'text' ? bool(a.value.localeCompare(b.value) < 0) : say('type', `Can't compare ${label[a.type]} with ${label[b.type]}.`, node)
				if ([a.type, b.type].some((type) => type === 'text' || type === 'empty')) return text(plain(a) + plain(b))
				return say('type', `Can't add ${label[a.type]} and ${label[b.type]}.`, node)
			}
			case 'call': {
				const [first, second, third] = node.args
				if (node.name === 'let') return walk(third, { ...names, [(first as { name: string }).name]: walk(second, names) })
				const list = walk(first, names)
				if (list.type !== 'list' && list.type !== 'empty') return say('type', `${node.name}() needs a list, but got ${label[list.type]}.`, first)
				const items = list.type === 'list' ? list.value : []
				const kept: FormulaValue[] = []
				for (const [i, item] of items.entries()) {
					const got = walk(second, { ...names, current: item, index: num(i) })
					if (node.name === 'map') kept.push(got)
					else {
						const is = truth(got, second)
						if (is === null) return EMPTY
						if (is) kept.push(item)
					}
				}
				return { type: 'list', value: kept }
			}
			default:
				throw new Error(node.kind)
		}
	}
	try {
		const value = walk(parseFormula(source).ast!, {})
		return errors.length ? { value: null, errors } : { value, errors }
	} catch (error) {
		if (!(error instanceof Stop)) throw error
		return { value: null, errors }
	}
}

/** Both ways a formula runs: made anew for the run, and with a program that's kept. */
const ways = { once: runParsedFormula, kept: runOwnFormula }

const run = (source: string, row: Record<string, FormulaValue> = {}, registry: FormulaRegistry = builtinFormulaRegistry) => runFormula(source, { registry, resolveVariable: (key) => row[key] ?? EMPTY })

describe('a compiled formula', () => {
	it('gives what walking the formula gives, errors and all, on every row', () => {
		const { int, pick } = seeded(11)
		const make = (depth: number, names: string[]): string => {
			const part = () => make(depth - 1, names)
			if (depth <= 0 || int(6) === 0) return names.length && int(2) ? pick(names) : pick(['{{ref:a}}', '{{ref:b}}', '{{ref:c}}', '0', '2', '"x"', 'true', '[1, "y", false]', 'lost'])
			switch (int(8)) {
				case 0: {
					const name = pick(['p', 'q'])
					return `let(${name}, ${part()}, ${make(depth - 1, [...names, name])})`
				}
				case 1:
				case 2:
					return `${pick(['map', 'filter'])}(${part()}, ${make(depth - 1, [...names, 'current', 'index'])})`
				case 3:
					return `!(${part()})`
				case 4:
					return `[${part()}, ${part()}]`
				default:
					return `(${part()} ${pick(['+', '*', '/', '==', '<', 'and', 'or'])} ${part()})`
			}
		}
		const values = [num(0), num(3), num(-2), text(''), text('x'), text('Zoë'), bool(true), bool(false), EMPTY, { type: 'list', value: [num(1), num(2), EMPTY] } as FormulaValue, { type: 'list', value: [] } as FormulaValue]
		let failed = 0
		for (let i = 0; i < 1500; i++) {
			const source = make(4, [])
			const parsed = prepareFormula(source)
			for (let r = 0; r < 3; r++) {
				const row = { a: pick(values), b: pick(values), c: pick(values) }
				const expected = reference(source, row)
				if (expected.errors.length) failed++
				for (const [way, how] of Object.entries(ways)) expect(how(parsed, { registry: builtinFormulaRegistry, resolveVariable: (key) => row[key as 'a'] }), `${way}: ${source}`).toEqual(expected)
			}
		}
		// Both halves of the language were tried: formulas that work, and ones that don't.
		expect(failed).toBeGreaterThan(500)
		expect(failed).toBeLessThan(4000)
	})

	it('stops at the same step as counting each node does', () => {
		const items: FormulaValue = { type: 'list', value: Array.from({ length: 1000 }, () => num(1)) }
		// map, its list, then 9 nodes for each of 1,000 items: 9,002 steps, and 2 more for each " + 1".
		const formula = (more: number) => `[map({{ref:l}}, 1 + 1 + 1 + 1 + 1).length()${', 1'.repeat(more)}]`
		const steps = (more: number) => 1 + 1 + 1 + 1 + 9000 + more
		expect(run(formula(10000 - steps(0)), { l: items }).errors).toEqual([])
		const over = run(formula(10001 - steps(0)), { l: items })
		const { length } = formula(10001 - steps(0))
		expect(over.errors).toEqual([{ kind: 'limit', message: 'This formula takes too many steps to calculate.', from: length - 2, to: length - 1 }])
	})

	it.each(Object.values(ways))('keeps nothing from one row to the next (%o)', (how) => {
		const parsed = prepareFormula('let(x, {{ref:a}}, map([1, 2], x + current + index))')
		const at = (a: FormulaValue) => how(parsed, { registry: builtinFormulaRegistry, resolveVariable: () => a })
		const first = at(num(1))
		expect(at(bool(true)).errors).toHaveLength(1)
		expect(at(num(10)).value).toEqual({ type: 'list', value: [num(11), num(13)] })
		expect(first.value).toEqual({ type: 'list', value: [num(2), num(4)] })
	})

	it.each(Object.values(ways))("follows a registry whose functions change, and an app's own if() (%o)", (how) => {
		const parsed = prepareFormula('if(1, 2)')
		const own = (result: number): FormulaFunctionSpec => ({ name: 'if', category: 'logic', description: '', params: [{ name: 'a', type: 'any', description: '' }, { name: 'b', type: 'any', description: '' }], returns: 'number', examples: [], impl: () => num(result) })
		const functions = new Map<string, FormulaFunctionSpec>([['if', own(1)]])
		const registry: FormulaRegistry = { ...builtinFormulaRegistry, get: (name) => functions.get(name) }
		const at = (from: FormulaRegistry) => how(parsed, { registry: from, resolveVariable: () => EMPTY })
		expect(at(registry).value).toEqual(num(1))
		functions.set('if', own(5))
		expect(at(registry).value).toEqual(num(5))
		functions.delete('if')
		expect(at(registry).errors[0].kind).toBe('unknownFunction')
		expect(at(builtinFormulaRegistry).errors[0].message).toBe('if() needs true or false for its condition, but got a number.')
		expect(at(createFormulaRegistry([...builtinFormulaFunctions.filter((spec) => spec.name !== 'if'), own(7)])).value).toEqual(num(7))
	})

	it('leaves the stack of other errors alone', () => {
		const depth = (Error as { stackTraceLimit?: number }).stackTraceLimit
		const throws: FormulaFunctionSpec = {
			name: 'broken',
			category: 'logic',
			description: '',
			params: [],
			returns: 'any',
			examples: [],
			impl: (_, ctx) => {
				try {
					return ctx.fail('no')
				} catch {
					throw new Error('the app broke')
				}
			},
		}
		let caught: Error | undefined
		try {
			run('broken()', {}, createFormulaRegistry([throws]))
		} catch (error) {
			caught = error as Error
		}
		expect(caught?.message).toBe('the app broke')
		expect(caught?.stack).toContain('compile.test')
		expect((Error as { stackTraceLimit?: number }).stackTraceLimit).toBe(depth)
	})

	it.each(Object.values(ways))('makes each value anew, for a function that changes what it is given and an app that changes what it gets (%o)', (how) => {
		const change: FormulaFunctionSpec = {
			...{ name: 'change', category: 'logic', description: '', returns: 'any', examples: [] },
			params: [{ name: 'value', type: 'any', description: '' }],
			impl: ([given]) => {
				const value = given as { type: string; value: unknown }
				value.value = value.type === 'list' ? (value.value as unknown[]).reverse() : value.type === 'boolean' ? !value.value : value.type === 'number' ? (value.value as number) + 1 : `${value.value}!`
				return value as FormulaValue
			},
		}
		const registry = createFormulaRegistry([...builtinFormulaFunctions, change])
		for (const [source, value] of [
			['change("a") + "a" + change("a")', text('a!aa!')],
			['change(true) == true', bool(false)],
			['change(1 < 2) == (1 < 2)', bool(false)],
			['change(not true) == (not true)', bool(false)],
			['change(1) + 1', num(3)],
			['change([1, 2]).first() + [1, 2].first()', num(3)],
			['"a"', text('a')],
		] as const) {
			const parsed = prepareFormula(source)
			for (let row = 0; row < 3; row++) {
				const ran = how(parsed, { registry, resolveVariable: () => EMPTY })
				expect(ran, source).toEqual({ value, errors: [] })
				;(ran.value as { value: unknown }).value = 'changed'
			}
		}
	})

	it('reads only the parts of a formula it gets to, unless its program is kept', () => {
		const items = Array.from({ length: 600 }, (_, i) => i).join(', ')
		const parsed = prepareFormula(`({{ref:n}} > 100 and length([${items}]) > 3) or ifError({{ref:n}}, upper("a")) == 7`)
		// Counted as each part says what it is: one is asked when it's made, and again never.
		const met = new Set<object>()
		let reads = 0
		const watch = (part: object) => {
			for (const [key, value] of Object.entries(part)) {
				if (typeof value === 'object' && value) watch(value)
				if (key !== 'kind') continue
				Object.defineProperty(part, 'kind', { enumerable: true, get: () => (reads++, met.add(part), value) })
			}
		}
		watch(parsed.ast!)
		const asked: string[] = []
		const registry: FormulaRegistry = { ...builtinFormulaRegistry, get: (name) => (asked.push(name), builtinFormulaRegistry.get(name)) }
		const at = (how: typeof runParsedFormula, n: number) => {
			met.clear()
			reads = 0
			asked.length = 0
			const { value } = how(parsed, { registry, resolveVariable: () => num(n) })
			return { value, met: met.size, asked: [...new Set(asked)] }
		}
		// or, and, >, n, 100, ==, ifError, n, 7, and the call and the comparison it put off.
		const early = at(runParsedFormula, 7)
		expect(early).toEqual({ value: bool(true), met: early.met, asked: ['ifError'] })
		expect(early.met).toBeLessThan(15)
		const late = at(runParsedFormula, 200)
		expect(late).toEqual({ value: bool(true), met: late.met, asked: ['length'] })
		expect(late.met).toBeGreaterThan(600)
		expect(at(runOwnFormula, 7).met).toBeGreaterThan(610)
		expect(at(runOwnFormula, 200)).toMatchObject({ value: bool(true), met: 0 })
		expect(reads).toBe(0)
	})

	it('runs a parsed formula an app gave links back to its parents', () => {
		const parsed = prepareFormula('{{ref:n}} * 2 > 10 and not empty({{ref:n}})')
		const link = (node: object, parent: object | null) => {
			for (const inner of Object.values(node)) if (typeof inner === 'object' && inner) link(inner, node)
			Object.assign(node, { parent })
		}
		link(parsed.ast!, null)
		for (const how of Object.values(ways)) expect(how(parsed, { registry: builtinFormulaRegistry, resolveVariable: () => num(6) })).toEqual({ value: bool(true), errors: [] })
	})

	it('follows a parsed formula changed in place', () => {
		const parsed = prepareFormula('if({{ref:n}} > 1, [1, 2], [3])')
		const ast = parsed.ast as Extract<FormulaNode, { kind: 'call' }>
		const [condition, then] = ast.args as [Extract<FormulaNode, { kind: 'binary' }>, Extract<FormulaNode, { kind: 'list' }>]
		const value = () => runParsedFormula(parsed, { registry: builtinFormulaRegistry, resolveVariable: (key) => num(key === 'n' ? 2 : 0) }).value
		expect(value()).toEqual({ type: 'list', value: [num(1), num(2)] })
		then.items.push({ kind: 'number', value: 5, from: 0, to: 0 })
		expect(value()).toEqual({ type: 'list', value: [num(1), num(2), num(5)] })
		;(condition.left as Extract<FormulaNode, { kind: 'reference' }>).key = 'm'
		expect(value()).toEqual({ type: 'list', value: [num(3)] })
		condition.op = '<'
		expect(value()).toEqual({ type: 'list', value: [num(1), num(2), num(5)] })
		ast.name = 'count'
		expect(value()).toBe(null)
	})

	it("crashes where the value is read when a function of the app's own gives none", () => {
		const nothing = { name: 'nothing', category: 'logic', description: '', params: [], returns: 'any', examples: [], impl: (): null => null } as unknown as FormulaFunctionSpec
		const registry = createFormulaRegistry([...builtinFormulaFunctions, nothing])
		for (const source of ['upper(nothing())', 'nothing() + 1', '[2, 1].sort(nothing())', 'ifs(true, nothing(), 1)']) {
			expect(() => run(source, {}, registry), source).toThrow("Cannot read properties of null (reading 'type')")
		}
		// Nothing reads it here: one item has nothing to be compared with.
		expect(run('[nothing()].sort()', {}, registry).value).toEqual({ type: 'list', value: [null] })
	})
})
