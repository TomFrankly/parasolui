// @vitest-environment node
/**
 * COMPONENTS.md lists every export of @parasolui/ui and nothing else. People and agents read it
 * before building a part of their own: a name missing from it gets rebuilt by hand, and a row for a
 * name that isn't exported sends them to an import that fails.
 *
 * What each entry exports comes from ENTRIES.md, which apps/catalog/scripts/entries.test.ts keeps
 * equal to the entry points. A row's names are the backticked names in its first cell (`type X` a
 * type, `X()` a function, `Dialog.Content` the `Content` part of the namespace); its Import cell
 * names the entries they come from, or an entry in the first cell names it for the names before it.
 * Fails when:
 * - an entry point in package.json `exports` isn't named in the file;
 * - a name an entry exports has no row that names it with that entry in its Import cell (two names
 *   for one thing, `Content` and `DialogContent`, need one mention);
 * - a row names something none of its entries export, or an entry that doesn't exist.
 * Rows that import only from another package (@parasolui/views, @parasolui/editor) aren't checked.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const PKG = join(__dirname, '..')
const read = (f: string) => readFileSync(join(PKG, f), 'utf8')
const KIT = '@parasolui/ui'

type Entries = Map<string, { file: boolean; names: Set<string> }>
type Row = { line: number; names: { name: string; from: string[] }[]; entries: string[] }

/** ENTRIES.md: each entry and the names it exports (`type ` dropped). */
function entriesOf(md: string): Entries {
	const out: Entries = new Map()
	let names: Set<string> | null = null
	for (const line of md.split('\n')) {
		const head = /^## `([^`]+)`( \(file\))?/.exec(line)
		if (head) {
			names = new Set()
			out.set(head[1], { file: !!head[2], names })
			continue
		}
		const name = /^- `(?:type )?([^`]+)`/.exec(line)
		if (name && names) names.add(name[1])
	}
	return out
}

/**
 * COMPONENTS.md's table rows: the names in the first cell, each with the entries it comes from.
 * A backticked entry in the first cell
 * (`` `A`, `B` (`@parasolui/ui/flags`); `C` (`@parasolui/ui/flourish`) ``) says where the names
 * before it come from; other names come from any entry in the Import cell.
 */
function rowsOf(md: string): Row[] {
	const rows: Row[] = []
	md.split('\n').forEach((line, i) => {
		if (!line.startsWith('| ') || /^\| (Part|---)/.test(line)) return
		const cells = line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim())
		if (cells.length < 3) return
		const ticked = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1])
		const entries = ticked(cells[1])
		const names: Row['names'] = []
		let pending: string[] = []
		for (const t of ticked(cells[0])) {
			if (t.startsWith('@')) {
				names.push(...pending.map((name) => ({ name, from: [t] })))
				pending = []
			} else pending.push(t.replace(/^type /, '').replace(/\(\)$/, ''))
		}
		names.push(...pending.map((name) => ({ name, from: entries })))
		rows.push({ line: i + 1, names, entries })
	})
	return rows
}

/** The member a row's name stands for: `Dialog.Content` is the `Content` its entry exports. */
const member = (name: string) => name.split('.').pop() as string
const inKit = (e: string) => e === KIT || e.startsWith(`${KIT}/`)

/**
 * The names missing from the rows, as `entry name`, and the rows' names no entry of theirs exports.
 * `same(entry, name)` gives every name of the entry that is the same thing (`Content`, `DialogContent`).
 */
function gaps(rows: Row[], entries: Entries, same: (entry: string, name: string) => string[] = (_, n) => [n]) {
	const listed = new Set<string>()
	const unknown: string[] = []
	for (const row of rows) {
		const kit = row.entries.filter(inKit)
		if (!kit.length) continue
		for (const e of kit) if (!entries.has(e)) unknown.push(`line ${row.line}: no entry ${e}`)
		for (const { name, from: given } of row.names) {
			const where = given.filter(inKit)
			if (!where.length) continue
			const from = where.filter((e) => {
				const entry = entries.get(e)
				if (!entry) return false
				return entry.file ? e.endsWith(`/${name}`) : entry.names.has(member(name))
			})
			if (!from.length) unknown.push(`line ${row.line}: ${name} (not exported by ${where.join(' or ')})`)
			for (const e of from) for (const n of same(e, member(name))) listed.add(`${e} ${n}`)
		}
		// A file entry's row needs no name: the row is the file's.
		for (const e of kit) if (entries.get(e)?.file) listed.add(`${e} (file)`)
	}
	const missing: string[] = []
	for (const [e, entry] of entries) {
		if (e !== KIT && !e.startsWith(`${KIT}/`)) continue
		if (entry.file) {
			if (!listed.has(`${e} (file)`)) missing.push(`${e} (file)`)
			continue
		}
		for (const n of entry.names) if (!listed.has(`${e} ${n}`)) missing.push(`${e} ${n}`)
	}
	return { missing, unknown }
}

/**
 * The names an entry file gives one thing twice, from its `export { X as Y }` lists: `Root` and
 * `Dialog`, `Content` and `DialogContent`, `type ButtonProps` and `Props`.
 */
function aliasesOf(code: string): Map<string, string[]> {
	const text = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
	const groups = new Map<string, Set<string>>()
	for (const list of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g))
		for (const m of list[1].matchAll(/(?:type\s+)?([\w$]+)\s+as\s+([\w$]+)/g)) {
			const group = new Set([...(groups.get(m[1]) ?? [m[1]]), ...(groups.get(m[2]) ?? [m[2]])])
			for (const n of group) groups.set(n, group)
		}
	return new Map([...groups].map(([n, g]) => [n, [...g]]))
}

function aliases(): (entry: string, name: string) => string[] {
	const pkg = JSON.parse(read('package.json'))
	const byEntry = new Map<string, Map<string, string[]>>()
	for (const [key, target] of Object.entries(pkg.exports as Record<string, string>))
		if (/\.[cm]?[jt]s$/.test(target) && existsSync(join(PKG, target))) byEntry.set(key === '.' ? KIT : `${KIT}/${key.slice(2)}`, aliasesOf(read(target)))
	return (entry, name) => byEntry.get(entry)?.get(name) ?? [name]
}

describe('COMPONENTS.md, the kit index', () => {
	const doc = read('COMPONENTS.md')
	const found = gaps(rowsOf(doc), entriesOf(read('ENTRIES.md')), aliases())

	it('names every entry point in package.json', () => {
		const pkg = JSON.parse(read('package.json'))
		const missing = Object.keys(pkg.exports).filter((k) => !doc.includes(`${KIT}/${k.slice(2)}`))
		expect(missing, 'add a line for each to packages/ui/COMPONENTS.md').toEqual([])
	})

	it('lists every name each entry exports', () => {
		expect(found.missing, 'add each to a row of packages/ui/COMPONENTS.md whose Import cell names its entry').toEqual([])
	})

	it('lists nothing an entry does not export', () => {
		expect(found.unknown, 'remove the name from its row, or fix the row\'s Import cell').toEqual([])
	})
})

describe('the check itself', () => {
	const entries = entriesOf(['## `@parasolui/ui/tag`', '', '- `Tag`', '- `type Hue`', '', '## `@parasolui/ui/styles/kit.css` (file)', ''].join('\n'))
	const table = (...rows: string[]) => ['## Parts', '', '| Part | Import | Use it for |', '|---|---|---|', ...rows].join('\n')

	it('passes when every name has a row', () => {
		const rows = rowsOf(table('| `Tag`, `type Hue` | `@parasolui/ui/tag` | A tag. |', '| `kit.css` | `@parasolui/ui/styles/kit.css` | The rules. |'))
		expect(gaps(rows, entries)).toEqual({ missing: [], unknown: [] })
	})

	it('fails on a missing row', () => {
		const rows = rowsOf(table('| `Tag` | `@parasolui/ui/tag` | A tag. |'))
		expect(gaps(rows, entries).missing).toEqual(['@parasolui/ui/tag Hue', '@parasolui/ui/styles/kit.css (file)'])
	})

	it('fails on a name listed under the wrong entry', () => {
		const rows = rowsOf(table('| `Tag`, `type Hue` | `@parasolui/ui/desktop` | A tag. |', '| `kit.css` | `@parasolui/ui/styles/kit.css` | The rules. |'))
		expect(gaps(rows, entries).unknown).toEqual(['line 5: no entry @parasolui/ui/desktop', 'line 5: Tag (not exported by @parasolui/ui/desktop)', 'line 5: Hue (not exported by @parasolui/ui/desktop)'])
	})

	it('fails on a row for a name that is not exported', () => {
		const rows = rowsOf(table('| `Tag`, `type Hue`, `tagColor()` | `@parasolui/ui/tag` | A tag. |', '| `kit.css` | `@parasolui/ui/styles/kit.css` | The rules. |'))
		expect(gaps(rows, entries).unknown).toEqual(['line 5: tagColor (not exported by @parasolui/ui/tag)'])
	})

	it('counts one mention for two names of one thing, and a namespace member', () => {
		const two = entriesOf(['## `@parasolui/ui/dialog`', '', '- `Content`', '- `DialogContent`', '- `Root`', '- `Dialog`'].join('\n'))
		const same = (_: string, n: string) => (/Content$/.test(n) ? ['Content', 'DialogContent'] : /^(Root|Dialog)$/.test(n) ? ['Root', 'Dialog'] : [n])
		const rows = rowsOf(table('| `Dialog`, `Dialog.Content` | `@parasolui/ui/dialog` | A modal. |'))
		expect(gaps(rows, two, same)).toEqual({ missing: [], unknown: [] })
	})

	it('takes an entry in the first cell as where the names before it come from', () => {
		const rows = rowsOf(table('| `Tag` (`@parasolui/ui/tag`); `type Hue` (`@parasolui/ui/styles/kit.css`) | `@parasolui/ui/tag`, `@parasolui/ui/styles/kit.css` | A tag. |'))
		expect(gaps(rows, entries)).toEqual({ missing: ['@parasolui/ui/tag Hue'], unknown: ['line 5: Hue (not exported by @parasolui/ui/styles/kit.css)'] })
	})

	it('leaves rows of other packages alone', () => {
		const rows = rowsOf(table('| `Tag`, `type Hue` | `@parasolui/ui/tag` | A tag. |', '| `kit.css` | `@parasolui/ui/styles/kit.css` | The rules. |', '| `PageEditor` | `@parasolui/editor` | A page. |'))
		expect(gaps(rows, entries)).toEqual({ missing: [], unknown: [] })
	})
})
