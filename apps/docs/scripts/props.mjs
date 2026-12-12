/**
 * `npm run props`: each public component's props, read from its TypeScript, written to
 * apps/docs/src/props/ for the docs' API Reference tables. `--check` (in `npm run check:design`)
 * fails when those files are stale or a public prop has no comment; `--missing` lists those props.
 *
 * A public component is a `.svelte` file some package's `exports` entry exports, under one name or
 * several (`Dialog.Content` and `DialogContent` are one file). Its props are the type on its
 * `$props()`: TypeScript resolves that type, and every prop declared in this repo gets a row (its
 * name, its type as written, its default and whether it's `$bindable` from the destructuring, and
 * its description from the comment on it). Props a type from a dependency brings in (an element's
 * attributes, a Bits UI part's props) aren't listed one by one: the file names those types under
 * `extends`.
 *
 * Nothing is run: the scripts are read as text, the way svelte-check reads them.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { byCodePoint, exportFor, exportedNames, packagesOf, resolveRelative } from '../../catalog/scripts/entries.mjs'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
/** Where the generated files go, one per component, plus index.json. */
export const OUT = join(REPO, 'apps/docs/src/props')
/** A public prop with no doc comment fails `npm run props` and `check:props`: the comment is its description in the docs. */
export const REQUIRE_DESCRIPTIONS = true

const posix = (p) => p.split(sep).join('/')
const rel = (file) => posix(relative(REPO, file))

/** A Svelte file's scripts: the module script, then the instance script, and the `generics` attribute. */
export function svelteScripts(text) {
	let module = ''
	let instance = ''
	let generics = ''
	for (const [, attrs, body] of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
		if (/\bmodule\b|context=["']module["']/.test(attrs)) module += body
		else {
			instance += body
			generics = /\bgenerics=(["'])([\s\S]*?)\1/.exec(attrs)?.[2] ?? ''
		}
	}
	return { module, instance, generics }
}

// ---------------------------------------------------------------------------------------------
// Which components are public, and under which names.

const parseTs = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const moduleText = (file) => {
	const text = readFileSync(file, 'utf8')
	return file.endsWith('.svelte') ? svelteScripts(text).module : text
}

/**
 * What `name` exported from `file` is: `{ svelte: file }` for a component, `{ namespace: file }`
 * for a namespace (`export * as Dialog`), or null for anything else (a function, a type, a name from
 * another package). Follows re-exports through relative files.
 */
export function resolveExport(file, name, seen = new Set()) {
	const key = `${file}#${name}`
	if (seen.has(key) || !existsSync(file)) return null
	seen.add(key)
	if (file.endsWith('.svelte')) return name === 'default' ? { svelte: file } : null
	if (!/\.(ts|js|mjs)$/.test(file)) return null
	const sf = parseTs(file, moduleText(file))
	const target = (spec) => (spec.startsWith('.') ? resolveRelative(file, spec) : null)
	/** A local binding: what an import brings in under `local`. */
	const local = (localName) => {
		for (const s of sf.statements) {
			if (!ts.isImportDeclaration(s) || !s.importClause || s.importClause.isTypeOnly) continue
			const from = target(s.moduleSpecifier.text)
			if (!from) continue
			const c = s.importClause
			if (c.name?.text === localName) return resolveExport(from, 'default', seen)
			if (c.namedBindings && ts.isNamespaceImport(c.namedBindings) && c.namedBindings.name.text === localName) return { namespace: from }
			if (c.namedBindings && ts.isNamedImports(c.namedBindings))
				for (const el of c.namedBindings.elements) if (el.name.text === localName && !el.isTypeOnly) return resolveExport(from, (el.propertyName ?? el.name).text, seen)
		}
		return null
	}
	for (const s of sf.statements) {
		if (!ts.isExportDeclaration(s) || s.isTypeOnly) continue
		const from = s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) ? target(s.moduleSpecifier.text) : null
		if (!s.exportClause) continue
		if (ts.isNamespaceExport(s.exportClause)) {
			if (s.exportClause.name.text === name && from) return { namespace: from }
			continue
		}
		for (const el of s.exportClause.elements) {
			if (el.name.text !== name || el.isTypeOnly) continue
			const inner = (el.propertyName ?? el.name).text
			return s.moduleSpecifier ? (from ? resolveExport(from, inner, seen) : null) : local(inner)
		}
	}
	for (const s of sf.statements) {
		if (!ts.isExportDeclaration(s) || s.isTypeOnly || s.exportClause || !s.moduleSpecifier) continue
		const from = target(s.moduleSpecifier.text)
		const found = from && resolveExport(from, name, seen)
		if (found) return found
	}
	return null
}

/** Each public component file, with every `{ entry, name }` it's exported as (`name` may be `Dialog.Content`). */
export function publicComponents(root = REPO) {
	/** @type {Map<string, { entry: string, name: string }[]>} */
	const byFile = new Map()
	const add = (file, entry, name) => {
		if (!byFile.has(file)) byFile.set(file, [])
		const list = byFile.get(file)
		if (!list.some((n) => n.entry === entry && n.name === name)) list.push({ entry, name })
	}
	for (const pkg of packagesOf(root)) {
		for (const [key, target] of Object.entries(pkg.exports)) {
			if (key.includes('*') || typeof target !== 'string') continue
			const entryFile = join(pkg.dir, target)
			if (!/\.(ts|js|mjs|svelte)$/.test(entryFile) || !existsSync(entryFile)) continue
			const entry = key === '.' ? pkg.name : `${pkg.name}/${key.slice(2)}`
			for (const n of exportedNames(entryFile)) {
				if (n.startsWith('type ') || n.startsWith('* from')) continue
				const found = resolveExport(entryFile, n)
				if (found?.svelte) add(found.svelte, entry, n === 'default' ? entry.split('/').pop() : n)
				else if (found?.namespace)
					for (const inner of exportedNames(found.namespace)) {
						if (inner.startsWith('type ') || inner.startsWith('* from')) continue
						const part = resolveExport(found.namespace, inner)
						if (part?.svelte) add(part.svelte, entry, `${n}.${inner}`)
					}
			}
		}
	}
	for (const list of byFile.values()) list.sort((a, b) => byCodePoint(a.entry, b.entry) || byCodePoint(a.name, b.name))
	return new Map([...byFile].sort(([a], [b]) => byCodePoint(a, b)))
}

// ---------------------------------------------------------------------------------------------
// Each component's props, from a TypeScript program over its scripts.

/** The TypeScript file read in place of a Svelte file: its scripts, with its generics as aliases. */
const VIRTUAL = '.__props.ts'
const SHIM = join(REPO, '__props-shim.d.ts')
const SHIM_TEXT = `/// <reference types="svelte" />
declare module '*.svelte' {
	import type { Component } from 'svelte'
	const component: Component<any>
	export default component
}
`

/** `T extends string = 'a', K` → `type T = string; type K = unknown`, so a generic component's script type-checks on its own. */
function genericAliases(generics) {
	if (!generics.trim()) return ''
	const sf = parseTs('g.ts', `function g<${generics}>() {}`)
	const fn = sf.statements[0]
	if (!fn || !ts.isFunctionDeclaration(fn)) return ''
	return (fn.typeParameters ?? []).map((p) => `type ${p.name.text} = ${p.constraint?.getText(sf) ?? p.default?.getText(sf) ?? 'unknown'};`).join(' ') + '\n'
}

function virtualText(file) {
	const { module, instance, generics } = svelteScripts(readFileSync(file, 'utf8'))
	return `${module}\n${genericAliases(generics)}${instance}\n`
}

function program(files) {
	const options = {
		target: ts.ScriptTarget.ESNext,
		module: ts.ModuleKind.ESNext,
		moduleResolution: ts.ModuleResolutionKind.Bundler,
		resolveJsonModule: true,
		allowJs: true,
		strict: false,
		strictNullChecks: true,
		noEmit: true,
		skipLibCheck: true,
		types: [],
	}
	const host = ts.createCompilerHost(options, true)
	const texts = new Map(files.map((f) => [f + VIRTUAL, virtualText(f)]))
	texts.set(SHIM, SHIM_TEXT)
	const { fileExists, readFile, getSourceFile } = host
	host.fileExists = (f) => texts.has(f) || fileExists.call(host, f)
	host.readFile = (f) => texts.get(f) ?? readFile.call(host, f)
	host.getSourceFile = (f, lang, ...rest) => (texts.has(f) ? ts.createSourceFile(f, texts.get(f), lang, true, ts.ScriptKind.TS) : getSourceFile.call(host, f, lang, ...rest))
	return ts.createProgram([SHIM, ...texts.keys()].filter((f) => f !== SHIM).concat(SHIM), options, host)
}

const outside = (node) => /[\\/]node_modules[\\/]/.test(node.getSourceFile().fileName)
const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()

/** The `let { … }: T = $props()` (or `let props: T = $props()`) in a script. */
function propsDeclaration(sf) {
	let found = null
	const visit = (node) => {
		if (found) return
		if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer) && ts.isIdentifier(node.initializer.expression) && node.initializer.expression.text === '$props') found = node
		else ts.forEachChild(node, visit)
	}
	visit(sf)
	return found
}

/** What the destructuring says about each prop: its default and whether it's `$bindable`, and the rest's name. */
function destructured(decl, sf) {
	/** @type {Map<string, { default?: string, bindable: boolean }>} */
	const props = new Map()
	let rest = null
	if (!ts.isObjectBindingPattern(decl.name)) return { props, rest }
	for (const el of decl.name.elements) {
		if (el.dotDotDotToken) {
			rest = el.name.getText(sf)
			continue
		}
		const name = (el.propertyName ?? el.name).getText(sf).replace(/^['"]|['"]$/g, '')
		let init = el.initializer
		let bindable = false
		if (init && ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === '$bindable') {
			bindable = true
			init = init.arguments[0]
		}
		const value = init ? oneLine(init.getText(sf)) : undefined
		props.set(name, { ...(value !== undefined && value !== 'undefined' ? { default: value } : {}), bindable })
	}
	return { props, rest }
}

const TRIMS = new Set(['Omit', 'Pick', 'Partial', 'Required', 'Readonly', 'WithoutChild', 'WithoutChildren', 'WithoutChildrenOrChild'])

/**
 * The types from dependencies a props type takes props from, as this repo writes them
 * (`HTMLButtonAttributes`, `DialogPrimitive.ContentProps`): the props type's own syntax is followed
 * through this repo's aliases and interfaces until it names a type declared in a dependency.
 */
function inheritedTypes(node, checker, seen = new Set()) {
	if (!node || seen.has(node)) return []
	seen.add(node)
	const sf = node.getSourceFile()
	if (ts.isParenthesizedTypeNode(node)) return inheritedTypes(node.type, checker, seen)
	if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) return node.types.flatMap((t) => inheritedTypes(t, checker, seen))
	if (!ts.isTypeReferenceNode(node) && !ts.isExpressionWithTypeArguments(node)) return []
	const nameNode = ts.isTypeReferenceNode(node) ? node.typeName : node.expression
	let sym = checker.getSymbolAtLocation(nameNode)
	if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym)
	const decls = sym?.declarations ?? []
	const args = [...(node.typeArguments ?? [])]
	if (!decls.length) return []
	if (decls.every(outside)) {
		// `Omit<DialogContentProps, 'child'>` reads as the type it trims.
		if (TRIMS.has(sym.name) && args.length) return inheritedTypes(args[0], checker, seen)
		return [oneLine(node.getText(sf))]
	}
	const found = args.flatMap((a) => inheritedTypes(a, checker, seen))
	for (const d of decls) {
		if (outside(d)) continue
		if (ts.isTypeAliasDeclaration(d)) found.push(...inheritedTypes(d.type, checker, seen))
		else if (ts.isInterfaceDeclaration(d)) for (const h of d.heritageClauses ?? []) for (const t of h.types) found.push(...inheritedTypes(t, checker, seen))
	}
	return found
}

/** Whether a declaration sits in a generic type the component doesn't own (`WithElementRef<T, U>`), so its written type uses that type's parameters. */
const inGeneric = (decl) => {
	for (let n = decl.parent; n; n = n.parent) if ((ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) && n.typeParameters?.length) return true
	return false
}

const isSnippet = (text) => /^(?:\(?\s*)?Snippet\b/.test(text.replace(/^\(|\)$/g, ''))

/** One component's generated record. */
function componentProps(file, names, prog) {
	const checker = prog.getTypeChecker()
	const sf = prog.getSourceFile(file + VIRTUAL)
	const record = { file: rel(file), names, props: [], extends: [] }
	const decl = sf && propsDeclaration(sf)
	if (!decl) return record
	const { props: given, rest } = destructured(decl, sf)
	if (rest) record.rest = true
	if (!decl.type) {
		for (const [name, d] of given) record.props.push({ name, type: 'unknown', required: false, ...d, description: '' })
		return record
	}
	const type = checker.getTypeFromTypeNode(decl.type)
	const symbols = type.isUnion() ? [...new Map(type.types.flatMap((t) => checker.getPropertiesOfType(t)).map((s) => [s.name, s])).values()] : checker.getPropertiesOfType(type)
	for (const sym of symbols) {
		const decls = sym.declarations ?? []
		if (!decls.length || decls.every(outside)) continue
		const own = decls.find((d) => !outside(d))
		const optional = (sym.flags & ts.SymbolFlags.Optional) !== 0 || (type.isUnion() && type.types.some((t) => !checker.getPropertyOfType(t, sym.name)))
		const written = own && (ts.isPropertySignature(own) || ts.isPropertyDeclaration(own)) && own.type && !inGeneric(own) ? oneLine(own.type.getText(own.getSourceFile())) : null
		const typeText = written ?? checker.typeToString(checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(sym, decl)), undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope)
		const d = given.get(sym.name) ?? { bindable: false }
		const description = ts.displayPartsToString(sym.getDocumentationComment(checker)).trim()
		const tags = Object.fromEntries(sym.getJsDocTags(checker).map((t) => [t.name, ts.displayPartsToString(t.text ?? []).trim()]))
		const fn = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(sym, decl)).getCallSignatures().length > 0
		const kind = isSnippet(typeText) ? 'snippet' : fn && /^on[a-z]/.test(sym.name) ? 'event' : 'prop'
		record.props.push({
			name: sym.name,
			kind,
			type: typeText,
			required: !optional,
			...(d.default !== undefined ? { default: d.default } : tags.default ? { default: tags.default } : {}),
			...(d.bindable ? { bindable: true } : {}),
			...('deprecated' in tags ? { deprecated: tags.deprecated || true } : {}),
			description,
		})
	}
	record.extends = [...new Set(inheritedTypes(decl.type, checker))]
	return record
}

/** The generated files, by path under OUT: one per component, and index.json mapping entry → name → file. */
export function generate(root = REPO) {
	const components = publicComponents(root)
	const prog = program([...components.keys()])
	/** @type {Map<string, string>} */
	const files = new Map()
	/** @type {Record<string, Record<string, string>>} */
	const index = {}
	const missing = []
	for (const [file, names] of components) {
		const record = componentProps(file, names, prog)
		const out = posix(relative(join(root, 'packages'), file)).replace(/\/src\//, '/').replace(/\.svelte$/, '.json')
		files.set(out, JSON.stringify(record, null, '\t') + '\n')
		for (const { entry, name } of names) (index[entry] ??= {})[name] = out
		for (const p of record.props) if (!p.description) missing.push(`${record.file}: ${p.name}`)
	}
	const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => byCodePoint(a, b)).map(([e, m]) => [e, Object.fromEntries(Object.entries(m).sort(([a], [b]) => byCodePoint(a, b)))]))
	files.set('index.json', JSON.stringify(sorted, null, '\t') + '\n')
	return { files, missing }
}

const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : [])

/** The files that differ from what's on disk: changed, new, or there but no longer generated. */
export function stale(files, out = OUT) {
	const problems = []
	for (const [path, text] of files) {
		const full = join(out, path)
		if (!existsSync(full)) problems.push(`${path} is missing`)
		else if (readFileSync(full, 'utf8') !== text) problems.push(`${path} is out of date`)
	}
	for (const full of walk(out)) {
		const path = posix(relative(out, full))
		if (!files.has(path)) problems.push(`${path} isn't generated any more`)
	}
	return problems
}

function main(args) {
	const { files, missing } = generate()
	if (args.includes('--missing')) {
		for (const m of missing) console.log(m)
		console.log(`${missing.length} public props have no comment.`)
		return 0
	}
	const noComment = REQUIRE_DESCRIPTIONS && missing.length
	if (noComment) {
		for (const m of missing) console.error(`${m} has no comment: write one on the prop (/** … */)`)
	}
	if (args.includes('--check')) {
		const problems = stale(files)
		for (const p of problems) console.error(`apps/docs/src/props/${p}`)
		if (problems.length) console.error(`Component props are generated: run \`npm run props\` and commit apps/docs/src/props.`)
		return problems.length || noComment ? 1 : 0
	}
	rmSync(OUT, { recursive: true, force: true })
	for (const [path, text] of files) {
		mkdirSync(dirname(join(OUT, path)), { recursive: true })
		writeFileSync(join(OUT, path), text)
	}
	console.log(`Wrote ${files.size - 1} components' props to apps/docs/src/props${missing.length ? ` (${missing.length} props have no comment; --missing lists them)` : ''}.`)
	return noComment ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
