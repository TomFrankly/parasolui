/**
 * The theme generator's rule table: how each token in a theme's colour and elevation files comes
 * from the seed. One rule per token path; `{ light, dark }` when the schemes differ.
 *
 * The numbers were fitted to the hand-made Solarized pair (t116) and checked against Light, Dark,
 * Sepia and Hacker (t121's trial): lightness steps (ΔL, OKLCH) off the background for surfaces,
 * borders and buttons; sRGB tints of a hue over the background for tag, highlight and wash
 * colours; alpha washes of the ink for dark-scheme hovers; and contrast-solved text.
 */
import { contrast, fromOklch, mix, over, parseColor, quantize, toOklch, type Color } from './color'
import type { Bg, Ctx, Value } from './derive'
import type { ContrastLevel, HueName } from './seed'

type Expr = (ctx: Ctx, path: string) => Value
export type Rule = Expr | { light: Expr; dark: Expr }
type N = number | { light: number; dark: number }

import { expandSpec, layerColor, pairsFor, specPaths, STATUS_TONES, SURFACES } from './textOnFill'

export { SURFACES }

/** The grey text ladder, strongest first. */
export const LADDER = ['text.foreground-strong', 'text.foreground', 'text.muted-foreground', 'text.subtle-foreground', 'text.disabled-foreground']

// ── Expressions ────────────────────────────────────────────────────────────────

const color = (c: Color): Value => ({ kind: 'color', color: c })
const colorOf = (ctx: Ctx, e: Expr, path: string): Color => {
	const v = e(ctx, path)
	if (v.kind === 'color') return v.color
	if (v.kind === 'ref') return ctx.color(v.path)
	if (v.kind === 'text') {
		const c = parseColor(v.text)
		if (c) return c
	}
	throw new Error(`${path}: expected a colour, got ${JSON.stringify(v)}`)
}
const n = (ctx: Ctx, v: N) => ctx.pick(v)
const s = <T>(light: T, dark: T) => ({ light, dark })

/** The same value as another token, written as a `{ref}`. */
export const ref =
	(path: string): Expr =>
	() => ({ kind: 'ref', path })
/** A literal CSS value, written as is (color-mix(), var(), transparent). */
const lit =
	(text: string): Expr =>
	() => ({ kind: 'text', text })

const BG0: Expr = (ctx) => color(ctx.seed.colors.background)
const INK: Expr = (ctx) => color(ctx.ink)
const LIGHTEST: Expr = (ctx) => color(ctx.lightest)
const DARKEST: Expr = (ctx) => color(ctx.darkest)
const ACCENT: Expr = (ctx) => color(ctx.seed.colors.accent)
const DANGER: Expr = (ctx) => color(ctx.seed.colors.danger)
const WARNING: Expr = (ctx) => color(ctx.seed.colors.warning)
const SUCCESS: Expr = (ctx) => color(ctx.seed.colors.success)
const INFO: Expr = (ctx) => color(ctx.seed.colors.info)
const BLACK: Expr = () => color({ r: 0, g: 0, b: 0, a: 1 })
const hue =
	(name: HueName): Expr =>
	(ctx) =>
		color(ctx.hue(name))
const syntaxHue =
	(role: 'keyword' | 'string' | 'number' | 'title' | 'attr' | 'comment'): Expr =>
	(ctx) =>
		color(ctx.hue(ctx.seed.syntax[role]))
/** surface.raised-1's step above a dark page (OKLCH L): Dark's code block, #262626 on #1f1f1f. */
export const RAISED_1_DL = 0.029
/**
 * A dark page under this OKLCH lightness is near-black (Dark's #1f1f1f is 0.239; High Contrast
 * Dark, Yin, Hacker and Terminal Amber are 0.145 and under to 0.18): a lighter step barely
 * reads there, so code keeps the page colour and shows by its edge.
 */
export const NEAR_BLACK_L = 0.2
/** annotator.stage's step above a near-black page (OKLCH L), the same as menu.panel-bg's. */
export const ANNOTATOR_STAGE_DL = 0.074
/** `yes` on a near-black page (NEAR_BLACK_L), else `no`. */
const nearBlack =
	(yes: Expr, no: Expr): Expr =>
	(ctx, path) =>
		(toOklch(ctx.bg0).l < NEAR_BLACK_L ? yes : no)(ctx, path)
/** A seed colour if the seed gives it, else `fallback`. */
const seedOr =
	(key: 'surface1' | 'surface2' | 'hover', fallback: Expr): Expr =>
	(ctx, path) => {
		const c = ctx.seed.colors[key]
		return c ? color(c) : fallback(ctx, path)
	}

/** Shift lightness by `dl` (OKLCH L, 0–1), hue and chroma kept. */
const lift =
	(e: Expr, dl: N): Expr =>
	(ctx, path) => {
		const c = colorOf(ctx, e, path)
		const o = toOklch(c)
		return color(fromOklch({ ...o, l: o.l + n(ctx, dl) }, c.a))
	}
/** `top` at `t` over `base` (sRGB), opaque: how the hand-made tints were made. */
const tint =
	(base: Expr, top: Expr, t: N): Expr =>
	(ctx, path) =>
		color(mix(colorOf(ctx, base, path), colorOf(ctx, top, path), n(ctx, t)))
/**
 * Overlays that dim or shade what's under them rather than carry text, so they stay translucent
 * at every contrast level.
 */
const OVERLAYS = new Set(['elevation.edge.shade', 'dialog.scrim', 'legacy.bg-darken', 'tone.text-shadow', 'legacy.color-mode-text-shadow-constant'])
/** A translucent colour. High contrast has no see-through surfaces: it is laid over the page and written solid. */
const alpha =
	(e: Expr, a: N): Expr =>
	(ctx, path) => {
		const c = { ...colorOf(ctx, e, path), a: n(ctx, a) }
		if (ctx.level !== 'high' || c.a <= 0 || OVERLAYS.has(path)) return { kind: 'color', color: c }
		return { kind: 'color', color: over(c, ctx.seed.colors.background) }
	}

/** Solve `e` to the token's own floor (its `contrast` extension), or to `min` on the surfaces. */
const solve =
	(e: Expr, min?: number, on: string | string[] = 'surfaces'): Expr =>
	(ctx, path) => {
		const floor = ctx.contrastOf(path)
		const target = floor?.min ?? (min === undefined ? undefined : ctx.levelFloor(min))
		if (target === undefined) throw new Error(`${path}: solve() needs a floor (none in the reference file)`)
		const c = colorOf(ctx, e, path)
		// The reference file's backgrounds and the rule's own, together, and the fills the
		// text-on-fill map puts it on (textOnFill.ts) at their own floor.
		const list = (v: string | string[]) => (Array.isArray(v) ? v : [v])
		const out = solvePairs(ctx, c, target, ctx.backgrounds([...new Set([...list(floor?.on ?? 'surfaces'), ...list(on)])]), path)
		if (out !== c) ctx.notes.push({ path, note: `solved to ${target}:1: ${hex(c)} → ${hex(out)}` })
		return color(out)
	}
/** `c` solved to `min` on `bgs` and to each of the token's text-on-fill pairs (one solve where the floors agree). */
const solvePairs = (ctx: Ctx, c: Color, min: number, bgs: Bg[], path: string): Color => {
	const pairs = ctx.pairFloors(path)
	if (pairs.every((p) => p.min === min)) return ctx.solve(c, min, [...bgs, ...pairs.flatMap((p) => p.bgs)], path)
	return pairs.reduce((out, p) => ctx.solve(out, p.min, p.bgs, path), ctx.solve(c, min, bgs, path))
}
/** A ref to `path` while it keeps `min` on `on`; else that colour solved to pass (legacy grey text sits on its own grey tint, which no ladder rung is solved on). */
const refOrSolved =
	(path: string, min: number, on: string[]): Expr =>
	(ctx, at) => {
		const floor = ctx.levelFloor(min)
		const c = ctx.color(path)
		const out = solvePairs(ctx, c, floor, ctx.backgrounds(on), at)
		if (out === c) return ref(path)(ctx, at)
		ctx.notes.push({ path: at, note: `solved to ${floor}:1: ${hex(c)} → ${hex(out)}` })
		return color(out)
	}
/**
 * Coloured text at the scheme's role lightness and a share of the swatch's chroma (hue kept),
 * then solved to its floor. Hand-made Solarized put status, tag and syntax text at one lightness
 * per scheme rather than just over the floor; this keeps them an even, readable set.
 */
type Role = { l: N; c: N }
const TEXT_ROLE: Role = { l: s(0.51, 0.735), c: s(0.8, 0.62) }
const NOTION_TEXT: Role = { l: s(0.46, 0.72), c: s(0.68, 0.66) }
const TAG_TEXT: Role = { l: s(0.5, 0.745), c: s(0.78, 0.65) }
const role =
	(e: Expr, r: Role): Expr =>
	(ctx, path) => {
		const c = colorOf(ctx, e, path)
		const o = toOklch(c)
		return color(fromOklch({ l: n(ctx, r.l), c: o.c * n(ctx, r.c), h: o.h }))
	}
const hex = (c: Color) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

/** A rung of the grey text ladder. */
const ladder: Expr = (ctx, path) => color(ctx.ladderColor(path))

/**
 * Text on a solid fill: whichever of the theme's lightest and darkest colours the fill has to move
 * less for, light text winning unless dark needs FILL_BIAS less (hand-made Solarized keeps light
 * labels on its blue and red). A bright fill (Synthwave's neon red and pink) gets dark text, which
 * also keeps the glow effect off its label. Past FILL_MOVE, light text is never picked.
 */
const FILL_MOVE = 0.12
const FILL_BIAS = 0.06
const fillForeground =
	(fill: Expr): Expr =>
	(ctx, path) => {
		const f = colorOf(ctx, fill, path)
		const min = (ctx.contrastOf(path)?.min ?? 4.5) + 0.05
		const o = toOklch(f)
		const moveFor = (text: Color) => {
			const dir = toOklch(text).l > o.l ? -1 : 1
			let move = 0
			while (move <= 1 && contrast(text, fromOklch({ ...o, l: o.l + dir * move })) < min) move += 0.005
			return move
		}
		// A light theme's dark label is its strongest text, not the seed ink: a soft ink (Everforest
		// Light's #5c6a72) is too light to carry a label, and would drag the fill pale. Faithful's
		// strongest text is only a step over that ink, so its label goes halfway on to black.
		const darkest = ctx.scheme === 'light' ? (ctx.level === 'faithful' ? ctx.ladderPoint(1.5) : ctx.ladderColor('text.foreground-strong')) : ctx.darkest
		const light = moveFor(ctx.lightest)
		const dark = moveFor(darkest)
		return color(light <= FILL_MOVE && light <= dark + FILL_BIAS ? ctx.lightest : darkest)
	}
/** A solid fill: the seed colour, moved away from its foreground until the text on it keeps its floor. */
const solidFill =
	(e: Expr, foreground: string): Expr =>
	(ctx, path) => {
		const fg = ctx.color(foreground)
		const min = ctx.contrastOf(foreground)?.min ?? 4.5
		const c = colorOf(ctx, e, path)
		const out = ctx.solve(c, min, [{ path: foreground, color: fg }], path)
		if (out !== c) ctx.notes.push({ path, note: `moved for ${foreground} (${min}:1): ${hex(c)} → ${hex(out)}` })
		return color(out)
	}
/** A state of a fill: `d` lightness further from `from` (hover and pressed add contrast). */
const away =
	(e: Expr, from: string, d: number): Expr =>
	(ctx, path) => {
		const c = colorOf(ctx, e, path)
		const dir = toOklch(ctx.color(from)).l > toOklch(c).l ? -1 : 1
		const o = toOklch(c)
		return color(fromOklch({ ...o, l: o.l + dir * d }, c.a))
	}
/**
 * Text on a control fill (a secondary select's `tone.button`, the switcher's `control.track`): the
 * ladder rung `rung` while it keeps the token's floor on the backgrounds its reference entry names,
 * else moved (hue and chroma kept) toward black or white until it does. The ladder is solved on the
 * page surfaces only, and a dark theme's control fill is lighter than all of them (Nord Dark's
 * subtle text: 5.45:1 on the page, 2.97:1 on its select).
 *
 * `over`: a quieter token on the same fill that this one must stay CONTROL_STEP above on each fill
 * (not on the surfaces), so a select's value never reads as its placeholder. Where the fill leaves
 * no room for that step, the text goes as far as the line reaches (its floor still holds).
 */
export const CONTROL_STEP = 1.25 // LADDER_STEP: the gap between neighbouring rungs of the text ladder
const onFill =
	(rung: string, over?: string): Expr =>
	(ctx, path) => {
		const floor = ctx.contrastOf(path)
		if (!floor) throw new Error(`${path}: onFill() needs a contrast floor in the reference file`)
		// The reference entry's fills and the text-on-fill map's (textOnFill.ts), at the entry's floor.
		const bgs = [...ctx.backgrounds(floor.on), ...ctx.pairFloors(path).flatMap((p) => p.bgs)]
		const quiet = over ? ctx.color(over) : undefined
		const margin = 0.05 // derive.ts MARGIN
		const need = (b: { path: string; color: Color }, step: boolean) =>
			Math.max(floor.min, step && quiet && !SURFACES.includes(b.path) ? ctx.minContrast(quiet, [b]) * CONTROL_STEP : 0) + margin
		const ok = (c: Color, step = true) => bgs.every((b) => ctx.minContrast(c, [b]) >= need(b, step))
		const start = ctx.color(rung)
		if (ok(start)) return ref(rung)(ctx, path)
		const o = toOklch(start)
		const at = (l: number) => quantize(fromOklch({ ...o, l }))
		const end = ctx.minContrast(at(0), bgs) >= ctx.minContrast(at(1), bgs) ? 0 : 1
		if (!ok(at(end), false)) throw new Error(`${ctx.who} ${path}: no lightness of ${rung} reaches ${floor.min}:1 on ${bgs.map((b) => b.path).join(', ')}`)
		// No room for the full step: as far from the quieter text as the line goes.
		const step = ok(at(end))
		let out = at(end)
		if (step) {
			let lo = o.l
			let hi = end
			for (let i = 0; i < 40; i++) {
				const mid = (lo + hi) / 2
				if (ok(at(mid))) hi = mid
				else lo = mid
			}
			out = at(hi)
			for (let l = hi; !ok(out) && l >= 0 && l <= 1; l += end ? 0.002 : -0.002) out = at(l)
		}
		const got = Math.min(...bgs.map((b) => ctx.minContrast(out, [b])))
		ctx.notes.push({
			path,
			note: `solved on ${bgs.filter((b) => !SURFACES.includes(b.path)).map((b) => b.path).join(', ')} (${floor.min}:1${over ? `, ${CONTROL_STEP}× ${over}` : ''}): ${hex(start)} → ${hex(out)}, ${got.toFixed(2)}:1${step ? '' : `; the fill leaves no room for the full step over ${over}`}`,
		})
		return color(out)
	}
/**
 * A control fill that carries a placeholder and a value (tone.button, the secondary select): `e`,
 * unless it is so close to the ink that body text can't sit CONTROL_STEP over the placeholder's
 * floor on it. Then the fill moves toward the page (hue and chroma kept) until body text can, so
 * the placeholder and the value stay a visible step apart. Nord Dark's #62697b, where even the ink
 * only reaches 4.51:1, is the case. A fill that can't get there within half the way to the page
 * keeps its colour: past that the select stops reading as a fill (Everforest Light's would have
 * gone to #f9f3df on its #fdf6e3 page once its body text was solved on rows, J11).
 */
const roomForText =
	(e: Expr): Expr =>
	(ctx, path) => {
		const v = e(ctx, path)
		const c = colorOf(ctx, e, path)
		const need = ((ctx.contrastOf('control.placeholder')?.min ?? ctx.levelFloor(4.5)) + 0.05) * CONTROL_STEP
		const body = ctx.color('text.foreground')
		const fits = (fill: Color) => ctx.minContrast(body, [{ color: fill }]) >= need + 0.02
		if (fits(c)) return v
		const o = toOklch(c)
		const page = o.l + (toOklch(ctx.bg0).l - o.l) / 2
		const dir = page < o.l ? -1 : 1
		for (let l = o.l; dir < 0 ? l >= page : l <= page; l += dir * 0.002) {
			const out = quantize(fromOklch({ ...o, l }, c.a))
			if (fits(out)) {
				ctx.notes.push({ path, note: `moved toward the page so body text reaches ${need.toFixed(2)}:1 on it: ${hex(c)} → ${hex(out)}` })
				return color(out)
			}
		}
		return v
	}
/**
 * A switcher fill whose label is solved on it (onFill): `e`, unless no lightness of that label's
 * rung reaches its floor there (Nord Dark's chosen pill, #727a8c, where even white is 4.31:1). Then
 * the fill moves toward the page (hue and chroma kept) just until the rung's far end does, so the
 * label moves as little as it can and the fill only where the label can't. `text` is the label's
 * token, `rung` the ladder rung it starts from. `layer`, when given, is what the label actually
 * sits on, a textOnFill.ts spec with this fill in it: a key chip's wash on the secondary button
 * (`surface.tint-active@button.secondary`, Nord Dark's, where even white was 4.4:1).
 */
const roomForLabel =
	(text: string, rung: string, e: Expr, layer?: string): Expr =>
	(ctx, path) => {
		const v = e(ctx, path)
		const c = colorOf(ctx, e, path)
		const floor = ctx.contrastOf(text)
		if (!floor) throw new Error(`${path}: roomForLabel() needs ${text}'s contrast floor in the reference file`)
		const need = floor.min + 0.05 + 0.02 // derive.ts MARGIN, and a little for 8-bit rounding
		const surfaces = ctx.backgrounds('surfaces')
		const o = toOklch(ctx.color(rung))
		const ends = [0, 1].map((l) => quantize(fromOklch({ ...o, l })))
		const under = (fill: Color) => (layer ? layerColor(layer, (q) => (q === path ? fill : ctx.color(q)), ctx.bg0) : fill)
		const fits = (fill: Color) => ends.some((t) => ctx.minContrast(t, [...surfaces, { color: under(fill) }]) >= need)
		if (fits(c)) return v
		const f = toOklch(c)
		const page = toOklch(ctx.bg0).l
		const dir = page < f.l ? -1 : 1
		for (let l = f.l; dir < 0 ? l >= page : l <= page; l += dir * 0.002) {
			const out = quantize(fromOklch({ ...f, l }, c.a))
			if (fits(out)) {
				ctx.notes.push({ path, note: `moved toward the page so ${text} can reach ${floor.min}:1 on it: ${hex(c)} → ${hex(out)}` })
				return color(out)
			}
		}
		return v
	}
/**
 * A fill whose text isn't a ladder rung (the tooltip, whose text is the page colour): `e` while
 * every text-on-fill pair that names this fill keeps its floor, else moved away from that text
 * (hue and chroma kept) just until they do. Everforest Light's tooltip is its soft ink, #5c6a72:
 * the page colour reaches 5.2:1 on it, but only 2.87:1 on the key chip inside it (30% of that
 * page colour over the fill).
 */
const fillFor =
	(text: string, e: Expr): Expr =>
	(ctx, path) => {
		const v = e(ctx, path)
		const c = colorOf(ctx, e, path)
		const t = ctx.color(text)
		const specs = pairsFor(text).flatMap((p) => p.on.flatMap(expandSpec).filter((s) => specPaths(s).includes(path)).map((s) => ({ s, min: ctx.levelFloor(p.min) })))
		const fits = (fill: Color) => specs.every(({ s, min }) => contrast(t, layerColor(s, (q) => (q === path ? fill : ctx.color(q)), ctx.bg0)) >= min + 0.05 + 0.02)
		if (fits(c)) return v
		const o = toOklch(c)
		const dir = toOklch(t).l > o.l ? -1 : 1
		for (let l = o.l; l >= 0 && l <= 1; l += dir * 0.002) {
			const out = quantize(fromOklch({ ...o, l }, c.a))
			if (fits(out)) {
				ctx.notes.push({ path, note: `moved away from ${text} so it keeps its floor on this fill and what sits on it: ${hex(c)} → ${hex(out)}` })
				return color(out)
			}
		}
		throw new Error(`${ctx.who} ${path}: no lightness lets ${text} keep its floor on ${specs.map((x) => x.s).join(', ')}`)
	}
/** `color-mix(in srgb, <ink> p%, transparent)`, the hand-made form of the input ring. */
const inkMix =
	(p: N): Expr =>
	(ctx) => ({ kind: 'text', text: `color-mix(in srgb, ${hex(ctx.ink)} ${n(ctx, p)}%, transparent)` })


// ── Building blocks shared by several tokens ───────────────────────────────────

const HUE_TINT = s(0.12, 0.09) // tag.*.2, the light chip behind tag text
const HIGHLIGHT = s(0.22, 0.28) // tag.highlight.*
const HIGHLIGHT_BORDER = s(0.55, 0.6)
const NOTION_BG = s(0.16, 0.22) // tag.notion.*.bg, translucent

/** Tag text: the hue solved to 4.5:1 on the surfaces and on its own chip. */
const tagText = (h: HueName, chip: string): Expr => solve(role(hue(h), TAG_TEXT), 4.5, ['surfaces', chip])

function notion(h: HueName, sw: Expr = hue(h)): Record<string, Rule> {
	return {
		[`tag.notion.${h}.bg`]: alpha(sw, NOTION_BG),
		[`tag.notion.${h}.text`]: solve(role(sw, NOTION_TEXT), 4.5, ['surfaces', `tag.notion.${h}.bg`]),
		[`tag.notion.${h}.circle`]: sw,
	}
}
function highlight(h: HueName): Record<string, Rule> {
	return {
		[`tag.highlight.${h}`]: tint(BG0, hue(h), HIGHLIGHT),
		[`tag.highlight.${h}-border`]: tint(BG0, hue(h), HIGHLIGHT_BORDER),
	}
}

// ── The table ──────────────────────────────────────────────────────────────────

export const COLOR_RULES: Record<string, Rule> = {
	// Text. The ladder is solved together (LADDER); the coloured roles from their seed colour.
	'text.foreground-strong': ladder,
	'text.foreground': ladder,
	'text.muted-foreground': ladder,
	'text.subtle-foreground': ladder,
	'text.disabled-foreground': ladder,
	'text.primary-text': solve(role(ACCENT, TEXT_ROLE)),
	// Status text is also the legacy red/orange/green tag text (aliases.json), so it holds on their washes too.
	'text.destructive-text': solve(role(DANGER, TEXT_ROLE), undefined, ['surfaces', 'tone.danger-wash']),
	'text.warning-text': solve(role(WARNING, TEXT_ROLE), undefined, ['surfaces', 'tone.warning-wash']),
	'text.success-text': solve(role(SUCCESS, TEXT_ROLE), undefined, ['surfaces', 'legacy.color-mode-green-2']),
	'text.light-fixed': lift(LIGHTEST, s(-0.03, -0.015)),
	'text.error-bright': DANGER,
	'text.success-bright': SUCCESS,
	'text.status-gray': s(hue('gray'), lift(hue('gray'), 0.04)),
	'text.alert-orange': hue('orange'),

	// Solid fills and the text on them.
	'fill.primary-solid': solidFill(ACCENT, 'fill.primary-solid-foreground'),
	'fill.primary-solid-hover': away(ref('fill.primary-solid'), 'fill.primary-solid-foreground', 0.027),
	'fill.primary-solid-pressed': away(ref('fill.primary-solid'), 'fill.primary-solid-foreground', 0.052),
	'fill.primary-solid-foreground': fillForeground(ACCENT),
	'fill.destructive': solidFill(DANGER, 'fill.destructive-foreground'),
	'fill.destructive-hover': away(ref('fill.destructive'), 'fill.destructive-foreground', 0.038),
	'fill.destructive-pressed': away(ref('fill.destructive'), 'fill.destructive-foreground', 0.075),
	'fill.destructive-foreground': fillForeground(DANGER),
	ring: ref('text.foreground-strong'),

	// shadcn sidebar: refs only.
	// Dark: the sidebar is the page's colour, lighter than the data views beside it (view-bg).
	'sidebar.bg': s(ref('surface.bg-1'), ref('surface.bg-0')),
	'sidebar.foreground': ref('text.foreground'),
	'sidebar.primary': ref('fill.primary-solid'),
	'sidebar.primary-foreground': ref('fill.primary-solid-foreground'),
	'sidebar.accent': ref('surface.hover'),
	'sidebar.accent-foreground': ref('text.foreground-strong'),
	'sidebar.border': ref('border.1'),
	'sidebar.ring': ref('ring'),
	// Focus rings (design rules 8, 24): the brand tone on controls, the ink's soft wash round a field.
	// A monochrome seed (Yin, Yang) overrides both with greys.
	'focus.ring': ref('text.primary-text'),
	'focus.field-ring': ref('border.input-ring'),

	// Charts: five hues, each solved to its 3:1 floor.
	'chart.1': solve(hue('blue')),
	'chart.2': solve(hue('green')),
	'chart.3': solve(hue('orange')),
	'chart.4': solve(hue('purple')),
	'chart.5': solve(hue('pink')),

	// Borders.
	'border.1': lift(BG0, s(-0.11, 0.133)),
	'border.2': lift(BG0, s(-0.07, 0.074)),
	// A data view's inner hairlines (table cells, card edges): border at 60% over the page, a step
	// quieter than border and always off the page (border.2 is the page itself in some dark themes).
	'border.subtle': tint(BG0, ref('border.1'), 0.6),
	// Unchecked checkboxes and the off switch: the disabled text colour, as every hand-made theme has it.
	'border.control': ref('text.disabled-foreground'),
	'border.input-hover': lift(BG0, s(-0.178, 0.2)),
	'border.input-focus': ref('border.control'),
	'border.input-ring': inkMix(s(8, 14)),
	'border.picker-edge': s(ref('border.2'), alpha(INK, 0.14)),
	'border.select-edge': s(ref('border.2'), alpha(INK, 0.2)),

	// Surfaces. bg-1 and bg-2 step darker in both schemes; hover steps toward the ink.
	'surface.bg-0': BG0,
	'surface.bg-1': seedOr('surface1', lift(BG0, s(-0.028, -0.025))),
	'surface.bg-2': seedOr('surface2', lift(BG0, s(-0.052, -0.045))),
	'surface.drawer-well': lift(BG0, s(-0.024, 0.019)),
	'surface.hover': seedOr('hover', lift(BG0, s(-0.045, 0.042))),
	'surface.selection': tint(BG0, ACCENT, s(0.196, 0.25)),
	'surface.tint-hover': lit('color-mix(in srgb, var(--color-parasol-text-1) 7%, transparent)'),
	'surface.tint-active': lit('color-mix(in srgb, var(--color-parasol-text-1) 13%, transparent)'),
	'surface.card-bg': s(ref('surface.bg-0'), ref('surface.bg-2')),
	// One step above the page: Dark's code block (#262626 on #1f1f1f, +0.029 OKLCH L). Light raises
	// with a shadow, not a lighter fill, so its raised-1 is the page.
	'surface.raised-1': s(ref('surface.bg-0'), lift(BG0, RAISED_1_DL)),
	// The data views' own area: dark sinks it a step (bg-1) so the sidebar and an open page read lighter.
	'surface.view-bg': s(ref('surface.bg-0'), ref('surface.bg-1')),
	// Islands' frame (look.css): a step below the darker of the two cards, the sidebar (light) or the
	// data views (dark), so both read as cards sitting on it.
	'surface.island-frame': s(lift(ref('surface.bg-1'), -0.06), lift(ref('surface.bg-1'), -0.045)),

	// Menus and dialogs.
	'menu.bg': ref('surface.bg-0'),
	'menu.border': ref('elevation.edge.hair'),
	'menu.raised-bg': s(ref('menu.bg'), lift(BG0, 0.092)),
	// The pointer / arrow-key row in a menu: the hover tint (7%), never the pressed 13%.
	'menu.highlight': ref('surface.tint-hover'),
	'menu.separator': s(ref('border.2'), alpha(INK, 0.12)),
	'menu.danger': ref('text.destructive-text'),
	'menu.panel-bg': s(ref('menu.bg'), lift(BG0, 0.074)),
	'dialog.bg': s(ref('surface.bg-0'), lift(BG0, -0.023)),
	'dialog.confirm-bg': s(ref('surface.bg-0'), ref('surface.bg-2')),
	'dialog.border': ref('border.1'),
	'dialog.scrim': s(alpha(INK, 0.55), alpha(lift(BG0, -0.07), 0.85)),
	'dialog.modal-bg': s(ref('surface.bg-0'), lift(BG0, -0.046)),

	// Controls and buttons.
	'control.thumb': LIGHTEST,
	// The chosen segment's pill; toward the page only where its label can't reach its floor on it (roomForLabel).
	'control.raised': s(ref('surface.bg-0'), roomForLabel('control.raised-foreground', 'text.foreground-strong', lift(BG0, 0.2))),
	// The segmented switcher's track: a step off the page (hand-made Solarized Light's base2). Its hover is
	// what the hover wash (surface.tint-hover, 7% of the body text) paints over the track, written solid so a
	// theme can restyle the hover by this slot; high contrast takes its solid hover (LEVEL_RULES).
	'control.track': lift(BG0, s(-0.04, 0.1)),
	'control.track-hover': roomForLabel('control.track-hover-foreground', 'text.foreground', tint(ref('control.track'), ref('text.foreground'), 0.07)),
	'control.track-edge': lit('transparent'),
	// Text on those fills, solved on the fill it sits on (the ladder is solved on the page only).
	'control.placeholder': onFill('text.subtle-foreground'),
	'control.value': onFill('text.muted-foreground', 'control.placeholder'),
	'control.track-foreground': onFill('text.muted-foreground'),
	// The chosen segment's label on its pill, and an unpicked one under the pointer on the hover fill.
	'control.raised-foreground': onFill('text.foreground-strong'),
	'control.track-hover-foreground': onFill('text.foreground'),
	// The secondary button and its hover; toward the page only where no lightness of their label's
	// rung keeps its floor on them (roomForLabel). The labels are solved on them (onFill).
	// The label also sits on a key chip on the button (a toast's Undo ⌘Z), which is stricter than the fill.
	'button.secondary': roomForLabel('button.secondary-foreground', 'text.foreground', lift(BG0, s(-0.089, 0.142)), 'surface.tint-active@button.secondary'),
	'button.secondary-hover': roomForLabel('button.secondary-hover-foreground', 'text.foreground-strong', lift(BG0, s(-0.119, 0.2))),
	'button.secondary-foreground': onFill('text.foreground'),
	'button.secondary-hover-foreground': onFill('text.foreground-strong'),
	// A key chip's label (ShortcutKeys), solved on every wash and fill a chip sits on (textOnFill.ts).
	'kbd.foreground': onFill('text.muted-foreground'),
	// StatusBadge: each tone's text from its role, solved on its own pill (12% of itself) on the
	// page and on rows (textOnFill.ts STATUS_TINT).
	...Object.fromEntries(Object.entries(STATUS_TONES).map(([tone, role]) => [`status.${tone}`, onFill(role)])),
	'status.neutral': onFill('text.muted-foreground'),
	// The tooltip: the body text as a fill, the page colour on it.
	'tooltip.bg': fillFor('surface.bg-0', ref('text.foreground')),
	'button.secondary-pressed': lift(BG0, s(-0.153, 0.09)),
	'button.minimal-hover': s(ref('button.secondary'), alpha(INK, 0.1)),
	'button.ghost-hover': alpha(INK, s(0.08, 0.1)),
	'button.outline-hover': alpha(DARKEST, 0.1),

	// The accent.
	'accent.primary': ACCENT,
	'accent.hover': lift(ACCENT, s(-0.047, 0.047)),
	'accent.pressed': lift(ACCENT, -0.064),
	'accent.light': tint(BG0, ACCENT, s(0.15, 0.13)),

	// Tags: Notion's palette (translucent chip, solved text, swatch dot) and the app's hue pairs.
	'tag.notion.default.bg': alpha(INK, 0.1),
	'tag.notion.default.text': INK,
	'tag.notion.default.circle': INK,
	...notion('gray'),
	...notion('brown'),
	...notion('orange'),
	...notion('yellow'),
	...notion('green'),
	...notion('blue'),
	...notion('purple'),
	...notion('pink'),
	...notion('red'),
	'tag.red.2': tint(BG0, hue('red'), HUE_TINT),
	'tag.brown.1': tagText('brown', 'tag.brown.2'),
	'tag.brown.2': tint(BG0, hue('brown'), HUE_TINT),
	'tag.yellow.1': tagText('yellow', 'tag.yellow.2'),
	'tag.yellow.2': tint(BG0, hue('yellow'), HUE_TINT),
	'tag.blue.1': tagText('blue', 'tag.blue.2'),
	'tag.blue.2': tint(BG0, hue('blue'), HUE_TINT),
	'tag.purple.1': tagText('purple', 'tag.purple.2'),
	'tag.purple.2': tint(BG0, hue('purple'), HUE_TINT),
	'tag.pink.1': tagText('pink', 'tag.pink.2'),
	'tag.pink.2': tint(BG0, hue('pink'), HUE_TINT),
	'tag.orange.2': tint(BG0, hue('orange'), HUE_TINT),
	'tag.green.2': tint(BG0, hue('green'), HUE_TINT),
	...highlight('gray'),
	...highlight('brown'),
	...highlight('orange'),
	...highlight('yellow'),
	...highlight('green'),
	...highlight('blue'),
	...highlight('purple'),
	...highlight('pink'),
	...highlight('red'),

	// Code: syntax colours from the seed's syntax hues at the text role's lightness, kept to 4.5:1 on code.bg.
	// Dark themes: a step above the page (raised-1), never below it; near-black pages keep the page
	// and show the block by its edge (design-tokens.md, Code blocks in dark themes).
	'code.bg': s(ref('surface.bg-1'), nearBlack(ref('surface.bg-0'), ref('surface.raised-1'))),
	// Code text keeps 4.5:1 (its level's floor) on the code fill, which isn't one of the text surfaces.
	'code.fg': refOrSolved('text.foreground', 4.5, ['code.bg']),
	'code.edge': s(ref('tone.edge'), ref('border.1')),
	'code.inline-bg': alpha(hue('gray'), s(0.15, 0.35)),
	'code.inline-fg': ref('text.destructive-text'),
	// Code in running text (Reader, chat answers): light keeps its bg-1 well; dark follows code.bg,
	// and a near-black page draws the code edge round it instead of a fill.
	'code.well': s(ref('surface.bg-1'), ref('code.bg')),
	// A dark Reader block's border is the block's own hairline (code.edge, as chat code blocks): tone.edge
	// sits too close to the raised fill to read (Dark's #252424 on #262626).
	'code.well-edge': s(ref('tone.edge'), ref('code.edge')),
	'code.inline-edge': s(lit('transparent'), nearBlack(ref('code.edge'), lit('transparent'))),
	'code.syntax-keyword': solve(role(syntaxHue('keyword'), TEXT_ROLE), 4.5, 'code.bg'),
	'code.syntax-string': solve(role(syntaxHue('string'), TEXT_ROLE), 4.5, 'code.bg'),
	'code.syntax-number': solve(role(syntaxHue('number'), TEXT_ROLE), 4.5, 'code.bg'),
	'code.syntax-comment': refOrSolved('text.subtle-foreground', 4.5, ['code.bg']),
	'code.syntax-title': solve(role(syntaxHue('title'), TEXT_ROLE), 4.5, 'code.bg'),
	'code.syntax-attr': solve(role(syntaxHue('attr'), TEXT_ROLE), 4.5, 'code.bg'),

	// The editor.
	'editor.rule': s(ref('tone.edge'), ref('border.1')),
	'editor.checkbox-edge': s(ref('tone.edge'), ref('tone.button-hover')),
	'editor.quote-edge': s(ref('tone.edge'), hue('gray')),
	'editor.well': ref('tone.sunken'),
	'editor.selected-edge': s(ref('border.2'), ref('tone.button-hover')),
	'editor.table-head': s(ref('surface.bg-1'), ref('menu.panel-bg')),
	'editor.table-head-reader': ref('tone.sunken'),
	'editor.table-head-preview': ref('surface.bg-1'),
	'editor.table-stripe': ref('surface.bg-1'),
	// A content table's edge and column rules: the rows' own line (border.1), never a quieter one.
	// tone.edge is border.2 in dark, which drew the box fainter than the lines inside it.
	'editor.table-edge': ref('border.1'),
	'editor.handle-hover': s(ref('tone.button'), ref('tone.button-pressed')),
	'editor.list-select-edge': s(ACCENT, lift(ACCENT, 0.188)),
	// The link preview card is light in every theme.
	'editor.link-preview-edge': lift(LIGHTEST, -0.119),
	'editor.link-preview-bg': LIGHTEST,
	'editor.link-preview-fg': DARKEST,
	'editor.autofill-dot': ref('accent.primary'),
	'editor.link-hold-bg': alpha(INK, s(0.16, 0.2)),
	'editor.mention-trigger-bg': alpha(INK, s(0.06, 0.07)),
	'editor.chip-hover-fill': s(ref('tone.sunken'), alpha(INK, 0.08)),
	'editor.drop-line': ref('accent.primary'),
	'editor.autofill-wash': alpha(ACCENT, 0.2),
	'editor.autofill-grip': LIGHTEST,

	// The image annotator's stage, behind the image. Its toolbar, Backdrop pane and floating zoom bar
	// are the page; the hover fill sets the stage apart, except on a near-black page, where that step
	// barely reads (Yin 1.04:1), so the stage takes the table head's step (OKLCH L +0.074).
	'annotator.stage': s(ref('surface.hover'), nearBlack(lift(BG0, ANNOTATOR_STAGE_DL), ref('surface.hover'))),

	// The formula editor: roles over the text, tag and surface tokens, so each keeps their floors.
	'formula.function': ref('tag.purple.1'),
	'formula.keyword': ref('tag.blue.1'),
	'formula.string': ref('text.success-text'),
	'formula.number': ref('text.warning-text'),
	'formula.comment': ref('text.subtle-foreground'),
	'formula.operator': ref('text.foreground-strong'),
	'formula.error': ref('text.destructive-text'),
	'formula.match': ref('tag.blue.2'),
	'formula.chip': ref('surface.bg-2'),
	'formula.chip-text': ref('text.foreground-strong'),
	'formula.chip-selected': lit('color-mix(in srgb, Highlight 55%, transparent)'),
	'formula.chip-missing': ref('tag.highlight.orange'),
	'formula.chip-missing-text': ref('text.warning-text'),
	'formula.chip-unreachable': ref('tag.red.2'),
	'formula.chip-unreachable-text': ref('text.destructive-text'),
	'formula.type-warning': ref('tag.orange.2'),
	'formula.type-warning-text': ref('text.warning-text'),

	// AI surfaces. The washes are the status text at a low alpha (solid in high contrast).
	'ai.beam': ref('accent.primary'),
	'ai.written': alpha(ref('text.success-text'), 0.12),
	'ai.written-text': ref('text.success-text'),
	'ai.error': alpha(ref('text.destructive-text'), 0.1),
	'ai.error-text': ref('text.destructive-text'),
	// A chat message's bubble. Hacker and Terminal Amber set a wash of their glow by hand.
	'ai.bubble': lit('color-mix(in srgb, var(--muted) 55%, transparent)'),

	// Tones: the older component palette.
	'tone.sunken': s(ref('surface.bg-1'), ref('surface.bg-2')),
	'tone.edge': s(ref('border.1'), ref('border.2')),
	'tone.hover': s(ref('surface.bg-1'), ref('surface.hover')),
	// The secondary select's fill: the secondary button's, unless that leaves its text no room (roomForText).
	'tone.button': roomForText(ref('button.secondary')),
	'tone.button-hover': ref('button.secondary-hover'),
	'tone.button-pressed': ref('button.secondary-pressed'),
	'tone.accent-hover': s(ref('accent.hover'), ref('text.primary-text')),
	'tone.accent-wash': ref('accent.light'),
	'tone.info': solve(role(INFO, TEXT_ROLE), 4.5),
	'tone.warning-wash': tint(BG0, WARNING, s(0.122, 0.16)),
	'tone.danger-wash': tint(BG0, DANGER, s(0.101, 0.2)),
	'tone.text-shadow': s(alpha(LIGHTEST, 0.6), alpha(BLACK, 0.15)),
	'tone.scrollbar-thumb': alpha(INK, s(0.18, 0.2)),
	'tone.scrollbar-thumb-hover': alpha(INK, s(0.3, 0.32)),
	'tone.text-select': alpha(ACCENT, 0.35),
	'tone.row-hover': s(ref('tone.sunken'), alpha(INK, 0.1)),
	'tone.row-current-edge': s(ref('tone.edge'), alpha(INK, 0.25)),
	'tone.remove-hover': alpha(INK, s(0.1, 0.15)),
	'tone.icon-button-hover': s(ref('tone.button-hover'), alpha(INK, 0.1)),

	// Legacy names (older stylesheets), mostly the same as a newer token.
	'legacy.dark-background-color': DARKEST,
	'legacy.light-background-color': lift(LIGHTEST, s(-0.035, -0.02)),
	'legacy.lighten-bg': alpha(LIGHTEST, 0.2),
	'legacy.bg': s(ref('surface.bg-0'), ref('surface.bg-2')),
	'legacy.bg-secondary': alpha(INK, s(0.03, 0.07)),
	'legacy.bg-secondary-blur': s(alpha(ACCENT, 0.5), alpha(BG0, 0.73)),
	'legacy.bg-secondary-solid': lift(BG0, s(-0.015, 0.02)),
	'legacy.bg-tertiary': s(ref('surface.bg-0'), alpha(INK, 0.05)),
	'legacy.bg-tertiary-solid': lift(BG0, s(-0.025, 0.02)),
	'legacy.bg-darken': s(alpha(lift(BG0, -0.153), 0.8), alpha(BG0, 0.8)),
	'legacy.color-mode-cm-hover': s(ref('legacy.bg-secondary-solid'), lift(BG0, 0.03)),
	'legacy.border-color': alpha(INK, s(0.12, 0.05)),
	'legacy.panel-specular': alpha(INK, s(0.1, 0.01)),
	'legacy.outline': s(alpha(INK, 0.09), alpha(BG0, 0)),
	'legacy.outline-hover': s(lit('var(--primary-color)'), alpha(BG0, 0)),
	'legacy.text-light': LIGHTEST,
	'legacy.gray': s(hue('gray'), lift(hue('gray'), 0.05)),
	'legacy.gray-light': s(lift(BG0, -0.2), ref('text.subtle-foreground')),
	'legacy.default': s(lift(hue('gray'), -0.07), ref('legacy.bg-secondary')),
	'legacy.blue': ACCENT,
	'legacy.blue-hover': ref('legacy.blue'),
	'legacy.blue-light': s(ref('legacy.blue'), alpha(ACCENT, 0.2)),
	'legacy.green': SUCCESS,
	'legacy.green-light': s(alpha(SUCCESS, 0.5), tint(BG0, SUCCESS, 0.2)),
	'legacy.red': DANGER,
	'legacy.red-hover': ref('legacy.red'),
	'legacy.red-light': alpha(DANGER, s(0.5, 0.25)),
	'legacy.yellow': hue('yellow'),
	'legacy.yellow-light': alpha(hue('yellow'), s(0.5, 0.15)),
	'legacy.orange': hue('orange'),
	'legacy.orange-light': s(ref('legacy.orange'), tint(BG0, hue('orange'), 0.1)),
	'legacy.purple': hue('purple'),
	'legacy.purple-light': s(ref('legacy.purple'), alpha(hue('purple'), 0.27)),
	'legacy.pink': hue('pink'),
	'legacy.pink-light': s(ref('legacy.pink'), alpha(hue('pink'), 0.28)),
	'legacy.brown': hue('brown'),
	'legacy.brown-light': s(alpha(hue('brown'), 0.5), tint(BG0, hue('brown'), 0.15)),
	'legacy.popup-item-outline': s(ref('legacy.blue'), lit('transparent')),
	'legacy.color-mode-text-shadow-constant': alpha(DARKEST, 0.15),
	'legacy.color-mode-bg-0': ref('surface.bg-0'),
	'legacy.color-mode-bg-1': ref('surface.bg-1'),
	'legacy.color-mode-bg-blur': alpha(BG0, s(0.8, 0.5)),
	'legacy.color-mode-border-2': ref('border.2'),
	'legacy.color-mode-brown-1': ref('tag.brown.1'),
	'legacy.color-mode-brown-2': ref('tag.brown.2'),
	'legacy.color-mode-yellow-1': ref('tag.yellow.1'),
	'legacy.color-mode-yellow-2': ref('tag.yellow.2'),
	'legacy.color-mode-green-2': ref('tag.green.2'),
	'legacy.color-mode-blue-2': ref('tag.blue.2'),
	'legacy.color-mode-purple-1': ref('tag.purple.1'),
	'legacy.color-mode-purple-2': ref('tag.purple.2'),
	'legacy.color-mode-pink-1': ref('tag.pink.1'),
	'legacy.color-mode-pink-2': ref('tag.pink.2'),
	'legacy.color-mode-grey-1': refOrSolved('text.subtle-foreground', 4.5, ['surfaces', 'legacy.color-mode-grey-2']),
	'legacy.color-mode-grey-2': tint(BG0, hue('gray'), HUE_TINT),
	'legacy.color-mode-gray-1': ref('legacy.color-mode-grey-1'),
	'legacy.color-mode-gray-2': ref('legacy.color-mode-grey-2'),
	'legacy.color-mode-accent-color-pressed': ref('accent.pressed'),
}

/** The scheme's reference value, unchanged: elevation is Light's or Dark's, with the edge in the ink on dark. */
const keep: Expr = (ctx, path) => ({ kind: 'raw', value: ctx.elevation.get(path)!.$value })

export const ELEVATION_RULES: Record<string, Rule> = {
	'elevation.edge.hair': s(keep, alpha(INK, 0.11)),
	'elevation.edge.hi': s(keep, alpha(INK, 0.11)),
	// The shade an edge casts over what passes under it (a table's frozen columns): faint black on a
	// light page, deeper on a dark one, where a light shade would read as a glow.
	'elevation.edge.shade': alpha(BLACK, s(0.08, 0.35)),
	'elevation.alpha.card.a1': keep,
	'elevation.alpha.card.a2': keep,
	'elevation.alpha.card.a3': keep,
	'elevation.alpha.card.a4': keep,
	'elevation.alpha.popover.a1': keep,
	'elevation.alpha.popover.a2': keep,
	'elevation.alpha.popover.a3': keep,
	'elevation.alpha.popover.a4': keep,
	'elevation.fab': keep,
	'shadow.inset-top': keep,
	'shadow.inset-bottom': keep,
}

/**
 * Rules a contrast level replaces (LEVEL_FLOORS in derive.ts sets its floors). High contrast draws
 * every edge solid and from the borders, and turns the color-mix() washes into solid surfaces.
 */
export const LEVEL_RULES: Record<ContrastLevel, Record<string, Rule>> = {
	faithful: {},
	standard: {},
	high: {
		'surface.tint-hover': ref('surface.hover'),
		'control.track-hover': roomForLabel('control.track-hover-foreground', 'text.foreground', ref('surface.tint-hover')),
		'surface.tint-active': ref('surface.bg-2'),
		'border.input-ring': ref('text.foreground-strong'),
		'control.track-edge': ref('border.2'),
		'menu.border': ref('border.1'),
		'formula.chip-selected': ref('surface.selection'),
		// The bubble's 55% hover surface, laid solid on the page.
		'ai.bubble': alpha(ref('surface.hover'), 0.55),
		'elevation.edge.hair': (ctx) => color(ctx.color('border.1')),
	},
}
