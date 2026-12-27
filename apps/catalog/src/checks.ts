/**
 * The token checks (@parasolui/tokens/checks) run over the catalog's token data, in every theme, with a
 * draft laid over it. Nothing here touches the page, so the same code runs in the app, in
 * `npm run catalog -- check` and behind Save (scripts/checks.mjs).
 *
 * A token's colour in a theme: the draft's value if it has one for the file that sets it, else
 * the token it points at (so a draft on that one carries through), else its own value.
 */
import { CHECKS, checkTheme, readColor, type CheckId, type Finding, type Floor } from '@parasolui/tokens/checks'
import type { Entry, PerTheme } from './catalog'

export { CHECKS, type CheckId }
export type Edit = { path: string; file: string; value: string }
export type Color = { r: number; g: number; b: number; a: number }
export type ThemeFinding = Finding & { theme: string }
export type ThemeInfo = Record<string, { scheme: 'light' | 'dark'; contrast?: 'faithful' | 'high'; label?: string }>

const per = <T>(v: PerTheme<T> | undefined, theme: string): T | undefined => (v === undefined || typeof v !== 'object' || Array.isArray(v) ? (v as T | undefined) : (v as Record<string, T>)[theme])

const WASH = /^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*transparent\)$/
const VAR = /^var\((--[\w-]+)\)$/
const REF = /^\{([\w.-]+)\}$/

export type Source = {
	tokens: Entry[]
	themes: ThemeInfo
	edits?: Edit[]
	/** Reads CSS colours `readColor` can't (a named colour, lab()): the browser, in the app. */
	parse?: (css: string) => Color | null
}

/** How to read a token's colour (translucent allowed) in each theme, the draft included. */
export function colours({ tokens, edits = [], parse }: Omit<Source, 'themes'>): (theme: string) => (path: string) => Color | undefined {
	const byPath = new Map(tokens.map((t) => [t.path!, t]))
	const byName = new Map(tokens.flatMap((t) => [t.name, ...(t.also ?? [])].map((n) => [n, t.path!] as const)))
	const drafted = new Map(edits.map((e) => [`${e.path}|${e.file}`, e.value]))
	return (theme) => {
		const seen = new Map<string, Color | undefined>()
		const css = (text: string, depth: number): Color | undefined => {
			const ref = REF.exec(text)?.[1]
			if (ref) return get(ref, depth + 1)
			const name = VAR.exec(text)?.[1]
			if (name) return byName.has(name) ? get(byName.get(name)!, depth + 1) : undefined
			const wash = WASH.exec(text)
			if (wash) {
				const c = css(wash[1], depth + 1)
				return c && { ...c, a: c.a * (Number(wash[2]) / 100) }
			}
			return readColor(text) ?? parse?.(text) ?? undefined
		}
		const get = (path: string, depth = 0): Color | undefined => {
			if (depth === 0 && seen.has(path)) return seen.get(path)
			const t = byPath.get(path)
			let c: Color | undefined
			if (t && depth < 12) {
				const edit = drafted.size ? drafted.get(`${path}|${t.desktopFile ?? per(t.files, theme) ?? t.src}`) : undefined
				const alias = per(t.aliasOf, theme)
				c = edit !== undefined ? css(edit.trim(), depth) : alias ? get(alias, depth + 1) : css(t.desktop ?? per(t.values, theme) ?? '', depth)
			}
			if (depth === 0) seen.set(path, c)
			return c
		}
		return get
	}
}

/** Every check, in every theme. */
export function runChecks(source: Source): ThemeFinding[] {
	const floors = source.tokens.filter((t) => t.contrast).map((t) => [t.path!, t.contrast as Floor] as [string, Floor])
	const inTheme = colours(source)
	const byPath = new Map(source.tokens.map((t) => [t.path!, t]))
	const drafted = new Map((source.edits ?? []).map((e) => [e.path, e.value]))
	// A token's value as written, for the ones that aren't colours (state.selected-mix: `15%`).
	const valueIn = (theme: string) => (path: string) => {
		const t = byPath.get(path)
		const v = drafted.get(path) ?? (t ? (per(t.values, theme) ?? t.desktop) : undefined)
		return v === undefined || v === null ? undefined : String(v)
	}
	return Object.entries(source.themes).flatMap(([theme, info]) => checkTheme({ scheme: info.scheme, level: info.contrast ?? 'standard', get: inTheme(theme), floors, value: valueIn(theme) }).map((f) => ({ ...f, theme })))
}

/** What names a finding across runs: the same pair in the same theme. */
export const keyOf = (f: ThemeFinding) => `${f.check}|${f.theme}|${f.token}|${f.on}`

/** Failing now and not before: what a draft (or a save) broke. */
export function broken(before: ThemeFinding[], now: ThemeFinding[]): ThemeFinding[] {
	const failed = new Set(before.filter((f) => !f.pass).map(keyOf))
	return now.filter((f) => !f.pass && !failed.has(keyOf(f)))
}

/** One line for a terminal or an error: `Nord Dark: text.primary-text on surface.hover, 3.90 to 1, needs 4.5`. */
export const line = (f: ThemeFinding, themes?: ThemeInfo) => `${themes?.[f.theme]?.label ?? f.theme}: ${f.token} on ${f.on}, ${f.detail}`
