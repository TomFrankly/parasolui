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
let picked = DEMOS[0].id
let show: ((id: string) => void) | undefined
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
	const on = tabs.find((t) => t.dataset.demo === id)
	if (on) slideTo(on, true)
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

/**
 * The chosen tab's fill, as the kit's PaneTabs draws it (its `sliding-tabs` motion): one pill laid
 * over the old tab and the new, its edges moved from one to the other by a clip-path, so it
 * stretches out of the edge they share. It eases on the kit's spring once the kit is here, and
 * jumps under reduced motion. Resizes (a narrow window shows icons only) place it without motion.
 */
const tablist = tabs[0].parentElement!
const pill = document.createElement('span')
pill.className = 'lp-tab-pill'
pill.setAttribute('aria-hidden', 'true')
tablist.prepend(pill)
tablist.setAttribute('data-pill', '')
const still = matchMedia('(prefers-reduced-motion: reduce)')
/** A CSS time in ms: the kit's stylesheet writes "424ms" in development and ".424s" once minified. */
function ms(time: string, fallback: number) {
	const n = parseFloat(time)
	if (!Number.isFinite(n)) return fallback
	return /ms\s*$/.test(time) ? n : n * 1000
}
let pillOn: HTMLElement | undefined
function slideTo(tab: HTMLElement, animate: boolean) {
	const from = pillOn
	// Already there or on its way (the tabs are marked again as the demo arrives).
	if (animate && from === tab) return
	pillOn = tab
	for (const a of pill.getAnimations()) a.cancel()
	const box = (t: HTMLElement) => ({ x: t.offsetLeft, w: t.offsetWidth })
	const to = box(tab)
	const place = (left: number, width: number) => {
		pill.style.left = `${left}px`
		pill.style.width = `${width}px`
	}
	if (!animate || !from || still.matches) return place(to.x, to.w)
	const was = box(from)
	const left = Math.min(was.x, to.x)
	const right = Math.max(was.x + was.w, to.x + to.w)
	place(left, right - left)
	const root = getComputedStyle(document.documentElement)
	const radius = getComputedStyle(pill).borderRadius
	const clip = (b: { x: number; w: number }) => `inset(0 ${right - b.x - b.w}px 0 ${b.x - left}px round ${radius})`
	const run = pill.animate([{ clipPath: clip(was) }, { clipPath: clip(to) }], {
		duration: ms(root.getPropertyValue('--parasol-spring-snappy-duration'), 200),
		easing: root.getPropertyValue('--parasol-spring-snappy').trim() || 'ease-out',
		fill: 'forwards',
	})
	run.onfinish = () => {
		place(to.x, to.w)
		run.cancel()
	}
}
slideTo(tabs.find((t) => t.ariaSelected === 'true') ?? tabs[0], false)
new ResizeObserver(() => pillOn && slideTo(pillOn, false)).observe(tablist)
for (const tab of tabs) new ResizeObserver(() => pillOn && slideTo(pillOn, false)).observe(tab)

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

/**
 * The Themes section's list: a listbox, one tab stop, where moving picks (as a settings list does).
 * Arrows, Home and End move; typing a name's first letters jumps to it. Until the kit is here, a
 * pick starts it and then applies.
 */
const themeList = document.querySelector<HTMLElement>('.lp-theme-list')!
const options = [...themeList.querySelectorAll<HTMLElement>('[role=option]')]
let setTheme: ((id: string) => void) | undefined
/** Marks the theme on show, and keeps its row in the list's view without moving the page. */
function markTheme(id: string) {
	let row: HTMLElement | undefined
	for (const o of options) {
		const on = o.dataset.theme === id
		o.setAttribute('aria-selected', String(on))
		o.tabIndex = on ? 0 : -1
		if (on) row = o
	}
	if (!row) return
	const top = row.offsetTop
	const pad = row.offsetHeight
	if (top - pad < themeList.scrollTop) themeList.scrollTop = Math.max(0, top - pad)
	else if (top + 2 * pad > themeList.scrollTop + themeList.clientHeight) themeList.scrollTop = top + 2 * pad - themeList.clientHeight
}
function pickTheme(row: HTMLElement) {
	const id = row.dataset.theme!
	markTheme(id)
	row.focus({ preventScroll: true })
	if (setTheme) return setTheme(id)
	void start().then(() => setTheme?.(id))
}
markTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
themeList.addEventListener('click', (e) => {
	const row = (e.target as Element).closest<HTMLElement>('[role=option]')
	if (row) pickTheme(row)
})
let typed = ''
let typedAt = 0
themeList.addEventListener('keydown', (e) => {
	const at = options.findIndex((o) => o.tabIndex === 0)
	let to = -1
	if (e.key === 'ArrowDown') to = Math.min(options.length - 1, at + 1)
	else if (e.key === 'ArrowUp') to = Math.max(0, at - 1)
	else if (e.key === 'Home') to = 0
	else if (e.key === 'End') to = options.length - 1
	else if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
		typed = e.timeStamp - typedAt > 600 ? e.key.toLowerCase() : typed + e.key.toLowerCase()
		typedAt = e.timeStamp
		const name = (o: HTMLElement) => o.textContent!.trim().toLowerCase()
		// One letter, or the same letter again, steps through the names it starts; more letters match from the row on show.
		const same = [...typed].every((c) => c === typed[0])
		const find = same ? typed[0] : typed
		const from = same ? at + 1 : at
		const order = [...options.slice(from), ...options.slice(0, from)]
		const hit = order.find((o) => name(o).startsWith(find))
		if (hit) to = options.indexOf(hit)
	} else return
	e.preventDefault()
	if (to >= 0 && to !== at) pickTheme(options[to])
})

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
 * A demo's thumbnail in a theme: there's a Light and a Dark one (scripts/stills.mjs), and a theme
 * shows the one for its scheme. With no theme yet, the HTML's own pair: Dark for a dark computer,
 * else Light.
 */
function thumb(picture: HTMLElement, demo: string, scheme?: string) {
	const at = (t: string, x: number) => `./hero/thumb-${demo}-${t}${x > 1 ? '@2x' : ''}.webp`
	const set = (t: string) => `${at(t, 1)} 1x, ${at(t, 2)} 2x`
	for (const source of picture.querySelectorAll('source:not([data-wait])')) if ((source as HTMLSourceElement).srcset !== set(scheme ?? 'dark')) (source as HTMLSourceElement).srcset = set(scheme ?? 'dark')
	const img = picture.querySelector('img')!
	if (img.srcset === set(scheme ?? 'light')) return
	img.srcset = set(scheme ?? 'light')
	img.src = at(scheme ?? 'light', 1)
}
/** Once the kit shows a theme, every card shows the pictures for its scheme. */
function thumbsFor(shown: string) {
	// A theme the page doesn't offer (a demo's own picker lists more) goes by the page's dark mode.
	const scheme = options.find((o) => o.dataset.theme === shown)?.dataset.scheme ?? (document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light')
	for (const card of cards) {
		// A new demo's card has no thumbnails until scripts/stills.mjs takes them.
		const picture = card.querySelector('picture')
		if (picture) thumb(picture, card.dataset.demo!, scheme)
	}
}
/*
 * The cards a sideways row (a narrow window) starts with out of sight carry an empty picture for
 * those widths (vite.config.ts): each gets its thumbnail as it comes within 100px of the window.
 */
const waiting = new IntersectionObserver(
	(entries) => {
		for (const entry of entries) {
			if (!entry.isIntersecting) continue
			waiting.unobserve(entry.target)
			entry.target.querySelector('source[data-wait]')?.remove()
		}
	},
	// css-size-in-js-ok: how near a card comes before its picture loads, an observer setting.
	{ rootMargin: '600px 100px' },
)
for (const card of cards) if (card.querySelector('source[data-wait]')) waiting.observe(card)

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
		// The themes list and the thumbnails follow the theme on screen, whoever picked it.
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
		// The dev server's menu (markup mode and the like). `import.meta.env.DEV` is false in a build, which drops it whole.
		if (import.meta.env.DEV) {
			const { default: DevMenu } = await import('./page/DevMenu.svelte')
			mount(DevMenu, { target: document.body })
		}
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
