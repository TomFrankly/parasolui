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
