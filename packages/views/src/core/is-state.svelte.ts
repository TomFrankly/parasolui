/**
 * Whether an object is Svelte state (a `$state` proxy). Rows an app gives a source as plain objects
 * never change under it, so what's worked out from them is kept; the app's own state can change at any
 * time, so nothing is.
 */

/** What Svelte asks an object by, to tell its own: `$state` leaves one that has it as it is. False on the server, where there is no state and nothing asks. */
function marked(): PropertyKey | false {
	let key: PropertyKey | false = false
	const asked = $state(new Proxy({}, { has: (_, k) => ((key ||= k), true) }))
	return asked && key
}
let mark: PropertyKey | false | undefined

export const isState = (v: unknown): boolean => typeof v === 'object' && v !== null && (mark ??= marked()) !== false && mark in v
