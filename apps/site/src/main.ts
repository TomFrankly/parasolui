/**
 * The landing page's script. The page's text and layout are plain HTML and CSS; this only brings
 * the hero's demo apps in after the first paint. Until the first one has drawn, the frame shows a
 * still picture of it in the same box, so nothing moves when the live app takes over.
 */
import { DEMOS } from './demos/registry'

const hero = document.getElementById('hero')!
const frame = () => new Promise((done) => requestAnimationFrame(done))

/**
 * Resolves once the demo in `box` looks like its still: its rows are drawn, the pictures in view
 * have loaded and decoded, and its fonts are ready. A view can take a frame or two after mounting to
 * draw its rows, and a picture longer; taking over before then would swap the still for a blank or
 * half-drawn app. `maxMs` caps the wait, so a slow picture never holds the live app back for long.
 */
async function drawn(box: HTMLElement, maxMs = 3000) {
	const until = performance.now() + maxMs
	const inView = () => {
		const r = box.getBoundingClientRect()
		return [...box.querySelectorAll('img')].filter((img) => {
			const i = img.getBoundingClientRect()
			return i.bottom > r.top && i.top < r.bottom && i.right > r.left && i.left < r.right
		})
	}
	while (performance.now() < until && !(box.querySelector('[data-row-id]') && inView().every((img) => img.complete))) await frame()
	await Promise.all([document.fonts.ready, ...inView().map((img) => img.decode().catch(() => {}))])
	await frame()
}

// The demo cards under the frame are in the HTML; until the demos' code is here, a click only
// marks the card and names the demo, and the app starts with it.
const cards = [...document.querySelectorAll<HTMLButtonElement>('#hero-switch [data-demo]')]
const title = document.getElementById('hero-title')!
let picked = DEMOS[0].id
let show: ((id: string) => void) | undefined
function mark(id: string) {
	for (const card of cards) card.setAttribute('aria-pressed', String(card.dataset.demo === id))
	title.textContent = DEMOS.find((d) => d.id === id)?.name ?? ''
}
for (const card of cards) {
	card.addEventListener('click', () => {
		const id = card.dataset.demo!
		mark(id)
		if (show) return show(id)
		// The still shows the first demo; for another, the frame stays blank until that one has drawn.
		picked = id
		hero.toggleAttribute('data-other', id !== DEMOS[0].id)
		void start()
	})
}

// The Themes section's swatches. Until the kit is here, a pick starts it and then applies.
const swatches = [...document.querySelectorAll<HTMLButtonElement>('.lp-swatch[data-theme]')]
let setTheme: ((id: string) => void) | undefined
function markTheme(id: string) {
	for (const s of swatches) s.setAttribute('aria-pressed', String(s.dataset.theme === id))
}
markTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
for (const swatch of swatches) {
	swatch.addEventListener('click', () => {
		const id = swatch.dataset.theme!
		markTheme(id)
		if (setTheme) return setTheme(id)
		void start().then(() => setTheme?.(id))
	})
}

// The header's Theme button. Until the kit is here, a click starts it and opens the picker as it lands.
const themeButton = document.getElementById('theme-btn')!
let themeAsked = false
themeButton.addEventListener('click', () => {
	themeAsked = true
	void start()
})
/** Swaps in the kit's version of the button (same look, with a tooltip), which loads the picker on its first click. */
async function upgradeThemeButton(mount: typeof import('svelte').mount) {
	const { default: ThemeButton } = await import('./page/ThemeButton.svelte')
	const old = document.getElementById('theme-btn')!
	const hadFocus = document.activeElement === old
	mount(ThemeButton, { target: old.parentElement!, anchor: old, props: { open: themeAsked } })
	old.remove()
	if (hadFocus && !themeAsked) document.getElementById('theme-btn')?.focus()
}

/**
 * The cards' thumbnails exist for every offered theme (scripts/stills.mjs). In Light and Dark the HTML's
 * own pictures follow the computer's setting; once the kit shows a theme, every card shows that theme's.
 */
function thumbsFor(shown: string) {
	// A theme the page doesn't offer (a demo's own picker lists more) gets its scheme's pictures.
	const offered = swatches.some((s) => s.dataset.theme === shown)
	const theme = offered ? shown : document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light'
	for (const card of cards) {
		const at = (x: number) => `./hero/thumb-${card.dataset.demo}-${theme}${x > 1 ? '@2x' : ''}.webp`
		const set = `${at(1)} 1x, ${at(2)} 2x`
		const img = card.querySelector('img')!
		for (const source of card.querySelectorAll('source')) source.srcset = set
		if (img.srcset !== set) {
			img.srcset = set
			img.src = at(1)
		}
	}
}

let started: Promise<void> | undefined
function start() {
	started ??= (async () => {
		const [{ mount }, { stage }, { default: DemoFrame }] = await Promise.all([import('svelte'), import('./stage.svelte'), import('./DemoFrame.svelte'), import('./kit.css')])
		await stage.show(picked)
		const box = document.getElementById('hero-app')!
		mount(DemoFrame, { target: box, props: { onready: () => void drawn(box).then(() => hero.setAttribute('data-live', '')) } })
		show = (id) => void stage.show(id)
		if (stage.current !== picked) show(picked)
		// The cards and the window's title follow the demo on show.
		const { follow } = await import('./follow.svelte')
		follow(() => mark(stage.current))
		// The swatches and thumbnails follow the theme on screen, whoever picked it.
		setTheme = (id) => stage.setTheme(id as Parameters<typeof stage.setTheme>[0])
		follow(() => {
			const shown = stage.shownTheme
			markTheme(shown)
			thumbsFor(shown)
		})
		await upgradeThemeButton(mount)
		// The live sections further down, each as it nears the window.
		const { mountSections } = await import('./sections/mount')
		mountSections()
	})()
	return started
}

// After the first paint is on screen, and off the critical path: the text and the still are readable
// before any of the demo's code is even requested. The paint entry arrives once the frame has been
// presented; a requestAnimationFrame callback would run before it, while the frame is still drawing.
const idle = (run: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200))
function afterFirstPaint(run: () => void) {
	if (!PerformanceObserver.supportedEntryTypes?.includes('paint')) return requestAnimationFrame(() => setTimeout(run, 0))
	const seen = new PerformanceObserver((list) => {
		if (!list.getEntriesByName('first-contentful-paint').length) return
		seen.disconnect()
		run()
	})
	seen.observe({ type: 'paint', buffered: true })
}
afterFirstPaint(() => idle(() => void start()))
