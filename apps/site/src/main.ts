/**
 * The landing page's script. The page's text and layout are plain HTML and CSS; this only brings
 * the hero's demo apps in after the first paint. Until the first one has drawn, the frame shows a
 * still picture of it in the same box, so nothing moves when the live app takes over.
 */
import { DEMOS } from './demos/registry'

const hero = document.getElementById('hero')!

async function start() {
	const [{ mount }, { stage }, { default: DemoFrame }, { default: DemoSwitcher }] = await Promise.all([
		import('svelte'),
		import('./stage.svelte'),
		import('./DemoFrame.svelte'),
		import('./DemoSwitcher.svelte'),
		import('./kit.css'),
	])
	const title = document.getElementById('hero-title')!
	await stage.show(DEMOS[0].id)
	mount(DemoFrame, { target: document.getElementById('hero-app')!, props: { onready: () => hero.setAttribute('data-live', '') } })
	mount(DemoSwitcher, { target: document.getElementById('hero-switch')! })
	// The window's title names the demo it shows.
	const { follow } = await import('./follow.svelte')
	follow(() => (title.textContent = stage.demo?.name ?? ''))
}

// After the first paint, and off the critical path: the text is readable before any of this runs.
const idle = (run: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200))
requestAnimationFrame(() => idle(() => void start()))
