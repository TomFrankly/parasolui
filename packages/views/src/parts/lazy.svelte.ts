/**
 * Code that loads the first time it's wanted: a layout, the page's editor, the rich text field.
 * `current` is undefined until it has loaded, then the module's value, and reactive, so a
 * component draws `{#if x.current}<x.current … />{/if}` and follows when it arrives. `load()` fetches
 * it once (a failed fetch can be tried again); `preload()` starts it ahead (on a hover, say) and
 * reports a failure rather than throwing. `whenIdle(...)` preloads once the browser has nothing
 * else to do, so what a person opens next is usually in before they ask for it.
 */
export type Lazy<T> = {
	readonly current: T | undefined
	load: () => Promise<T>
	preload: () => void
}

export function lazy<T>(fetch: () => Promise<T>, name: string): Lazy<T> {
	let current = $state.raw<T>()
	let loading: Promise<T> | undefined
	const load = () =>
		(loading ??= fetch().then(
			(v) => (current = v),
			(err) => {
				loading = undefined
				throw err
			},
		))
	return {
		get current() {
			return current
		},
		load,
		preload: () => void load().catch((err) => console.error(`${name} didn't load`, err)),
	}
}

/** The longest an idle preload waits for the browser to be idle before it starts anyway. */
const IDLE_TIMEOUT_MS = 2000
/** Without requestIdleCallback (Safari): how long after the next frame a preload starts. */
const IDLE_FALLBACK_MS = 200

type IdleWindow = Window & { requestIdleCallback?: (run: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }

/** Preloads each of `later` once the browser is idle (after the first paint). Returns a cancel, for an effect's cleanup. */
export function whenIdle(...later: Lazy<unknown>[]): () => void {
	if (typeof window === 'undefined') return () => {}
	const w = window as IdleWindow
	const run = () => later.forEach((l) => l.preload())
	if (w.requestIdleCallback) {
		const id = w.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
		return () => w.cancelIdleCallback?.(id)
	}
	let timer = 0
	const frame = requestAnimationFrame(() => (timer = window.setTimeout(run, IDLE_FALLBACK_MS)))
	return () => (cancelAnimationFrame(frame), clearTimeout(timer))
}
