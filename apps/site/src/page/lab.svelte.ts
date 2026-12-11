/**
 * The Look lab (dev only): ideas from the landing-pop design gallery, tried on the real page. Each
 * choice is an attribute on <html> (lab-boot.js puts it there before the first paint; lab.css
 * styles it), named after the gallery's number so a pick maps back to it. This module holds the
 * choices, keeps them in localStorage, and adds the few things CSS can't do alone: the headline's
 * words wrapped to style, the demo cards' drawings and number keys, the bento spotlight, the
 * rise-in and the accent that cycles on load. All of it is inert until its choice is on.
 */
import { theme as native } from '@parasolui/tokens/native'

export type HeroBg = 'none' | 'glow' | 'mesh' | 'aurora' | 'soft' | 'dtop' | 'dfloor' | 'dglow' | 'half' | 'sun' | 'dissolve' | 'icons' | 'retro'
export type Strength = 'subtle' | 'medium' | 'bold'
export type Tact = 'off' | 'subtle' | 'full'
export type Edge = 'none' | 'hairline' | 'lit' | 'rim'
export type Head = 'none' | 'accent' | 'marker' | 'cycle'
export type Window = 'none' | 'glow' | 'ring'
export type Bands = 'none' | 'alt' | 'dither' | 'invert'
export type Bento = 'none' | 'wash' | 'spot'
export type Cards = 'plain' | 'wash' | 'schem' | 'strip' | 'keys' | 'hue' | 'deck' | 'tabs'

export type LabState = {
	hero: HeroBg
	strength: Strength
	tact: Tact
	edge: Edge
	rim: boolean
	keycaps: boolean
	tactSwitch: boolean
	head: Head
	window: Window
	labels: boolean
	bands: Bands
	bento: Bento
	reveal: boolean
	cards: Cards
	compare: boolean
}

export const DEFAULTS: LabState = {
	hero: 'none',
	strength: 'medium',
	tact: 'off',
	edge: 'none',
	rim: false,
	keycaps: false,
	tactSwitch: false,
	head: 'none',
	window: 'none',
	labels: false,
	bands: 'none',
	bento: 'none',
	reveal: false,
	cards: 'plain',
	compare: false,
}

type Choice<T extends string> = { value: T; label: string }

/** The gallery's options, by number. */
export const HERO: Choice<HeroBg>[] = [
	{ value: 'none', label: 'None' },
	{ value: 'glow', label: '1 · Kit glow' },
	{ value: 'mesh', label: '2 · Kit mesh' },
	{ value: 'aurora', label: '3 · Kit aurora' },
	{ value: 'soft', label: '4 · Soft with grain' },
	{ value: 'dtop', label: '5 · Dither wash' },
	{ value: 'dfloor', label: '6 · Dither floor' },
	{ value: 'dglow', label: '7 · Dithered glow' },
	{ value: 'half', label: '8 · Halftone' },
	{ value: 'sun', label: '9 · Dithered sun' },
	{ value: 'dissolve', label: '10 · Pixel dissolve' },
	{ value: 'icons', label: '11 · Icon band' },
	{ value: 'retro', label: '12 · Three-color dither' },
]
/** The kit backdrops (1–4) have a strength; the gallery showed each at this one. */
export const STRENGTH_OF: Partial<Record<HeroBg, Strength>> = { glow: 'medium', mesh: 'medium', aurora: 'bold', soft: 'medium' }
export const STRENGTHS: Choice<Strength>[] = [
	{ value: 'subtle', label: 'Subtle' },
	{ value: 'medium', label: 'Medium' },
	{ value: 'bold', label: 'Bold' },
]
export const TACTS: Choice<Tact>[] = [
	{ value: 'off', label: 'Off' },
	{ value: 'subtle', label: 'Subtle' },
	{ value: 'full', label: 'Full' },
]
export const EDGES: Choice<Edge>[] = [
	{ value: 'none', label: 'Off' },
	{ value: 'hairline', label: 'Hairline' },
	{ value: 'lit', label: 'Lit' },
	{ value: 'rim', label: 'Rim' },
]
export const HEADS: Choice<Head>[] = [
	{ value: 'none', label: 'Plain' },
	{ value: 'accent', label: '22 · Accent word' },
	{ value: 'marker', label: '23 · Dither marker' },
	{ value: 'cycle', label: '24 · Accent that cycles on load' },
]
export const WINDOWS: Choice<Window>[] = [
	{ value: 'none', label: 'Shadow (today)' },
	{ value: 'glow', label: '25 · Glow under the window' },
	{ value: 'ring', label: '26 · Tinted ring' },
]
export const BANDS: Choice<Bands>[] = [
	{ value: 'none', label: 'Space (today)' },
	{ value: 'alt', label: '30 · Alternating bands' },
	{ value: 'dither', label: '31 · Dither dividers' },
	{ value: 'invert', label: '32 · Inverted band' },
]
export const BENTOS: Choice<Bento>[] = [
	{ value: 'none', label: 'Plain (today)' },
	{ value: 'wash', label: '34 · Color washes' },
	{ value: 'spot', label: '35 · Hover spotlight' },
]
export const CARDS: Choice<Cards>[] = [
	{ value: 'plain', label: '39 · Icon row (today)' },
	{ value: 'wash', label: '40 · Icon on a wash' },
	{ value: 'schem', label: '41 · Schematics' },
	{ value: 'strip', label: '42 · Segmented strip' },
	{ value: 'keys', label: '43 · Number keys' },
	{ value: 'hue', label: '44 · A hue each' },
	{ value: 'deck', label: '45 · Stacked deck' },
	{ value: 'tabs', label: '46 · Joined tabs' },
]
/** Card looks that make the row taller or shorter than today's (the rest keep its height). */
export const CARDS_RESIZE: Cards[] = ['wash', 'schem', 'strip', 'hue', 'deck']

declare global {
	interface Window {
		parasolLab?: { KEY: string; apply: (state: Partial<LabState>) => void }
	}
}

const KEY = 'parasolui-site:look-lab'

function load(): LabState {
	try {
		return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<LabState>) }
	} catch {
		return { ...DEFAULTS }
	}
}

export const lab = $state<LabState>(load())

/** The choices that differ from the page as it ships, for pasting back. */
export function picks(): Partial<LabState> {
	return Object.fromEntries(Object.entries(lab).filter(([k, v]) => DEFAULTS[k as keyof LabState] !== v)) as Partial<LabState>
}

export function reset() {
	Object.assign(lab, DEFAULTS)
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.getAttribute('data-parasol-motion') === 'reduced'

/** 24: the headline's accent word steps through five themes' accents, then settles on the page's own. */
const CYCLE = (['catppuccinDark', 'gruvboxDark', 'everforestLight', 'synthwave', 'rosePineDark'] as const).map((t) => native[t].primaryText)
function cycle() {
	const word = document.querySelector<HTMLElement>('.lab-acc')
	if (!word || reduced()) return
	CYCLE.forEach((c, i) => setTimeout(() => word.style.setProperty('--lab-cycle', c), i * 400))
	setTimeout(() => word.style.removeProperty('--lab-cycle'), CYCLE.length * 400)
}

/** 41 and 45: a small drawing of each demo, in the page's colors. */
const SKETCH: Record<string, string> = {
	data: `<span class="lab-sk-rows">${'<i><b></b><b></b><b class="t"></b><b class="t"></b></i>'.repeat(5)}</span>`,
	notes: '<span class="lab-sk-page"><b class="h"></b><b></b><b class="w85"></b><b class="q"></b><b class="w70"></b></span>',
	helpdesk: '<span class="lab-sk-inbox"><span class="l"><i class="on"><b></b><b></b></i><i><b></b><b></b></i><i><b></b><b></b></i></span><span class="d"><b class="h"></b><b></b><b class="w80"></b><em></em></span></span>',
	chat: '<span class="lab-sk-chat"><b></b><b class="me"></b><b class="w70"></b><b class="ty"></b></span>',
}

let wired = false
/** Adds what the choices need to the page once (inert until a choice turns it on), and starts saving the choices. */
export function wire() {
	if (wired) return
	wired = true

	// 22–24: the headline's two words, wrapped so CSS can mark them. Same text, same layout.
	const h1 = document.querySelector('.lp-hero h1')
	if (h1 && !h1.querySelector('.lab-acc')) {
		for (const node of [...h1.childNodes]) {
			if (node.nodeType !== Node.TEXT_NODE) continue
			const text = node.textContent ?? ''
			const parts = text.split(/(data-driven|fast\.)/)
			if (parts.length === 1) continue
			const frag = document.createDocumentFragment()
			for (const part of parts) {
				if (part === 'data-driven' || part === 'fast.') {
					const span = document.createElement('span')
					span.className = part === 'fast.' ? 'lab-acc' : 'lab-mark'
					span.textContent = part
					frag.append(span)
				} else if (part) frag.append(part)
			}
			node.replaceWith(frag)
		}
	}

	// 41, 43, 45: each card's drawing (in its art slot) and its number key.
	document.querySelectorAll<HTMLElement>('.lp-demo').forEach((card, i) => {
		const art = card.querySelector('.lp-demo-art')
		if (art && !art.querySelector('.lab-sk')) art.insertAdjacentHTML('beforeend', `<span class="lab-sk">${SKETCH[card.dataset.demo ?? ''] ?? ''}</span>`)
		if (!card.querySelector('.lab-num')) card.insertAdjacentHTML('beforeend', `<kbd class="lab-num" aria-hidden="true">${i + 1}</kbd>`)
	})
	// 43: 1–4 switch the demo, unless focus is in a field or a demo.
	document.addEventListener('keydown', (e) => {
		if (lab.cards !== 'keys' || e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key)) return
		const t = e.target as HTMLElement
		if (t.closest('input, textarea, select, [contenteditable], #hero-app, .lp-media, [role="dialog"], .lab-panel')) return
		document.querySelectorAll<HTMLElement>('.lp-demo')[Number(e.key) - 1]?.click()
	})

	// 35: the spotlight follows the pointer over the bento's cells.
	for (const cell of document.querySelectorAll<HTMLElement>('.lp-cell')) {
		cell.addEventListener('pointermove', (e) => {
			const r = cell.getBoundingClientRect()
			cell.style.setProperty('--lab-mx', `${e.clientX - r.left}px`) // css-size-in-js-ok: a pointer position, not a size
			cell.style.setProperty('--lab-my', `${e.clientY - r.top}px`) // css-size-in-js-ok: a pointer position, not a size
		})
		cell.addEventListener('pointerenter', () => cell.setAttribute('data-lab-lit', ''))
		cell.addEventListener('pointerleave', () => cell.removeAttribute('data-lab-lit'))
	}

	// 37: section text and boxes rise in the first time they come into view.
	const seen = new IntersectionObserver(
		(entries) => {
			for (const entry of entries)
				if (entry.isIntersecting) {
					entry.target.setAttribute('data-lab-seen', '')
					seen.unobserve(entry.target)
				}
		},
		{ rootMargin: '0px 0px -10% 0px' },
	)
	for (const el of document.querySelectorAll('.lp-sec > :is(h2, .lp-lede, .lp-media, .lp-bento, .lp-steps, .lp-themes), .lp-letter')) seen.observe(el)

	if (lab.head === 'cycle') cycle()

	// Save and apply every change.
	let head = lab.head
	$effect.root(() => {
		$effect(() => {
			const state = { ...lab }
			localStorage.setItem(KEY, JSON.stringify(state))
			window.parasolLab?.apply(state)
			if (state.head === 'cycle' && head !== 'cycle') cycle()
			head = state.head
		})
	})
}
