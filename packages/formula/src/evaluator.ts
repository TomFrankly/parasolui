/** Runs formulas against an explicit scope. No eval, no globals: compile.ts makes the closures. */
import type { FormulaError, FormulaEvalOptions, FormulaImage, FormulaImageLoad, FormulaNode, FormulaRegistry, FormulaValue } from './types'

import { compileFormula, runOnce, type FormulaProgram, type FormulaResult } from './compile'
import { FormulaImagePending, imageKey } from './image'
import { parseFormula } from './parser'
import { EMPTY, withoutStacks } from './values'

export type FormulaRun = {
	value: FormulaValue | null
	errors: FormulaError[]
	/**
	 * Set when an image function needed an image nobody has loaded yet.
	 * `runFormulaAsync` loads it and runs again.
	 */
	pending?: FormulaImage
}

export function evaluateFormula(
	ast: FormulaNode,
	options: FormulaEvalOptions,
): FormulaValue {
	const out = runOnce(ast, options, options.collect)
	if (out.failure) throw out.thrown()
	return out.value as FormulaValue
}

/** A formula parsed once, to run against many rows (`runParsedFormula`). */
export type ParsedFormula = { ast: FormulaNode | null; errors: FormulaError[]; blank: boolean }

/** Parses a formula once; run it with `runParsedFormula` for each row. */
export function prepareFormula(source: string): ParsedFormula {
	if (!source.trim()) return { ast: null, errors: [], blank: true }
	const parsed = parseFormula(source)
	return { ast: parsed.ast ?? null, errors: parsed.errors, blank: false }
}

export function runFormula(
	source: string,
	options: FormulaEvalOptions,
): FormulaRun {
	return runParsedFormula(prepareFormula(source), options)
}

/** `runFormula` without parsing again: the same result for the same formula. */
export function runParsedFormula(
	parsed: ParsedFormula,
	options: FormulaEvalOptions,
): FormulaRun {
	// The app holds the parse, and may have changed it since the last run.
	return run(parsed, options, runOnce)
}

/** `runParsedFormula` for a parse nobody else holds, so it can't have changed: its program is kept. */
export function runOwnFormula(parsed: ParsedFormula, options: FormulaEvalOptions): FormulaRun {
	return run(parsed, options, runKept)
}

function run(parsed: ParsedFormula, options: FormulaEvalOptions, how: typeof runOnce): FormulaRun {
	if (parsed.blank) return { value: EMPTY, errors: [] }
	if (parsed.errors.length || !parsed.ast) {
		return { value: null, errors: parsed.errors }
	}
	const collect: FormulaError[] = []
	const { value, failure } = withoutStacks(() => how(parsed.ast!, options, collect))
	if (failure instanceof FormulaImagePending) {
		return {
			value: null,
			errors: [{ kind: 'runtime', message: failure.message, from: 0, to: 0 }],
			pending: failure.image,
		}
	}
	if (failure) {
		const { kind, message, from, to } = failure
		const seen = collect.some((item) => item.kind === kind && item.from === from && item.message === message)
		if (!seen) collect.push({ kind, message, from, to })
	}
	return collect.length ? { value: null, errors: collect } : { value, errors: collect }
}

/** Each parsed formula's program, kept while the parse is. */
const programs = new WeakMap<FormulaNode, FormulaProgram>()

function runKept(ast: FormulaNode, options: FormulaEvalOptions, collect: FormulaError[] | undefined): FormulaResult {
	let program = programs.get(ast)
	if (!program?.fits(options.registry)) programs.set(ast, (program = compileFormula(ast, options.registry)))
	return program.run(options, collect)
}

export type FormulaAsyncOptions = FormulaEvalOptions & {
	/**
	 * Loads one image: fetches it, or takes the screenshot. Null when it
	 * can't be loaded. Called only for images the formula actually needs.
	 */
	loadImage: (image: FormulaImage) => Promise<FormulaImageLoad | null>
	/**
	 * Load the images in the result that have no address yet, so a chosen
	 * screenshot is taken. On by default.
	 */
	materialize?: boolean
}

export type FormulaAsyncRun = FormulaRun & {
	/** The images that were loaded, in order. A screenshot here was taken. */
	loaded: FormulaImage[]
}

/** More images than this in one formula is a limit error. */
const MAX_IMAGE_LOADS = 24

/**
 * Runs a formula that may need image details. Each time an image function
 * asks about an image nobody has loaded, this loads it and runs the
 * formula again. Evaluation is pure, so the run that finishes is the same
 * run, with the details filled in. A screenshot is only taken when the
 * branch the formula chooses needs it.
 */
export async function runFormulaAsync(
	source: string,
	options: FormulaAsyncOptions,
): Promise<FormulaAsyncRun> {
	const cache = new Map<string, FormulaImageLoad | null>()
	const loaded: FormulaImage[] = []
	const load = async (image: FormulaImage) => {
		const key = imageKey(image)
		if (cache.has(key)) return cache.get(key) ?? null
		let result: FormulaImageLoad | null = null
		try {
			result = await options.loadImage(image)
		} catch {
			result = null
		}
		cache.set(key, result)
		loaded.push(image)
		return result
	}
	const withLoaded = (image: FormulaImage): FormulaImage => {
		const hit = cache.get(imageKey(image))
		if (!hit) return image
		return { ...image, url: hit.url ?? image.url, info: hit.info }
	}
	const attach = (value: FormulaValue): FormulaValue => {
		if (value.type === 'image') return { type: 'image', value: withLoaded(value.value) }
		if (value.type === 'list' && value.value.some((item) => item.type === 'image' || item.type === 'list')) {
			return { type: 'list', value: value.value.map(attach) }
		}
		return value
	}
	const runOptions: FormulaEvalOptions = {
		...options,
		resolveVariable: (key) => attach(options.resolveVariable(key)),
		imageInfo: (image) => {
			const key = imageKey(image)
			if (cache.has(key)) return cache.get(key)?.info ?? null
			return options.imageInfo?.(image)
		},
	}
	for (let attempt = 0; ; attempt++) {
		const run = runFormula(source, runOptions)
		if (!run.pending) {
			if (!run.value || options.materialize === false) return { ...run, loaded }
			const missing = imagesWithoutUrl(run.value)
			for (const image of missing) await load(image)
			return { ...run, value: attach(run.value), loaded }
		}
		if (cache.has(imageKey(run.pending))) {
			return {
				value: null,
				errors: [
					{ kind: 'runtime', message: "This image couldn't be loaded.", from: 0, to: 0 },
				],
				loaded,
			}
		}
		if (attempt >= MAX_IMAGE_LOADS) {
			return {
				value: null,
				errors: [
					{
						kind: 'limit',
						message: 'This formula looks at too many images.',
						from: 0,
						to: 0,
					},
				],
				loaded,
			}
		}
		await load(run.pending)
	}
}

function imagesWithoutUrl(value: FormulaValue): FormulaImage[] {
	if (value.type === 'image') return value.value.url ? [] : [value.value]
	if (value.type === 'list') return value.value.flatMap(imagesWithoutUrl)
	return []
}
