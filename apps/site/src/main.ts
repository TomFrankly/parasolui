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

// Two controls for the demo on show, both in the HTML: the window's tabs and the cards under it.
// Until the demos' code is here, a pick only marks them, and the app starts with it.
const tabs = [...document.querySelectorAll<HTMLButtonElement>('.lp-tab[data-demo]')]
const cards = [...document.querySelectorAll<HTMLButtonElement>('#hero-switch [data-demo]')]
const full = document.getElementById('hero-full') as HTMLAnchorElement
const fullBase = full.getAttribute('href')!.split('?')[0]
// The Themes section's small window shows the demo on show, in the theme on show.
const preview = document.getElementById('theme-preview')!
let picked = DEMOS[0].id
let show: ((id: string) => void) | undefined
/** The theme the kit shows, once it's here; until then the pictures follow the computer's Light or Dark. */
let theme: string | undefined
function mark(id: string) {
	for (const card of cards) card.setAttribute('aria-pressed', String(card.dataset.demo === id))
	for (const tab of tabs) {
		const on = tab.dataset.demo === id
		tab.setAttribute('aria-selected', String(on))
		tab.tabIndex = on ? 0 : -1
		if (on) hero.setAttribute('aria-labelledby', tab.id)
	}
	// link-ok: the address is site.config.mjs's, and the id one of the page's own demos.
	full.href = `${fullBase}?demo=${encodeURIComponent(id)}`
	preview.dataset.demo = id
	thumb(preview, id, theme)
}
function pick(id: string) {
	mark(id)
	if (show) return show(id)
	// The still shows the first demo; for another, the frame stays blank until that one has drawn.
	picked = id
	hero.toggleAttribute('data-other', id !== DEMOS[0].id)
	void start()
}
for (const control of [...tabs, ...cards]) control.addEventListener('click', () => pick(control.dataset.demo!))
// The tabs are one tab stop; the arrow keys, Home and End move between them and show that demo.
tabs[0].parentElement!.addEventListener('keydown', (event) => {
	const at = tabs.indexOf(document.activeElement as HTMLButtonElement)
	const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key]
	if (at < 0 || to === undefined) return
	event.preventDefault()
	const tab = tabs[(to + tabs.length) % tabs.length]
	tab.focus()
	pick(tab.dataset.demo!)
})

// The hero's install command (only in a build with the packages on npm): copies it, and says so.
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
	let done: ReturnType<typeof setTimeout> | undefined
	button.addEventListener('click', async () => {
		try {
			await navigator.clipboard.writeText(button.dataset.copy!)
		} catch {
			return
		}
		const status = button.nextElementSibling!
		button.setAttribute('data-copied', '')
		status.textContent = 'Copied'
		clearTimeout(done)
		done = setTimeout(() => {
			button.removeAttribute('data-copied')
			status.textContent = ''
		}, 1500)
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
 * A demo's thumbnail in a theme. They exist for every offered theme (scripts/stills.mjs). With no
 * theme yet, the HTML's own pair: Dark for a dark computer, else Light.
 */
function thumb(picture: HTMLElement, demo: string, shown?: string) {
	const at = (t: string, x: number) => `./hero/thumb-${demo}-${t}${x > 1 ? '@2x' : ''}.webp`
	const set = (t: string) => `${at(t, 1)} 1x, ${at(t, 2)} 2x`
	for (const source of picture.querySelectorAll('source')) if (source.srcset !== set(shown ?? 'dark')) source.srcset = set(shown ?? 'dark')
	const img = picture.querySelector('img')!
	if (img.srcset === set(shown ?? 'light')) return
	img.srcset = set(shown ?? 'light')
	img.src = at(shown ?? 'light', 1)
}
/** Once the kit shows a theme, every card and the Themes section's window show that theme's pictures. */
function thumbsFor(shown: string) {
	// A theme the page doesn't offer (a demo's own picker lists more) gets its scheme's pictures.
	const offered = swatches.some((s) => s.dataset.theme === shown)
	theme = offered ? shown : document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light'
	for (const card of cards) thumb(card.querySelector('picture')!, card.dataset.demo!, theme)
	thumb(preview, preview.dataset.demo!, theme)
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
		// The tabs and cards follow the demo on show.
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
		// Names a narrow window hides (the tabs', the full demo link's) and the copy button's, as kit tooltips.
		const { nameTips } = await import('./page/tips')
		nameTips(hero.parentElement!.querySelector('.lp-chrome')!, [...tabs, full])
		const copy = document.querySelector<HTMLElement>('.lp-npm')
		if (copy) nameTips(copy, [copy.querySelector('button')!])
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
