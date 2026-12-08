/**
 * A component loaded the first time it's wanted (a dynamic import, its own chunk in a build), so
 * the window doesn't load every page up front. `current` is null until it's here, and asking for
 * it starts the load; `load()` starts it early (on hover or focus of the way there).
 */
export function lazy<T>(load: () => Promise<{ default: T }>) {
	let current = $state.raw<T | null>(null)
	let loading: Promise<T> | null = null
	const start = () =>
		(loading ??= load().then(
			(m) => (current = m.default),
			(error) => {
				loading = null
				throw error
			},
		))
	return {
		get current() {
			if (!current) void start().catch((error) => console.error(error))
			return current
		},
		/** What `current` is, without starting the load. */
		get peek() {
			return current
		},
		load: () => start().catch((error) => console.error(error)),
	}
}

/** Runs `run` once the window is idle (at most `timeout` ms from now), after what it's drawing now. */
export function whenIdle(run: () => void, timeout = 2000) {
	if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout })
	else setTimeout(run, 200)
}

/** Runs `run` once the main area shows a data view's rows (or after `timeout` ms without any). */
export function afterRows(run: () => void, timeout = 5000) {
	const until = performance.now() + timeout
	const check = () => (document.querySelector('[role="main"] [data-row-id]') || performance.now() > until ? run() : requestAnimationFrame(check))
	requestAnimationFrame(check)
}
