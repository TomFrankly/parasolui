/**
 * Code that loads the first time it's wanted: a layout, the page's editor, the rich text field.
 * `current` is undefined until it has loaded, then the module's value, and reactive, so a
 * component draws `{#if x.current}<x.current … />{/if}` and follows when it arrives. `load()` fetches
 * it once (a failed fetch can be tried again); `preload()` starts it ahead (on a hover, say) and
 * reports a failure rather than throwing.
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
