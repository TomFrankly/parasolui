/**
 * The draft: token values changed in the catalog and not yet saved. The whole window previews
 * them, because the draft is written over the tokens' custom properties, and everything in the
 * kit reads those (a token that points at an edited one follows it, as it would after a save).
 *
 * An edit belongs to the file that sets the value, so it reaches exactly the themes a save would:
 * one theme for a colour, every theme for a radius. `{radius.6}` as a value points the token at
 * another one. The draft is remembered until it is saved or discarded.
 */
import { themes, type Theme } from '@parasolui/tokens/themes'
import { per, tokenByPath, tokens, type Entry } from './catalog'
import { savedDraft as saved, type Edit } from './draft-saved'
import { theme } from './theme.svelte'

export type { Edit }

const keyOf = (path: string, file: string) => `${path}|${file}`

/** The file that sets a token's value in a theme, at the app's (desktop) density. */
export const fileOf = (t: Entry, th: Theme) => t.desktopFile ?? per(t.files, th) ?? t.src!
/** The themes an edit to that file changes. */
export const reach = (t: Entry, file: string) => themes.filter((th) => fileOf(t, th) === file)
/** A token's value in the files, in a theme. */
export const fileValue = (t: Entry, th: Theme) => t.desktop ?? per(t.values, th) ?? ''

const REF = /^\{([\w.-]+)\}$/
const PROPERTY: Record<string, string> = { color: 'color', dimension: 'width', duration: 'transition-duration', cubicBezier: 'transition-timing-function', shadow: 'box-shadow', gradient: 'background-image', filter: 'backdrop-filter', fontFamily: 'font-family' }

/** Why a value can't be used for this token, or null when it can. */
export function problem(t: Entry, value: string): string | null {
	const v = value.trim()
	if (!v) return 'Type a value.'
	const ref = REF.exec(v)?.[1]
	if (ref) {
		const to = tokenByPath.get(ref)
		if (!to) return `There is no token ${ref}.`
		if (to === t) return 'A token can’t point at itself.'
		return null
	}
	if (t.type === 'number') return /^-?(\d+\.?\d*|\.\d+)$/.test(v) ? null : 'A number, like 0.35.'
	if (t.type === 'dimension' && !/^-?(\d+\.?\d*|\.\d+)(px|rem)$/.test(v)) return 'A length in px or rem, like 0.5rem.'
	if (t.type === 'duration' && !/^(\d+\.?\d*|\.\d+)(ms|s)$/.test(v)) return 'A time in ms or s, like 150ms.'
	if (t.type === 'cubicBezier' && v !== 'linear' && !/^cubic-bezier\(/.test(v)) return 'cubic-bezier(x1, y1, x2, y2), or linear.'
	const property = PROPERTY[t.type ?? '']
	if (property && typeof CSS !== 'undefined' && !CSS.supports(property, v)) return `Not a ${t.type === 'cubicBezier' ? 'curve' : t.type} the browser understands.`
	return null
}

/** The CSS a draft value is previewed with: a `{reference}` becomes that token's variable. */
const cssOf = (value: string) => {
	const ref = REF.exec(value.trim())?.[1]
	return ref ? `var(${tokenByPath.get(ref)?.name})` : value.trim()
}

class Draft {
	get edits(): Edit[] {
		return Object.values(saved.current.edits)
	}
	get count() {
		return this.edits.length
	}

	/** The draft value of a token in a theme, if it has one. */
	get(t: Entry, th: Theme = theme.shown): string | undefined {
		return saved.current.edits[keyOf(t.path!, fileOf(t, th))]?.value
	}
	/** What a token's value is right now in a theme: the draft, else the files. */
	value(t: Entry, th: Theme = theme.shown): string {
		return this.get(t, th) ?? fileValue(t, th)
	}
	has(t: Entry): boolean {
		return this.edits.some((e) => e.path === t.path)
	}

	/** Set a valid value; the value in the files takes the token out of the draft. */
	set(t: Entry, value: string, th: Theme = theme.shown) {
		const key = keyOf(t.path!, fileOf(t, th))
		if (value.trim() === fileValue(t, th)) delete saved.current.edits[key]
		else saved.current.edits[key] = { path: t.path!, file: fileOf(t, th), value: value.trim() }
	}
	reset(t: Entry, th: Theme = theme.shown) {
		delete saved.current.edits[keyOf(t.path!, fileOf(t, th))]
	}
	drop(edit: Edit) {
		delete saved.current.edits[keyOf(edit.path, edit.file)]
	}
	clear() {
		saved.current.edits = {}
	}

	/** The custom properties the open theme is previewed with. */
	get css(): string {
		const lines = this.edits.flatMap((e) => {
			const t = tokenByPath.get(e.path)
			return t && fileOf(t, theme.shown) === e.file ? [`\t${t.name}: ${cssOf(e.value)} !important;`] : []
		})
		// On the root for the theme's tokens, on the density scope for the ones it sets itself.
		return lines.length ? `:root, .parasol-desktop, [data-parasol-density] {\n${lines.join('\n')}\n}` : ''
	}

	/** Send the draft to the dev server, which writes the token files and rebuilds. */
	async save(): Promise<{ wrote: string[] } | { error: string }> {
		try {
			const res = await fetch('/__catalog/save-tokens', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ edits: this.edits }) })
			const body = await res.json().catch(() => ({ error: `The dev server answered ${res.status}.` }))
			if (!res.ok || body.error) return { error: body.error ?? `The dev server answered ${res.status}.` }
			this.clear()
			return body
		} catch {
			return { error: 'The dev server didn’t answer. Saving needs the catalog running with npm run dev.' }
		}
	}
}

export const draft = new Draft()
/** Saving writes to the repo, so it is offered only on this computer's own dev server. */
export const canSave = import.meta.env.DEV && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)

// An edit the files already hold (it was saved, and the page reloaded before hearing back) is done.
for (const e of draft.edits) {
	const t = tokenByPath.get(e.path)
	const th = t && reach(t, e.file)[0]
	if (!t || !th || fileValue(t, th) === e.value) draft.drop(e)
}

const sheet = document.createElement('style')
sheet.id = 'parasol-draft'
document.head.append(sheet)
$effect.root(() => {
	$effect(() => {
		sheet.textContent = draft.css
	})
})

/** The tokens in the draft, in catalog order. */
export const drafted = () => tokens.filter((t) => draft.has(t))
