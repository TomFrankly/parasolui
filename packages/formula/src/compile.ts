/**
 * Turns a parsed formula into closures, once, so running it on a row doesn't walk the tree, look
 * functions up by name or copy scopes. Plain closures: no eval, so it runs under a strict content
 * security policy. What a run gives (values, errors and their order, where the limits stop it) is
 * the language's, whatever the closures skip.
 *
 * A program that's kept (`compileFormula`) is made whole. One for a single run (`runOnce`) is made as
 * the run gets to each part, so a part it never gets to costs nothing, and the tree is read as it is now.
 *
 * A step that can't go on returns `FAILED` and leaves the reason on the run, rather than throwing:
 * a column where half the rows divide by zero costs what the other half does. Functions still
 * throw, as their contract says, and `caught` turns that into the same thing.
 */
import type { FormulaCallContext, FormulaCallableSpec, FormulaEachSpec, FormulaError, FormulaEvalOptions, FormulaFunctionSpec, FormulaLetSpec, FormulaNode, FormulaRegistry, FormulaThunk, FormulaValue, FormulaValueType } from './types'

import { compareSortKeys, formulaSortKey, type FormulaSortKey } from './functions/list'
import { branchKind, branchMismatch, conditionMessage, logicFunctions } from './functions/logic'
import { FormulaImagePending } from './image'
import { markedAt } from './marked'
import { registryIsFixed } from './registry'
import { graphemes } from './text'
import { EMPTY, FormulaFailure, FORMULA_LIMITS, formatFormulaValue, listOf, makeRichText, makeText, textOf, textRuns, typeLabel, valuesEqual } from './values'

type Call = Extract<FormulaNode, { kind: 'call' }>
type Kind = FormulaError['kind']
/** A failure found without calling a function: the parts of a FormulaFailure, with no stack to make. */
type Reason = { kind: Kind; message: string; from: number; to: number }

/** What a step returns when it couldn't go on; `run.failure` says why. Told apart by identity. */
const FAILED = { type: 'empty' } as FormulaValue
/** Values are made each time, never kept: an app's own function may change the ones it's given, and an app the one it gets. */
const truth = (value: boolean): FormulaValue => ({ type: 'boolean', value })

const STEPS = FORMULA_LIMITS.steps
const TOO_MANY_STEPS = 'This formula takes too many steps to calculate.'
const TOO_MUCH_TEXT = 'This formula reads too much text to calculate.'

const errorOf = ({ kind, message, from, to }: Reason): FormulaError => ({ kind, message, from, to })

/** Type, arity and unknown-function errors are written down and the formula goes on; the rest stop it. */
const goesOn = (kind: Kind) => kind === 'type' || kind === 'arity' || kind === 'unknownFunction'

/** One run of a formula: its budgets, its names' values and what went wrong. */
class Run {
	steps = 0
	textWork = 0
	/** The values of `let` names, `current` and `index`, each in its own place (Compiler.slots). */
	slots: FormulaValue[] = []
	/** What the formula gave; null when it failed. */
	value: FormulaValue | null = null
	failure: Reason | FormulaImagePending | null = null
	private made: FormulaCallContext | null = null

	constructor(
		readonly options: FormulaEvalOptions,
		/** Where errors that don't stop the formula go; without it, the first one stops it. */
		readonly collect: FormulaError[] | undefined,
	) {}

	fail(kind: Kind, message: string, from: number, to: number): FormulaValue {
		this.failure = { kind, message, from, to }
		return FAILED
	}

	/** An error the formula goes on after, as empty; it stops when nobody collects them. */
	mistake(kind: Kind, message: string, from: number, to: number): FormulaValue {
		return this.remember({ kind, message, from, to }) ? EMPTY : this.fail(kind, message, from, to)
	}

	remember(failure: Reason): boolean {
		const { collect } = this
		if (!collect || !goesOn(failure.kind)) return false
		const { kind, message, from, to } = failure
		if (!collect.some((e) => e.kind === kind && e.from === from && e.to === to && e.message === message)) collect.push(errorOf(failure))
		return true
	}

	/** What a function threw, placed on its call when it has no place of its own. */
	caught(error: unknown, node: FormulaNode): FormulaValue {
		if (error instanceof FormulaFailure) {
			if (!error.located) {
				error.from = node.from
				error.to = node.to
				error.located = true
			}
			if (this.remember(error)) return EMPTY
		} else if (!(error instanceof FormulaImagePending)) throw error
		this.failure = error
		return FAILED
	}

	/** The failure as something to throw: to a function that runs its own arguments, or out of the run. */
	thrown(): Error {
		const { failure } = this
		if (failure instanceof Error) return failure
		const { kind, message, from, to } = failure!
		return new FormulaFailure(kind, message, from, to, true)
	}

	number(value: number, node: FormulaNode): FormulaValue {
		if (!Number.isFinite(value)) return this.fail('runtime', "This calculation doesn't produce a real number.", node.from, node.to)
		return { type: 'number', value }
	}

	/** Counts text as read. False once the formula has read too much. */
	reads(characters: number, node: FormulaNode): boolean {
		this.textWork += characters
		if (this.textWork <= FORMULA_LIMITS.textWork) return true
		this.fail('limit', TOO_MUCH_TEXT, node.from, node.to)
		return false
	}

	/** What functions are called with; made when the first one is. */
	get ctx(): FormulaCallContext {
		return (this.made ??= this.context())
	}

	private context(): FormulaCallContext {
		const { options } = this
		return {
			fail: (message) => {
				throw new FormulaFailure('runtime', message)
			},
			charge: (characters) => {
				this.textWork += characters
				if (this.textWork > FORMULA_LIMITS.textWork) throw new FormulaFailure('limit', TOO_MUCH_TEXT)
			},
			now: options.now ?? (() => new Date()),
			markType: (message, from, to) => {
				const error = new FormulaFailure('type', message, from, to, true)
				if (!this.remember(error)) throw error
			},
			imageInfo: options.imageInfo,
			regex: options.regex,
		}
	}
}

type Step = (run: Run) => FormulaValue
const tooMany = (run: Run, { from, to }: FormulaNode): FormulaValue => run.fail('limit', TOO_MANY_STEPS, from, to)
/** The names a part of the formula can read, innermost first, and where their values are. */
type Names = { name: string; slot: number; outer: Names } | null

/** What a reference reads from when a run has no `scope`. */
const NO_SCOPE: Record<string, FormulaValue | undefined> = {}

/** The parts with nothing in them. */
type Leaf = Extract<FormulaNode, { kind: 'number' | 'text' | 'boolean' | 'reference' }>
const isLeaf = (node: FormulaNode): node is Leaf => node.kind === 'number' || node.kind === 'text' || node.kind === 'boolean' || node.kind === 'reference'

function leafStep(node: Leaf): Step {
	switch (node.kind) {
		case 'number':
			return numberStep(node.value, node)
		case 'text':
			return textStep(node.value, node)
		case 'boolean': {
			const value = !!node.value
			return (run) => (++run.steps > STEPS ? tooMany(run, node) : truth(value))
		}
		case 'reference':
			return referenceStep(node.key, node)
	}
}
function numberStep(value: number, node: Leaf): Step {
	if (!Number.isFinite(value)) return (run) => (++run.steps > STEPS ? tooMany(run, node) : run.number(value, node))
	return (run) => (++run.steps > STEPS ? tooMany(run, node) : { type: 'number', value })
}
function textStep(value: string, node: Leaf): Step {
	if (value.length > FORMULA_LIMITS.text) return (run) => (++run.steps > STEPS ? tooMany(run, node) : madeText(run, value, node))
	return (run) => {
		if (++run.steps > STEPS) return tooMany(run, node)
		return run.reads(value.length, node) ? { type: 'text', value } : FAILED
	}
}
function referenceStep(key: string, node: Leaf): Step {
	return (run) => {
		if (++run.steps > STEPS) return tooMany(run, node)
		const { options } = run
		try {
			return (options.scope ?? NO_SCOPE)[key] ?? options.resolveVariable(key)
		} catch (error) {
			return run.caught(error, node)
		}
	}
}

/** What's known of a whole program, for one that's kept. */
class Whole {
	/** Slots something reads: a list function makes `index` only for an expression that uses it. */
	readonly read = new Set<number>()
	/** The functions found, by the name asked for. */
	readonly found = new Map<string, FormulaFunctionSpec | undefined>()
}

class Compiler {
	private slots = 0

	constructor(
		private registry: FormulaRegistry,
		/** Null for a program that runs once: a part inside another is made when the run gets to it. */
		private whole: Whole | null,
	) {}

	/** A part inside another. One with nothing in it is made at once: that costs less than putting it off. */
	private part(node: FormulaNode, names: Names): Step {
		if (this.whole) return this.compile(node, names)
		return isLeaf(node) ? leafStep(node) : this.later(node, names)
	}
	private later(node: FormulaNode, names: Names): Step {
		let made: Step | undefined
		return (run) => (made ??= this.compile(node, names))(run)
	}

	private lookup(name: string): FormulaFunctionSpec | undefined {
		if (!this.whole) return this.registry.get(name)
		const { found } = this.whole
		if (!found.has(name)) found.set(name, this.registry.get(name))
		return found.get(name)
	}

	/** A node as a step: every one counts itself first, then gives its value. */
	compile(node: FormulaNode, names: Names): Step {
		switch (node.kind) {
			case 'list': {
				const items = node.items.map((item) => this.part(item, names))
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const values: FormulaValue[] = []
					for (const item of items) {
						const value = item(run)
						if (value === FAILED) return FAILED
						values.push(value)
					}
					return madeList(run, values, node)
				}
			}
			case 'error':
				return (run) => (++run.steps > STEPS ? tooMany(run, node) : run.fail('syntax', "This part of the formula couldn't be read.", node.from, node.to))
			case 'unary': {
				const { expr, op } = node
				const inner = this.part(expr, names)
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const value = inner(run)
					if (value === FAILED) return FAILED
					if (op === 'neg') return value.type === 'number' ? run.number(-value.value, node) : needsNumber(run, '-', value, expr)
					if (value.type === 'boolean') return truth(!value.value)
					return value.type === 'empty' ? truth(true) : needsBoolean(run, value, expr)
				}
			}
			case 'conditional': {
				const condition = this.part(node.condition, names)
				const then = this.part(node.then, names)
				const otherwise = this.part(node.else, names)
				const branches = [node.then, node.else]
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const taken = condition(run)
					if (taken === FAILED) return FAILED
					if (taken.type !== 'boolean' && taken.type !== 'empty') return needsBoolean(run, taken, node.condition)
					return either(run, 'The ternary', then, otherwise, branches, taken.type === 'boolean' && taken.value)
				}
			}
			case 'index': {
				const target = this.part(node.expr, names)
				const index = this.part(node.index, names)
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const value = target(run)
					if (value === FAILED) return FAILED
					const at = index(run)
					return at === FAILED ? FAILED : indexed(run, value, at, node)
				}
			}
			case 'binary':
				return this.binary(node, names)
			case 'variable':
				return this.variable(node, names)
			case 'call':
				return this.call(node, names)
			default:
				return leafStep(node)
		}
	}

	private binary(node: Extract<FormulaNode, { kind: 'binary' }>, names: Names): Step {
		const { op, from, to } = node
		const left = this.part(node.left, names)
		const right = this.part(node.right, names)
		switch (op) {
			case 'and':
			case 'or': {
				/** The value on the left that decides it without the right. */
				const settles = op === 'or'
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const x = left(run)
					if (x === FAILED) return FAILED
					if (x.type !== 'boolean' && x.type !== 'empty') return needsBoolean(run, x, node.left)
					if ((x.type === 'boolean' && !!x.value) === settles) return truth(settles)
					const y = right(run)
					if (y === FAILED) return FAILED
					if (y.type === 'boolean') return truth(!!y.value)
					return y.type === 'empty' ? truth(false) : needsBoolean(run, y, node.right)
				}
			}
			case '==':
			case '!=': {
				const same = op === '=='
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const x = left(run)
					if (x === FAILED) return FAILED
					const y = right(run)
					if (y === FAILED) return FAILED
					return truth(valuesEqual(x, y) === same)
				}
			}
			case '+':
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const x = left(run)
					if (x === FAILED) return FAILED
					const y = right(run)
					if (y === FAILED) return FAILED
					if (x.type === 'number' && y.type === 'number') return run.number(x.value + y.value, node)
					return added(run, x, y, node)
				}
			case '<':
			case '>':
			case '<=':
			case '>=':
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const x = left(run)
					if (x === FAILED) return FAILED
					const y = right(run)
					if (y === FAILED) return FAILED
					let a: number
					let b: number
					if (x.type === 'number' && y.type === 'number') {
						a = x.value
						b = y.value
					} else if (x.type === 'date' && y.type === 'date') {
						a = Date.parse(x.value.start)
						b = Date.parse(y.value.start)
					} else if ((x.type === 'text' || x.type === 'richtext') && (y.type === 'text' || y.type === 'richtext')) {
						a = textOf(x).localeCompare(textOf(y))
						b = 0
					} else return run.mistake('type', `Can't compare ${typeLabel(x.type)} with ${typeLabel(y.type)}.`, from, to)
					const holds =
						op === '<' ? a < b
						: op === '>' ? a > b
						: op === '<=' ? a <= b
						: a >= b
					return truth(holds)
				}
			default:
				return (run) => {
					if (++run.steps > STEPS) return tooMany(run, node)
					const x = left(run)
					if (x === FAILED) return FAILED
					if (x.type !== 'number') return needsNumber(run, op, x, node.left)
					const y = right(run)
					if (y === FAILED) return FAILED
					if (y.type !== 'number') return needsNumber(run, op, y, node.right)
					if (op === '-') return run.number(x.value - y.value, node)
					if (op === '*') return run.number(x.value * y.value, node)
					if (y.value === 0) return run.fail('runtime', "Can't divide by zero.", node.right.from, node.right.to)
					return run.number(op === '/' ? x.value / y.value : x.value % y.value, node)
				}
		}
	}

	private variable(node: Extract<FormulaNode, { kind: 'variable' }>, names: Names): Step {
		const { name, from, to } = node
		for (let known = names; known; known = known.outer) {
			if (known.name !== name) continue
			const { slot } = known
			this.whole?.read.add(slot)
			return (run) => (++run.steps > STEPS ? tooMany(run, node) : run.slots[slot])
		}
		const hint =
			name === 'current' || name === 'index' ? 'It is available inside map(), filter(), find(), findIndex(), some(), every(), and count().'
			: this.lookup(name) ? `Call it with ${name}().`
			: 'Use let() to set a name, or @ to insert a field.'
		const message = `"${name}" has no value here. ${hint}`
		return (run) => (++run.steps > STEPS ? tooMany(run, node) : run.fail('runtime', message, from, to))
	}

	private call(node: Call, names: Names): Step {
		const spec = this.lookup(node.name)
		/** A call that can't be made: the error stands on its name. */
		const wrong = (kind: Kind, message: string): Step => (run) => (++run.steps > STEPS ? tooMany(run, node) : run.mistake(kind, message, node.nameFrom, node.nameTo))
		if (!spec) {
			return wrong('unknownFunction', node.name === 'prop' ? "prop() isn't a function here. Type @ to insert a field instead." : `there is no function called "${node.name}".`)
		}
		if ('binding' in spec) {
			switch (spec.binding) {
				case 'let':
				case 'lets':
					return this.names(spec, node, names, wrong)
				case 'map':
				case 'filter':
				case 'find':
				case 'findIndex':
				case 'some':
				case 'every':
				case 'count':
				case 'sort':
					return this.each(spec, node, names, wrong)
			}
		}
		const required = spec.params.filter((param) => !param.optional).length
		const max = spec.params.some((param) => param.variadic) ? Infinity : spec.params.length
		const count = node.args.length
		if (count < required || count > max) {
			const want =
				count > max ? `at most ${max}`
				: required === max ? `${required}`
				: `at least ${required}`
			return wrong('arity', `${spec.name}() takes ${want} argument${(count < required ? required : max) === 1 ? '' : 's'}, but got ${count}.`)
		}
		const args = node.args.map((arg) => this.part(arg, names))
		if (spec.lazy) {
			const known = inline.get(spec.impl)
			if (known) {
				const step = known(args, node)
				return (run) => (++run.steps > STEPS ? tooMany(run, node) : step(run))
			}
			return (run) => {
				if (++run.steps > STEPS) return tooMany(run, node)
				const thunks = args.map((arg, i) => {
					const thunk = (() => {
						const value = arg(run)
						if (value === FAILED) throw run.thrown()
						return value
					}) as FormulaThunk
					thunk.from = node.args[i].from
					thunk.to = node.args[i].to
					return thunk
				})
				try {
					return spec.impl(thunks, run.ctx)
				} catch (error) {
					return run.caught(error, node)
				}
			}
		}
		const checks = args.map((_, i) => argumentCheck(spec, i))
		return (run) => {
			if (++run.steps > STEPS) return tooMany(run, node)
			const values: FormulaValue[] = []
			for (let i = 0; i < count; i++) {
				const value = args[i](run)
				if (value === FAILED) return FAILED
				values.push(value)
			}
			for (let i = 0; i < count; i++) {
				const problem = checks[i](values[i])
				if (problem !== null) return run.mistake('type', problem, node.args[i].from, node.args[i].to)
			}
			try {
				return spec.impl(values, run.ctx)
			} catch (error) {
				return run.caught(error, node)
			}
		}
	}

	/** `let` and `lets`: each value goes in its name's slot, and what comes after can read it. */
	private names(spec: FormulaLetSpec, node: Call, names: Names, wrong: (kind: Kind, message: string) => Step): Step {
		const { args } = node
		if (spec.binding === 'let' && args.length !== 3) return wrong('arity', `${spec.name}() takes 3 arguments, but got ${args.length}.`)
		if (spec.binding === 'lets' && (args.length < 3 || args.length % 2 === 0)) return wrong('arity', `${spec.name}() needs name and value pairs, then an expression.`)
		const pairs: { slot: number; value: Step }[] = []
		/** A name that isn't one. The values before it are still worked out, so their errors come first. */
		let bad: FormulaNode | null = null
		let known = names
		for (let i = 0; i < args.length - 1; i += 2) {
			const name = args[i]
			if (name.kind !== 'variable') {
				bad = name
				break
			}
			const value = this.part(args[i + 1], known)
			const slot = this.slots++
			pairs.push({ slot, value })
			known = { name: name.name, slot, outer: known }
		}
		const body = bad ? null : this.part(args[args.length - 1], known)
		return (run) => {
			if (++run.steps > STEPS) return tooMany(run, node)
			for (const pair of pairs) {
				const value = pair.value(run)
				if (value === FAILED) return FAILED
				run.slots[pair.slot] = value
			}
			return body ? body(run) : run.mistake('type', `${spec.name}() needs a name, written without quotes.`, bad!.from, bad!.to)
		}
	}

	/** The list functions that run an expression on each item, as `current` and `index`. */
	private each(spec: FormulaEachSpec, node: Call, names: Names, wrong: (kind: Kind, message: string) => Step): Step {
		const { args } = node
		const { binding } = spec
		// sort() takes an optional key; the others need their expression.
		const min = binding === 'sort' ? 1 : 2
		if (args.length < min || args.length > 2) {
			const want =
				args.length > 2 ? 'at most 2'
				: min === 2 ? '2'
				: 'at least 1'
			return wrong('arity', `${spec.name}() takes ${want} argument${(args.length > 2 ? 2 : min) === 1 ? '' : 's'}, but got ${args.length}.`)
		}
		const list = this.part(args[0], names)
		const current = this.slots++
		const index = this.slots++
		const expr = args.length > 1 ? this.part(args[1], { name: 'index', slot: index, outer: { name: 'current', slot: current, outer: names } }) : null
		// Made as it runs, an expression may only turn out to use `index` at a later item.
		const counted = !this.whole || this.whole.read.has(index)
		/** The expression's value for one item. */
		const at = (run: Run, items: FormulaValue[], i: number): FormulaValue => {
			run.slots[current] = items[i]
			if (counted) run.slots[index] = { type: 'number', value: i }
			return expr!(run)
		}
		const walk = eachWalk(binding, args[1], node, at, !!expr)
		return (run) => {
			if (++run.steps > STEPS) return tooMany(run, node)
			const value = list(run)
			if (value === FAILED) return FAILED
			if (value.type === 'list') return walk(run, value.value)
			if (value.type === 'empty') return walk(run, [])
			return run.mistake('type', `${spec.name}() needs a list, but got ${typeLabel(value.type)}.`, args[0].from, args[0].to)
		}
	}
}

function eachWalk(
	binding: FormulaEachSpec['binding'],
	expr: FormulaNode,
	node: Call,
	at: (run: Run, items: FormulaValue[], i: number) => FormulaValue,
	keyed: boolean,
): (run: Run, items: FormulaValue[]) => FormulaValue {
	if (binding === 'map') {
		return (run, items) => {
			const mapped: FormulaValue[] = []
			for (let i = 0; i < items.length; i++) {
				const value = at(run, items, i)
				if (value === FAILED) return FAILED
				mapped.push(value)
			}
			return madeList(run, mapped, node)
		}
	}
	if (binding === 'sort') {
		return (run, items) => {
			const values = keyed ? [] : items
			if (keyed) {
				for (let i = 0; i < items.length; i++) {
					const value = at(run, items, i)
					if (value === FAILED) return FAILED
					values.push(value)
				}
			}
			if (items.length < 2) return madeList(run, items.slice(), node)
			const entries: { item: FormulaValue; key: FormulaSortKey }[] = items.map((item, i) => ({ item, key: formulaSortKey(values[i]) }))
			entries.sort((a, b) => compareSortKeys(a.key, b.key))
			return madeList(run, entries.map((entry) => entry.item), node)
		}
	}
	/** Every item is asked, or only until one is `stops`. */
	const all = binding === 'filter' || binding === 'count'
	const stops = binding !== 'every'
	return (run, items) => {
		const kept: FormulaValue[] = []
		let count = 0
		for (let i = 0; i < items.length; i++) {
			const value = at(run, items, i)
			if (value === FAILED) return FAILED
			if (value.type !== 'boolean' && value.type !== 'empty') return needsBoolean(run, value, expr)
			const holds = value.type === 'boolean' && !!value.value
			if (all) {
				if (!holds) continue
				if (binding === 'filter') kept.push(items[i])
				else count++
			} else if (holds === stops) {
				if (binding === 'find') return items[i]
				if (binding === 'findIndex') return { type: 'number', value: i }
				return truth(stops)
			}
		}
		switch (binding) {
			case 'filter':
				return madeList(run, kept, node)
			case 'count':
				return { type: 'number', value: count }
			case 'find':
				return EMPTY
			case 'findIndex':
				return { type: 'number', value: -1 }
			default:
				return truth(!stops)
		}
	}
}

function needsNumber(run: Run, op: string, value: FormulaValue, node: FormulaNode): FormulaValue {
	return run.mistake('type', `"${op}" needs numbers, but got ${typeLabel(value.type)}.`, node.from, node.to)
}

function needsBoolean(run: Run, value: FormulaValue, node: FormulaNode): FormulaValue {
	return run.mistake('type', `Expected true or false, but got ${typeLabel(value.type)}.`, node.from, node.to)
}

function madeList(run: Run, value: FormulaValue[], node: FormulaNode): FormulaValue {
	if (value.length > FORMULA_LIMITS.list) return run.fail('limit', 'This list has more than 10,000 items.', node.from, node.to)
	return { type: 'list', value }
}

/** Text within the limit in UTF-16 units is within it in characters, so it needs no counting. */
function madeText(run: Run, value: string, node: FormulaNode): FormulaValue {
	if (value.length <= FORMULA_LIMITS.text) return run.reads(value.length, node) ? { type: 'text', value } : FAILED
	try {
		return makeText(value, run.ctx)
	} catch (error) {
		return run.caught(error, node)
	}
}

/** `+` on anything but two numbers. */
function added(run: Run, x: FormulaValue, y: FormulaValue, node: FormulaNode): FormulaValue {
	if (x.type === 'richtext' || y.type === 'richtext') {
		try {
			return makeRichText([...textRuns(x), ...textRuns(y)], run.ctx)
		} catch (error) {
			return run.caught(error, node)
		}
	}
	if (x.type === 'text' || y.type === 'text' || x.type === 'empty' || y.type === 'empty') return madeText(run, formatFormulaValue(x) + formatFormulaValue(y), node)
	return run.mistake('type', `Can't add ${typeLabel(x.type)} and ${typeLabel(y.type)}.`, node.from, node.to)
}

function indexed(run: Run, target: FormulaValue, index: FormulaValue, node: Extract<FormulaNode, { kind: 'index' }>): FormulaValue {
	if (index.type !== 'number') return run.mistake('type', 'A list index must be a number.', node.index.from, node.index.to)
	const at = Math.trunc(index.value)
	if (target.type === 'list' || target.type === 'empty') return listOf(target).at(at) ?? EMPTY
	if (target.type === 'text' || target.type === 'richtext') {
		try {
			return markedAt(target, graphemes(textOf(target), run.ctx), at, run.ctx)
		} catch (error) {
			return run.caught(error, node)
		}
	}
	return run.mistake('type', `Only lists and text can be indexed, but this is ${typeLabel(target.type)}.`, node.expr.from, node.expr.to)
}

const FITS = (): string | null => null

/** Says what's wrong with a value for one of a function's arguments; null when it fits. */
function argumentCheck(spec: FormulaCallableSpec, i: number): (value: FormulaValue) => string | null {
	const param = spec.params[Math.min(i, spec.params.length - 1)]
	const types: FormulaValueType[] = Array.isArray(param.type) ? param.type : [param.type]
	if (types.includes('any')) return FITS
	const usual = types[0]
	const text = types.includes('text')
	const blank = text || types.includes('list') || types.includes('image')
	return (value) => {
		const type = value.type
		if (type === usual || types.includes(type) || (type === 'richtext' && text) || (type === 'empty' && blank)) return null
		return `${spec.name}() needs ${types.map(typeLabel).join(' or ')} for "${param.name}", but got ${typeLabel(type)}.`
	}
}

/** Whether a branch's failure waits until that branch is the one chosen. A limit stops the formula. */
const waits = (failure: Run['failure']) => failure instanceof FormulaImagePending || failure!.kind === 'runtime'

/** Two branches (`if()`, `?:`): both are worked out, so a mistake in either shows, and one is given. */
function either(run: Run, label: string, then: Step, otherwise: Step, nodes: FormulaNode[], first: boolean): FormulaValue {
	let missed: Run['failure'] = null
	let x = then(run)
	if (x === FAILED) {
		if (!waits(run.failure)) return FAILED
		if (first) missed = run.failure
		x = EMPTY
	}
	let y = otherwise(run)
	if (y === FAILED) {
		if (!waits(run.failure)) return FAILED
		if (!first) missed = run.failure
		y = EMPTY
	}
	if (x.type !== y.type && x.type !== 'empty' && y.type !== 'empty') {
		const kinds = [branchKind(x.type), branchKind(y.type)]
		if (kinds[0] !== kinds[1]) {
			const message = branchMismatch(label, kinds)
			for (const node of nodes) if (run.mistake('type', message, node.from, node.to) === FAILED) return FAILED
		}
	}
	if (missed) {
		run.failure = missed
		return FAILED
	}
	return first ? x : y
}

/** Built-in functions that take their arguments unevaluated, run here without making a thunk of each. */
const special: Record<string, (args: Step[], node: Call) => Step> = {
	if([condition, then, otherwise], node) {
		const branches = node.args.slice(1)
		return (run) => {
			const taken = condition(run)
			if (taken === FAILED) return FAILED
			if (taken.type !== 'boolean' && taken.type !== 'empty') return run.fail('runtime', conditionMessage('if', taken), node.from, node.to)
			const first = taken.type === 'boolean' && !!taken.value
			if (otherwise) return either(run, 'if()', then, otherwise, branches, first)
			const value = then(run)
			if (first) return value
			return value === FAILED && !waits(run.failure) ? FAILED : EMPTY
		}
	},
	ifs(args, node) {
		const pairs = args.length >> 1
		/** Where each branch is among the arguments: after its condition, and the fallback last. */
		const places = Array.from({ length: pairs }, (_, i) => i * 2 + 1)
		if (args.length % 2) places.push(args.length - 1)
		return (run) => {
			const values: FormulaValue[] = []
			const missed: Run['failure'][] = []
			const kinds: string[] = []
			for (const place of places) {
				let value = args[place](run)
				missed.push(null)
				if (value === FAILED) {
					if (!waits(run.failure)) return FAILED
					missed[missed.length - 1] = run.failure
					value = EMPTY
				}
				values.push(value)
			}
			for (const value of values) {
				const kind = branchKind(value.type)
				if (kind !== 'empty' && !kinds.includes(kind)) kinds.push(kind)
			}
			if (kinds.length > 1) {
				const message = branchMismatch('ifs()', kinds)
				for (let i = 0; i < places.length; i++) {
					const { from, to } = node.args[places[i]]
					if (values[i].type !== 'empty' && run.mistake('type', message, from, to) === FAILED) return FAILED
				}
			}
			let at = 0
			for (; at < pairs; at++) {
				const taken = args[at * 2](run)
				if (taken === FAILED) return FAILED
				if (taken.type !== 'boolean' && taken.type !== 'empty') return run.fail('runtime', conditionMessage('ifs', taken), node.from, node.to)
				if (taken.type === 'boolean' && taken.value) break
			}
			if (at === places.length) return EMPTY
			if (!missed[at]) return values[at]
			run.failure = missed[at]
			return FAILED
		}
	},
	ifError([attempt, fallback]) {
		return (run) => {
			const value = attempt(run)
			if (value !== FAILED || run.failure instanceof FormulaImagePending || run.failure!.kind !== 'runtime') return value
			return fallback(run)
		}
	},
	and: (args, node) => settle('and', false, args, node),
	or: (args, node) => settle('or', true, args, node),
}

/** `and()` and `or()`: arguments are asked in order until one is the answer that settles it. */
function settle(name: string, settles: boolean, args: Step[], node: Call): Step {
	return (run) => {
		for (const arg of args) {
			const value = arg(run)
			if (value === FAILED) return FAILED
			if (value.type !== 'boolean' && value.type !== 'empty') return run.fail('runtime', conditionMessage(name, value), node.from, node.to)
			if ((value.type === 'boolean' && !!value.value) === settles) return truth(settles)
		}
		return truth(!settles)
	}
}

/** By the function that runs it, so an app's own `if` runs as the app wrote it. */
const inline = /* @__PURE__ */ new Map<FormulaCallableSpec['impl'], (args: Step[], node: Call) => Step>(
	/* @__PURE__ */ logicFunctions.flatMap((spec) => ('impl' in spec && Object.hasOwn(special, spec.name) ? [[spec.impl, special[spec.name]] as const] : [])),
)

export type FormulaResult = Pick<Run, 'value' | 'failure' | 'thrown'>

function runStep(root: Step, options: FormulaEvalOptions, collect: FormulaError[] | undefined): FormulaResult {
	const run = new Run(options, collect)
	const value = root(run)
	if (value === FAILED) return run
	run.value = value
	run.failure = null
	return run
}

/** Runs a formula once, keeping nothing: its `value`, or the `failure` that stopped it (`thrown()` as an Error). */
export function runOnce(ast: FormulaNode, options: FormulaEvalOptions, collect: FormulaError[] | undefined): FormulaResult {
	return runStep(new Compiler(options.registry, null).compile(ast, null), options, collect)
}

export type FormulaProgram = {
	run(options: FormulaEvalOptions, collect: FormulaError[] | undefined): FormulaResult
	/** Whether a registry gives the functions this was made with. */
	fits(registry: FormulaRegistry): boolean
}

/** A formula's program, to keep and run on many rows. */
export function compileFormula(ast: FormulaNode, registry: FormulaRegistry): FormulaProgram {
	const whole = new Whole()
	const root = new Compiler(registry, whole).compile(ast, null)
	return {
		run: (options, collect) => runStep(root, options, collect),
		fits(now) {
			// The kit's own registries always give a name the same function; an app's may not, so it's asked again.
			if (now === registry && registryIsFixed(now)) return true
			for (const [name, spec] of whole.found) if (now.get(name) !== spec) return false
			return true
		},
	}
}
