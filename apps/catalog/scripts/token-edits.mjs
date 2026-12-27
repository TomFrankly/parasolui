/**
 * Saving the catalog's draft: turns "this token, in this file, gets this CSS value" into the token
 * JSON. Used by the dev server (vite.config.ts → saveTokensPlugin); nothing here runs in the app.
 *
 * - `toDtcg` turns the CSS text typed in the catalog into the DTCG value the token files hold.
 * - `locate` / `setValue` change one value where it stands, so a file keeps its own formatting.
 * - `applyEdits` writes the edits, runs the token build and the catalog's data build, and puts
 *   every file back if the build refuses the result (a bad reference) or a token check that
 *   passed before now fails (a contrast floor: scripts/checks.mjs).
 *
 * A theme made from a seed (tokens/themes/<id>.json) has generated colour files, so an edit to
 * one goes into the seed's `overrides` instead.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { guarded } from '@parasolui/ui/dev-guard'
import { tokenChecks } from './checks.mjs'

const NUM = '-?(?:\\d+\\.?\\d*|\\.\\d+)'

/** CSS text → the DTCG `$value` for a token of this type. Throws with what was wrong. */
export function toDtcg(type, text) {
	const v = String(text).trim()
	if (!v) throw new Error('the value is empty')
	if (/^\{[\w.-]+\}$/.test(v)) return v
	let m
	switch (type) {
		case 'dimension':
			if (!(m = new RegExp(`^(${NUM})(px|rem)$`).exec(v))) throw new Error(`"${v}" isn't a length in px or rem`)
			return { value: Number(m[1]), unit: m[2] }
		case 'duration':
			if (!(m = new RegExp(`^(${NUM})(ms|s)$`).exec(v))) throw new Error(`"${v}" isn't a time in ms or s`)
			return { value: Number(m[1]), unit: m[2] }
		case 'number':
			if (!new RegExp(`^${NUM}$`).test(v)) throw new Error(`"${v}" isn't a number`)
			return Number(v)
		case 'cubicBezier': {
			if (v === 'linear') return [0, 0, 1, 1]
			m = /^cubic-bezier\(([^)]+)\)$/.exec(v)
			const n = m?.[1].split(',').map((s) => Number(s.trim()))
			if (!n || n.length !== 4 || n.some(Number.isNaN)) throw new Error(`"${v}" isn't a cubic-bezier(x1, y1, x2, y2)`)
			return n
		}
		case 'fontFamily':
			return v.split(',').map((s) => s.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean)
		default:
			// color, shadow, gradient, filter: the token files take CSS text as written.
			if (/[{}]/.test(v)) throw new Error(`"${v}" mixes a {reference} into CSS text`)
			return v
	}
}

/** A value on one line, spaced the way the token files are. */
export function inline(value) {
	if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`
	if (value && typeof value === 'object') return `{ ${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${inline(v)}`).join(', ')} }`
	return JSON.stringify(value)
}

/** Where the value at `keys` sits in JSON `text`: [start, end), or null when a key is missing. */
export function locate(text, keys) {
	let i = 0
	const ws = () => {
		while (/\s/.test(text[i])) i++
	}
	const string = () => {
		const from = i++
		while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1
		i++
		return JSON.parse(text.slice(from, i))
	}
	/** Skips the value at `i`; returns the range of the value at `rest` inside it, if it's there. */
	const value = (rest) => {
		ws()
		const from = i
		let found = null
		if (text[i] === '{') {
			i++
			for (ws(); text[i] !== '}'; ws()) {
				const key = string()
				ws()
				i++ // :
				const inner = value(rest && key === rest[0] ? rest.slice(1) : null)
				if (inner) found = inner
				ws()
				if (text[i] === ',') i++
			}
			i++
		} else if (text[i] === '[') {
			i++
			for (ws(); text[i] !== ']'; ws()) {
				value(null)
				ws()
				if (text[i] === ',') i++
			}
			i++
		} else if (text[i] === '"') string()
		else while (i < text.length && !/[\s,}\]]/.test(text[i])) i++
		return rest && !rest.length ? [from, i] : found
	}
	return value(keys)
}

/**
 * `text` with the value at `keys` replaced, written the way the old one was: on one line, or
 * spread over lines at that line's indent. Null when it isn't there.
 */
export function setValue(text, keys, value) {
	const at = locate(text, keys)
	if (!at) return null
	const spread = text.slice(at[0], at[1]).includes('\n') && value && typeof value === 'object'
	const indent = /^[\t ]*/.exec(text.slice(text.lastIndexOf('\n', at[0]) + 1))[0]
	const written = spread ? JSON.stringify(value, null, '\t').replace(/\n/g, `\n${indent}`) : inline(value)
	return text.slice(0, at[0]) + written + text.slice(at[1])
}

/** A seed with `overrides[path]` set, added to the block or to a new one. */
export function setOverride(text, path, value) {
	const entry = { value, why: 'Set in the catalog.' }
	const existing = setValue(text, ['overrides', path], entry)
	if (existing) return existing
	const block = locate(text, ['overrides'])
	if (block) return `${text.slice(0, block[0] + 1)}\n\t\t${JSON.stringify(path)}: ${inline(entry)},${text.slice(block[0] + 1)}`
	const end = text.lastIndexOf('}')
	return `${text.slice(0, end).trimEnd()},\n\t"overrides": {\n\t\t${JSON.stringify(path)}: ${inline(entry)}\n\t}\n}\n`
}

/**
 * Writes the edits and rebuilds. `edits`: [{ path, file, value }], `file` relative to the token
 * folder (`semantic/color.dark.json`). `known`: path → { type, files } from the catalog's data, so
 * only a real token, in a file it really lives in, is written. `checks`: the token checks
 * (scripts/checks.mjs tokenChecks); a save may not break one. Returns what it did, or throws (with
 * every file back as it was) when the build refuses or a check breaks; the error's `broken` lists
 * each pair.
 */
export async function applyEdits(repo, edits, known, { checks } = {}) {
	const was = checks ? await checks() : null
	const dir = resolve(repo, 'packages/tokens/tokens')
	const before = new Map()
	const texts = new Map()
	const load = (rel) => {
		const abs = resolve(dir, rel)
		if (!abs.startsWith(dir) || !existsSync(abs)) throw new Error(`${rel} isn't a token file`)
		if (!texts.has(abs)) {
			before.set(abs, readFileSync(abs, 'utf8'))
			texts.set(abs, before.get(abs))
		}
		return abs
	}
	const wrote = []
	for (const edit of edits) {
		const token = known.get(edit.path)
		if (!token) throw new Error(`${edit.path} isn't a token`)
		if (!token.files.includes(edit.file)) throw new Error(`${edit.path} isn't set in ${edit.file}`)
		const value = toDtcg(token.type, edit.value)
		if (typeof value === 'string' && value.startsWith('{') && !known.has(value.slice(1, -1))) throw new Error(`${edit.path}: ${value} isn't a token`)
		// A seeded theme's colour and elevation files are generated: the edit is a seed override.
		const seeded = /^semantic\/(?:color|elevation)\.(\w+)\.json$/.exec(edit.file)
		const seed = seeded && `themes/${seeded[1]}.json`
		let abs, next
		if (seed && existsSync(resolve(dir, seed))) {
			abs = load(seed)
			next = setOverride(texts.get(abs), edit.path, value)
		} else {
			abs = load(edit.file)
			next = setValue(texts.get(abs), [...edit.path.split('.'), '$value'], value)
			if (!next) throw new Error(`${edit.path} has no $value in ${edit.file}`)
		}
		JSON.parse(next)
		texts.set(abs, next)
		wrote.push(`${edit.path} in ${abs.slice(dir.length + 1)}`)
	}
	const run = (script) => execFileSync(process.execPath, [resolve(repo, script)], { cwd: repo, encoding: 'utf8', stdio: 'pipe' })
	const rebuild = () => {
		run('packages/tokens/build/cli.mjs')
		run('apps/catalog/scripts/build-data.mjs')
	}
	const restore = () => {
		for (const [abs, text] of before) writeFileSync(abs, text)
		try {
			rebuild()
		} catch {
			// The sources are back; the next build regenerates the rest.
		}
	}
	for (const [abs, text] of texts) writeFileSync(abs, text)
	try {
		rebuild()
	} catch (e) {
		restore()
		throw new Error(String(e.stderr || e.message).trim().replace(/^tokens: /, ''))
	}
	if (was) {
		const now = await checks()
		const broke = now.broken(was.findings, now.findings)
		if (broke.length) {
			restore()
			const themes = new Set(broke.map((f) => f.theme)).size
			const lines = broke.map((f) => now.line(f, now.themeInfo))
			throw Object.assign(new Error(`It would break ${broke.length === 1 ? '1 check' : `${broke.length} checks`}${themes > 1 ? ` in ${themes} themes` : ''}. ${lines[0]}${lines.length > 1 ? `, and ${lines.length - 1} more.` : '.'}`), { broken: lines })
		}
	}
	return wrote
}

/**
 * The dev server's side of Save: POST /__catalog/save-tokens { edits }. It answers only a page
 * opened on this computer (localhost), since it writes to the repo.
 */
export function saveTokensPlugin(repo) {
	const local = (host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '')
	return {
		name: 'catalog-save-tokens',
		apply: 'serve',
		configureServer(server) {
			const save = (req, res) => {
				const send = (status, body) => {
					res.statusCode = status
					res.setHeader('content-type', 'application/json')
					res.end(JSON.stringify(body))
				}
				let origin = ''
				try {
					origin = req.headers.origin ? new URL(req.headers.origin).host : ''
				} catch {
					origin = 'invalid'
				}
				if (req.method !== 'POST' || !local(req.headers.host) || origin !== req.headers.host) return send(403, { error: 'Saving works only from the catalog opened on this computer (localhost).' })
				let body = ''
				req.on('data', (chunk) => (body += chunk))
				req.on('end', async () => {
					try {
						const { edits } = JSON.parse(body)
						if (!Array.isArray(edits) || !edits.length) throw new Error('no edits')
						const data = JSON.parse(readFileSync(resolve(repo, 'apps/catalog/src/data/tokens.json'), 'utf8')).entries
						const known = new Map(data.map((t) => [t.path, { type: t.type, files: [...new Set([t.src, t.desktopFile, ...(typeof t.files === 'object' ? Object.values(t.files) : [])].filter(Boolean))] }]))
						send(200, { wrote: await applyEdits(repo, edits, known, { checks: tokenChecks }) })
					} catch (e) {
						send(400, { error: e.message, broken: e.broken })
					}
				})
			}
			server.middlewares.use('/__catalog/save-tokens', guarded(server, save))
		},
	}
}
