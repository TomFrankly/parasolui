/**
 * The token rules that check themselves: given one theme's colours, every pair a rule asks about
 * and whether it holds. The same function runs in `npm run check:rules`, behind the catalog's Save
 * and live in the catalog (against a draft), so a rule reads the same everywhere.
 *
 * It takes colours, not files: the caller says how a token path becomes a colour (theme files, the
 * generated token list, a draft laid over either).
 *
 *   - `floors` (rules 2 and 60): a token that declares a contrast floor keeps it on every
 *     background the floor names, at the theme's contrast level.
 *   - `on-fill` (rule 72): every text-on-fill pair (textOnFill.ts) keeps its floor.
 *   - `code` (rule 71): in a dark theme code never sits darker than the page, and its edge shows.
 */
import list from './checks.json'
import { contrast, fromOklch, over, parseColor, toOklch, type Color } from './color'
import { LEVEL_EXTRA_FLOORS, LEVEL_FLOORS, LEVEL_PATH_FLOORS } from './derive'
import type { ContrastLevel } from './seed'
import { TEXT_ON_FILL, expandSpec, layerColor, usesSelf } from './textOnFill'

export { specPaths } from './textOnFill'

export type CheckId = 'floors' | 'on-fill' | 'code'

/** What each check is (checks.json, which the catalog's data build also reads). */
export const CHECKS = list as { id: CheckId; name: string; rules: number[]; about: string }[]

export type Finding = {
	check: CheckId
	/** The token to change when it fails. */
	token: string
	/** What it is measured against: a layer spec (textOnFill.ts) or a token path. */
	on: string
	pass: boolean
	/** A contrast ratio and the least it may be; absent when the check isn't a ratio. */
	got?: number
	min?: number
	/** In words: `3.21 to 1, needs 4.5`. */
	detail: string
	/** Where a component paints the pair. */
	where?: string
}

export type Floor = { min: number; on: string | string[] }

export type ThemeInput = {
	scheme: 'light' | 'dark'
	level: ContrastLevel
	/** A token's colour (translucent allowed); undefined when it has none that can be read. */
	get: (path: string) => Color | undefined
	/** The floor a token declares at the standard level (its `contrast` extension). */
	floors: Iterable<[string, Floor]>
}

/** A declared floor at a theme's contrast level, as derive.ts solves to it. */
export function floorAt(level: ContrastLevel, path: string, min: number): number {
	if (level === 'standard') return min
	return LEVEL_PATH_FLOORS[level]?.[path] ?? LEVEL_FLOORS[level][String(min)] ?? min
}

const UNREAD = 'its colour can’t be read'
const ratio = (n: number) => (Math.floor(n * 100) / 100).toFixed(2)

export function checkTheme(t: ThemeInput): Finding[] {
	const out: Finding[] = []
	const page = t.get('surface.bg-0')
	if (!page) return [{ check: 'floors', token: 'surface.bg-0', on: 'surface.bg-0', pass: false, detail: UNREAD }]
	const need = (path: string): Color => {
		const c = t.get(path)
		if (!c) throw new Unread(path)
		return c
	}
	const pair = (check: CheckId, token: string, spec: string, min: number, where?: string) => {
		try {
			const text = need(token)
			const fg = text.a < 1 ? over(text, page) : text
			const bg = layerColor(spec, need, page, usesSelf(spec) ? fg : undefined)
			const got = contrast(fg, bg)
			out.push({ check, token, on: spec, pass: got >= min, got, min, detail: `${ratio(got)} to 1, needs ${min}`, where })
		} catch (e) {
			if (!(e instanceof Unread)) throw e
			out.push({ check, token, on: spec, pass: false, min, detail: e.path === token ? UNREAD : `${e.path}: ${UNREAD}`, where })
		}
	}

	const declared = new Map(t.floors)
	const floors: [string, string | string[], number][] = [...declared].map(([path, f]) => [path, f.on, floorAt(t.level, path, f.min)])
	// What the level adds where nothing is declared (high contrast's borders).
	for (const [path, min] of Object.entries(LEVEL_EXTRA_FLOORS[t.level] ?? {})) if (!declared.has(path)) floors.push([path, 'surfaces', min])
	for (const [path, on, min] of floors) for (const spec of new Set((Array.isArray(on) ? on : [on]).flatMap(expandSpec))) pair('floors', path, spec, min)

	for (const p of TEXT_ON_FILL) for (const spec of new Set(p.on.flatMap(expandSpec))) pair('on-fill', p.text, spec, floorAt(t.level, p.text, p.min), p.where)

	if (t.scheme === 'dark') {
		for (const path of ['code.bg', 'code.well']) {
			const c = t.get(path)
			if (!c) {
				out.push({ check: 'code', token: path, on: 'surface.bg-0', pass: false, detail: UNREAD })
				continue
			}
			const d = toOklch(c.a < 1 ? over(c, page) : c).l - toOklch(page).l
			out.push({ check: 'code', token: path, on: 'surface.bg-0', pass: d >= -0.002, detail: d >= -0.002 ? 'not darker than the page' : `${(-d).toFixed(3)} darker than the page (OKLCH lightness)` })
		}
		const fill = t.get('code.well')
		const edge = t.get('code.well-edge')
		if (fill && edge) {
			const base = fill.a < 1 ? over(fill, page) : fill
			const got = contrast(edge.a < 1 ? over(edge, base) : edge, base)
			out.push({ check: 'code', token: 'code.well-edge', on: 'code.well', pass: got > 1.3, got, min: 1.3, detail: `${ratio(got)} to 1, needs more than 1.3` })
		} else out.push({ check: 'code', token: 'code.well-edge', on: 'code.well', pass: false, detail: UNREAD })
	}
	return out
}

class Unread extends Error {
	constructor(readonly path: string) {
		super(`${path}: no colour`)
	}
}

/**
 * A CSS colour as the token data writes it: hex, rgb(), hsl(), oklch() (commas or spaces, an
 * alpha after `/`) and `transparent`. Null for anything else (a var(), a color-mix()).
 */
export function readColor(value: string): Color | null {
	const v = value.trim().toLowerCase()
	if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
	const m = /^(hsla?|oklch)\(\s*([\d.]+)(deg|%)?[\s,]+([\d.]+)(%)?[\s,]+([\d.]+)(deg|%)?(?:\s*[,/]\s*([\d.]+)(%)?)?\s*\)$/.exec(v)
	if (!m) return parseColor(v)
	const a = m[8] === undefined ? 1 : Number(m[8]) / (m[9] ? 100 : 1)
	if (m[1] === 'oklch') return fromOklch({ l: Number(m[2]) / (m[3] === '%' ? 100 : 1), c: Number(m[4]) * (m[5] ? 0.004 : 1), h: Number(m[6]) }, a)
	const [h, sat, l] = [Number(m[2]) / 360, Number(m[4]) / 100, Number(m[6]) / 100]
	const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat
	const p = 2 * l - q
	const ch = (t: number) => {
		t = (t + 1) % 1
		return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
	}
	return { r: ch(h + 1 / 3), g: ch(h), b: ch(h - 1 / 3), a }
}
