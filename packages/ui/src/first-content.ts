/**
 * The app's first content: what the person came for (a view's rows), drawn. Code the page may want
 * next (a menu's body, the theme picker) loads once it has drawn and the browser is idle, so it's
 * in before anyone can reach for it, without slowing what they came for.
 *
 *   $effect(() => whenFirstContent(() => code.preload()))   // returns its cancel
 *   $effect(() => holdFirstContent())                       // while a part draws the first content
 *
 * A part that draws the first content (@parasolui/views' layouts and their skeleton) holds it while
 * it's on its way and lets go once it has drawn. With nothing held (an app without views) the first
 * content is the page itself: what waits runs once the page has loaded and the browser is idle. A
 * hold lasts at most HOLD_MAX_MS, so a view that never draws doesn't keep the rest from loading.
 */

/** The longest a part holds the first content before what waits for it runs anyway (ms). */
export const HOLD_MAX_MS = 10_000
/** The longest what waits for the first content waits for the browser to be idle (ms). */
const IDLE_TIMEOUT_MS = 1000

type IdleWindow = Window & { requestIdleCallback?: (run: () => void, o?: { timeout: number }) => number }

let holds = 0
let pending = false
const waiting = new Set<() => void>()

/** Runs `task` once the app's first content has drawn and the browser is idle (soon, if that was long ago). Returns a cancel, for an effect's cleanup. */
export function whenFirstContent(task: () => void): () => void {
	if (typeof window === 'undefined') return () => {}
	waiting.add(task)
	schedule()
	return () => void waiting.delete(task)
}

/** The first content is on its way: what waits for it waits until the returned release (or HOLD_MAX_MS). */
export function holdFirstContent(): () => void {
	if (typeof window === 'undefined') return () => {}
	holds++
	let held = true
	const release = () => {
		if (!held) return
		held = false
		clearTimeout(cap)
		holds--
		schedule()
	}
	const cap = setTimeout(release, HOLD_MAX_MS)
	return release
}

/** After the page's load, a frame (the content painted) and an idle moment, what's waiting runs, unless something holds the first content by then. */
function schedule() {
	if (pending || holds || !waiting.size) return
	pending = true
	const run = () => {
		pending = false
		if (holds) return
		const tasks = [...waiting]
		waiting.clear()
		for (const task of tasks) task()
	}
	const idle = () => {
		const w = window as IdleWindow
		if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
		else setTimeout(run, 1)
	}
	const frame = () => requestAnimationFrame(idle)
	if (document.readyState === 'complete') frame()
	else addEventListener('load', frame, { once: true })
}
