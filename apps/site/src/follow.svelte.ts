/** Runs `fn` again whenever the state it reads changes, outside any component. */
export function follow(fn: () => void) {
	return $effect.root(() => {
		$effect(fn)
	})
}
