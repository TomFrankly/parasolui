/**
 * The packages' public entry points: each package.json `exports` key, the names each one exports,
 * the modules each one can load, and every `@parasolui/…` import in the repo that isn't one of
 * them. Read from the source with TypeScript's parser, nothing run. entries.test.ts holds the rules.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

/** @typedef {{ dir: string, name: string, exports: Record<string, string>, sideEffects: unknown }} Pkg */

/** Every workspace package under packages/. @param {string} root @returns {Pkg[]} */
export function packagesOf(root) {
	return readdirSync(join(root, 'packages'))
		.filter((d) => existsSync(join(root, 'packages', d, 'package.json')))
		.map((d) => {
			const pkg = JSON.parse(readFileSync(join(root, 'packages', d, 'package.json'), 'utf8'))
			return { dir: join(root, 'packages', d), name: pkg.name, exports: typeof pkg.exports === 'string' ? { '.': pkg.exports } : pkg.exports ?? {}, sideEffects: pkg.sideEffects }
		})
		.sort((a, b) => byCodePoint(a.name, b.name))
}

/** Sorts by code point, the same on every machine (`localeCompare` follows the OS locale). @param {string} a @param {string} b */
export const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** The file a relative import names, as Vite resolves it here. @param {string} from @param {string} spec */
export function resolveRelative(from, spec) {
	const base = resolve(dirname(from), spec.split('?')[0])
	const tries = [base, base.replace(/\.js$/, '.ts'), `${base}.ts`, `${base}.svelte.ts`, `${base}.js`, `${base}.mjs`, join(base, 'index.ts'), join(base, 'index.js')]
	return tries.find((f) => existsSync(f) && statSync(f).isFile()) ?? null
}

/** A key of `exports` that matches `key`, with `*` patterns. @param {Record<string, string>} map @param {string} key */
export function exportFor(map, key) {
	if (Object.hasOwn(map, key)) return map[key]
	for (const [pattern, target] of Object.entries(map)) {
		const [pre, post, more] = pattern.split('*')
		if (post === undefined || more !== undefined) continue
		if (key.startsWith(pre) && key.endsWith(post) && key.length > pre.length + post.length) return target.replace('*', key.slice(pre.length, key.length - post.length))
	}
	return null
}

/** A module's script: the file, or a Svelte file's `<script module>`. @param {string} file @param {boolean} [instance] also the instance script */
function scriptOf(file, instance = false) {
	const text = readFileSync(file, 'utf8')
	if (!file.endsWith('.svelte')) return text
	const blocks = [...text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
	return blocks
		.filter(([, attrs]) => instance || /\bmodule\b|context=["']module["']/.test(attrs))
		.map(([, , body]) => body)
		.join('\n')
}

/** @type {Map<string, ts.SourceFile>} each script parsed once, by its text: the checks ask for the same files several times */
const parsed = new Map()

/** @param {string} file @param {string} text */
function parse(file, text) {
	let sf = parsed.get(text)
	if (!sf) parsed.set(text, (sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)))
	return sf
}

const has = (/** @type {ts.Node} */ node, /** @type {ts.SyntaxKind} */ kind) => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind)

/**
 * The names a module exports, sorted: a value as `name`, a type as `type Name`, `default`, and
 * `* from '<package>'` for a re-export of another package. `export *` of a relative module is
 * followed. @param {string} file @param {Set<string>} [seen] @returns {string[]}
 */
export function exportedNames(file, seen = new Set()) {
	if (seen.has(file)) return []
	seen.add(file)
	if (!/\.(ts|js|mjs|svelte)$/.test(file)) return []
	const sf = parse(file, scriptOf(file))
	/** @type {Map<string, boolean>} local name → is a type */
	const local = new Map()
	for (const s of sf.statements) {
		if (ts.isImportDeclaration(s) && s.importClause) {
			const c = s.importClause
			if (c.name) local.set(c.name.text, c.isTypeOnly)
			if (c.namedBindings && ts.isNamedImports(c.namedBindings)) for (const el of c.namedBindings.elements) local.set(el.name.text, c.isTypeOnly || el.isTypeOnly)
			if (c.namedBindings && ts.isNamespaceImport(c.namedBindings)) local.set(c.namedBindings.name.text, c.isTypeOnly)
		} else if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) local.set(s.name.text, true)
	}
	/** @type {Set<string>} */
	const names = new Set(file.endsWith('.svelte') ? ['default'] : [])
	const add = (/** @type {string} */ name, /** @type {boolean} */ type) => names.add(name === 'default' ? name : type ? `type ${name}` : name)
	for (const s of sf.statements) {
		if (ts.isExportDeclaration(s)) {
			const spec = s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) ? s.moduleSpecifier.text : null
			if (!s.exportClause) {
				if (!spec) continue
				const target = spec.startsWith('.') ? resolveRelative(file, spec) : null
				if (target) for (const n of exportedNames(target, seen)) n !== 'default' && names.add(s.isTypeOnly && !n.startsWith('type ') ? `type ${n}` : n)
				else names.add(`* from '${spec}'`)
			} else if (ts.isNamespaceExport(s.exportClause)) add(s.exportClause.name.text, s.isTypeOnly)
			else for (const el of s.exportClause.elements) add(el.name.text, s.isTypeOnly || el.isTypeOnly || (!spec && local.get((el.propertyName ?? el.name).text) === true))
		} else if (ts.isExportAssignment(s)) names.add('default')
		else if (has(s, ts.SyntaxKind.ExportKeyword)) {
			if (has(s, ts.SyntaxKind.DefaultKeyword)) names.add('default')
			else if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) for (const n of bindingNames(d.name)) add(n, false)
			else if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) add(s.name.text, true)
			else if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s) || ts.isModuleDeclaration(s)) && s.name) add(s.name.text, false)
		}
	}
	return [...names].sort((a, b) => byCodePoint(a.replace(/^type /, ''), b.replace(/^type /, '')) || byCodePoint(a, b))
}

/** @param {ts.BindingName} name @returns {string[]} */
function bindingNames(name) {
	if (ts.isIdentifier(name)) return [name.text]
	return name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)))
}

/** Specifiers a module imports: static imports and re-exports, and `import()` of a string. @param {string} file */
export function importsOf(file) {
	if (!/\.(ts|js|mjs|svelte)$/.test(file)) return []
	const text = scriptOf(file, true)
	const sf = parse(file, text)
	// Imports and re-exports are top-level statements: only an `import()` can be deeper.
	const deep = /\bimport\s*\(/.test(text)
	/** @type {string[]} */
	const out = []
	const visit = (/** @type {ts.Node} */ node) => {
		if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
			const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly
			if (!typeOnly) out.push(node.moduleSpecifier.text)
		} else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) out.push(node.arguments[0].text)
		if (deep || node === sf) ts.forEachChild(node, visit)
	}
	visit(sf)
	if (file.endsWith('.svelte')) for (const m of readFileSync(file, 'utf8').matchAll(/<style[^>]*>[\s\S]*?@import\s+['"]([^'"]+)['"]/g)) out.push(m[1])
	return out
}

/**
 * Every file of `pkg` its entries can load: each target and what it imports, relative or through
 * the package's own name, statically or with `import()`. @param {Pkg} pkg
 */
export function reachable(pkg) {
	/** @type {Set<string>} */
	const files = new Set()
	const walk = (/** @type {string} */ file) => {
		if (files.has(file) || !file.startsWith(pkg.dir) || file.includes('/node_modules/')) return
		files.add(file)
		for (const spec of importsOf(file)) {
			if (spec.startsWith('.')) {
				const next = resolveRelative(file, spec)
				if (next) walk(next)
			} else if (spec === pkg.name || spec.startsWith(`${pkg.name}/`)) {
				const target = exportFor(pkg.exports, `.${spec.slice(pkg.name.length)}`)
				if (target && !target.includes('*')) walk(join(pkg.dir, target))
			}
		}
	}
	for (const target of Object.values(pkg.exports)) if (!target.includes('*')) walk(join(pkg.dir, target))
	return files
}

/** True when an expression only builds a value: no call, `new`, assignment or other statement. @param {ts.Expression | undefined} e @returns {boolean} */
function builds(e) {
	if (!e) return true
	if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isTypeOfExpression(e)) return builds(e.expression)
	if (ts.isLiteralExpression(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isIdentifier(e) || ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isClassExpression(e) || ts.isRegularExpressionLiteral(e)) return true
	if ([ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(e.kind)) return true
	if (ts.isPrefixUnaryExpression(e)) return builds(e.operand)
	if (ts.isTemplateExpression(e)) return e.templateSpans.every((s) => builds(s.expression))
	if (ts.isArrayLiteralExpression(e)) return e.elements.every((x) => builds(ts.isSpreadElement(x) ? x.expression : x))
	if (ts.isObjectLiteralExpression(e)) return e.properties.every((p) => (ts.isPropertyAssignment(p) ? builds(p.initializer) : ts.isSpreadAssignment(p) ? builds(p.expression) : true))
	if (ts.isPropertyAccessExpression(e)) return builds(e.expression)
	if (ts.isElementAccessExpression(e)) return builds(e.expression) && builds(e.argumentExpression)
	if (ts.isConditionalExpression(e)) return builds(e.condition) && builds(e.whenTrue) && builds(e.whenFalse)
	if (ts.isBinaryExpression(e)) return builds(e.left) && builds(e.right) && !ts.isAssignmentOperator(e.operatorToken.kind)
	return false
}

/**
 * What a module does as it loads beyond declaring things: each top-level statement that isn't an
 * import, export or declaration, and each import of a module for its effect alone (CSS aside, which
 * `sideEffects` covers by its extension). A call that sets a `const` counts as declaring it.
 * @param {string} file @returns {string[]}
 */
export function loadEffects(file) {
	if (!/\.(ts|js|mjs|svelte)$/.test(file)) return []
	const sf = parse(file, scriptOf(file))
	/** @type {string[]} */
	const out = []
	for (const s of sf.statements) {
		if (ts.isImportDeclaration(s)) {
			const spec = ts.isStringLiteral(s.moduleSpecifier) ? s.moduleSpecifier.text : ''
			if (!s.importClause && !/\.css(\?|$)/.test(spec)) out.push(s.getText(sf))
		} else if (ts.isExpressionStatement(s) || ts.isIfStatement(s) || ts.isForStatement(s) || ts.isForOfStatement(s) || ts.isForInStatement(s) || ts.isWhileStatement(s) || ts.isTryStatement(s) || ts.isBlock(s))
			out.push(s.getText(sf).split('\n')[0])
		else if (ts.isClassDeclaration(s) && s.members.some((m) => ts.isClassStaticBlockDeclaration(m) || (ts.isPropertyDeclaration(m) && has(m, ts.SyntaxKind.StaticKeyword) && !builds(m.initializer))))
			out.push(`class ${s.name?.text}: a static initializer`)
	}
	return out
}

/** Whether `file` matches the package's `sideEffects`, as a bundler reads it. @param {Pkg} pkg @param {string} file */
export function markedEffectful(pkg, file) {
	const s = pkg.sideEffects
	if (s === undefined || s === true) return true
	if (s === false) return false
	const rel = relative(pkg.dir, file)
	return /** @type {string[]} */ (s).some((glob) => {
		if (!glob.includes('/')) return new RegExp(`(^|/)${globRe(glob)}$`).test(rel)
		return new RegExp(`^${globRe(glob.replace(/^\.\//, ''))}$`).test(rel)
	})
}

/** @param {string} glob */
const globRe = (glob) => glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '(?:.*/)?')

const SCANNED = /\.(ts|js|mjs|svelte|css|md|html|json)$/
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git', '.claude', '.import', 'test-results', 'playwright-report'])

/** The repo's own source, docs and data: what may name an entry. @param {string} root */
export function repoFiles(root) {
	/** @type {string[]} */
	const out = []
	const walk = (/** @type {string} */ dir) => {
		for (const f of readdirSync(dir)) {
			if (SKIPPED_DIRS.has(f)) continue
			const p = join(dir, f)
			if (statSync(p).isDirectory()) walk(p)
			else if (SCANNED.test(f) && f !== 'package-lock.json') out.push(p)
		}
	}
	for (const top of ['apps', 'packages', 'docs']) if (existsSync(join(root, top))) walk(join(root, top))
	for (const f of readdirSync(root)) if (SCANNED.test(f) && f !== 'package-lock.json') out.push(join(root, f))
	return out
}

/** A whole quoted `@parasolui/<pkg>/<path>` (with an optional `?query`); a placeholder like `<name>` or `${x}` isn't one. */
const SPEC = /(?<=['"`])@parasolui\/([a-z-]+)((?:\/[\w.@-]+)*)(?:\?[\w&=.-]*)?(?=['"`])/g

/** An unquoted `@parasolui/<pkg>/<path>` in prose (a comment, a doc, a lint's message), which a reader copies into an import. Trailing dots end the sentence. */
const PROSE = /(?<![\w'"`/.-])@parasolui\/([a-z-]+)((?:\/[\w@-][\w.@-]*)+)/g

/** A relative module path in an import, a dynamic import or a CSS `@import`. */
const RELATIVE = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?)['"](\.{1,2}\/[^'"]+)['"]/g
const CODE = /\.(ts|js|mjs|svelte|css)$/
/** What comes before a module name an import loads. */
const IMPORTED = /(?:\bfrom|\bimport|\bimport\(|\bmock\(|\brequire\(|@import)\s*$/

/**
 * Every import in the repo that reaches past a package's entries: an `@parasolui/<pkg>/<path>` its
 * `exports` doesn't name, a bare `@parasolui/<pkg>` when it has no `.` entry, and a relative path
 * from outside a package into it. A line that means one on purpose (a test's made-up entry)
 * carries `entry-ok: <reason>`.
 * @param {string} root @param {Pkg[]} pkgs @returns {{ file: string, line: number, spec: string }[]}
 */
export function deepImports(root, pkgs) {
	const byName = new Map(pkgs.map((p) => [p.name, p]))
	/** @param {string} path @returns {Pkg | undefined} */
	const packageOf = (path) => pkgs.find((p) => path === p.dir || path.startsWith(p.dir + sep))
	/** @type {{ file: string, line: number, spec: string }[]} */
	const out = []
	for (const file of repoFiles(root)) {
		const text = readFileSync(file, 'utf8')
		const code = CODE.test(file)
		if (!text.includes('@parasolui/') && !(code && text.includes('../'))) continue
		const own = packageOf(file)
		text.split('\n').forEach((line, i) => {
			if (/\bentry-ok:/.test(line)) return
			const found = (/** @type {string} */ spec) => out.push({ file: relative(root, file), line: i + 1, spec })
			for (const m of line.matchAll(SPEC)) {
				const pkg = byName.get(`@parasolui/${m[1]}`)
				if (!pkg) continue
				// A bare package name is an import only where code loads it, in quotes (a dependency list or prose names it too).
				if (!m[2] && (line[(m.index ?? 1) - 1] === '`' || !IMPORTED.test(line.slice(0, (m.index ?? 1) - 1)))) continue
				if (!exportFor(pkg.exports, m[2] ? `.${m[2]}` : '.')) found(m[0])
			}
			// In prose, a path names an entry or one of the package's own files (its README).
			for (const m of line.matchAll(PROSE)) {
				const pkg = byName.get(`@parasolui/${m[1]}`)
				const sub = m[2].replace(/\.+$/, '')
				if (!pkg || exportFor(pkg.exports, `.${sub}`) || existsSync(join(pkg.dir, sub))) continue
				found(`@parasolui/${m[1]}${sub}`)
			}
			if (!code) return
			for (const m of line.matchAll(RELATIVE)) {
				const into = packageOf(resolve(dirname(file), m[1]))
				if (into && into !== own) found(m[1])
			}
		})
	}
	return out
}
