/**
 * Colours as the browser resolves them right now, in the open theme and at the app's density. Read
 * from the page, not from the token data, so they stay true to whatever is on screen.
 */
let ctx: CanvasRenderingContext2D | null = null

function rgba(color: string): [number, number, number, number] {
	ctx ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
	ctx.clearRect(0, 0, 1, 1)
	ctx.fillStyle = color
	ctx.fillRect(0, 0, 1, 1)
	const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
	return [r, g, b, a / 255]
}

/** A CSS colour (`var(--ring)`) as the app's shell computes it. */
function computed(value: string): string {
	const probe = document.createElement('span')
	probe.style.display = 'none'
	probe.style.color = value
	;(document.querySelector('.parasol-desktop') ?? document.body).append(probe)
	const out = getComputedStyle(probe).color
	probe.remove()
	return out
}

const luminance = ([r, g, b]: number[]) => {
	const [R, G, B] = [r, g, b].map((c) => {
		const s = c / 255
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

/** The WCAG contrast of text in `var(name)` on the page background. */
export function contrastOnPage(name: string): number | null {
	if (typeof document === 'undefined') return null
	const bg = rgba(computed('var(--background)'))
	const fg = rgba(computed(`var(${name})`))
	if (!fg[3]) return null
	const mixed = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]))
	const [hi, lo] = [luminance(mixed), luminance(bg)].sort((a, b) => b - a)
	return (hi + 0.05) / (lo + 0.05)
}

/** A CSS colour as the #rrggbb a colour well can hold (its transparency is dropped). */
export function hexOf(value: string): string {
	if (typeof document === 'undefined') return '#000000'
	const [r, g, b, a] = rgba(computed(value))
	// The canvas hands back premultiplied channels rounded; undo the alpha.
	return `#${[r, g, b].map((c) => Math.min(255, Math.round(a ? c : 0)).toString(16).padStart(2, '0')).join('')}`
}

/** A plain CSS colour (`oklch(…)`, `rebeccapurple`) as channels 0–1; null for one that needs the page (a var()) or isn't a colour. */
export function cssColor(css: string): { r: number; g: number; b: number; a: number } | null {
	if (typeof document === 'undefined' || /var\(|currentcolor/i.test(css) || !CSS.supports('color', css)) return null
	const [r, g, b, a] = rgba(css)
	return a ? { r: Math.min(1, r / 255), g: Math.min(1, g / 255), b: Math.min(1, b / 255), a } : { r: 0, g: 0, b: 0, a: 0 }
}
