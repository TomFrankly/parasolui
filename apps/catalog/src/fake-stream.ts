/**
 * A stand-in for a model's stream in the chat examples: the text arrives in uneven bursts with
 * short gaps, the way a real one does, so ChatAnswer's even pacing shows. `stop()` ends it early.
 */
export function fakeStream(
	text: string,
	onchunk: (soFar: string) => void,
	ondone: () => void,
	{ delay = 500 }: { delay?: number } = {},
): { stop: () => void } {
	let at = 0
	let timer: ReturnType<typeof setTimeout> | undefined
	let stopped = false
	const next = () => {
		if (stopped) return
		at = Math.min(text.length, at + 20 + Math.floor(Math.random() * 70))
		onchunk(text.slice(0, at))
		if (at >= text.length) return ondone()
		timer = setTimeout(next, 90 + Math.random() * 320)
	}
	timer = setTimeout(next, delay)
	return {
		stop() {
			stopped = true
			clearTimeout(timer)
			ondone()
		},
	}
}

export const SAMPLE_ANSWER = `Svelte 5 replaces stores and \`$:\` with **runes**: small compiler signals you write as functions.

## The three you'll use most

1. \`$state\` makes a value reactive.
2. \`$derived\` computes from other state, and stays current.
3. \`$effect\` runs side effects after the DOM updates.

\`\`\`svelte
<script>
  let count = $state(0)
  const double = $derived(count * 2)
</script>
\`\`\`

| Rune | Replaces |
|:--|:--|
| \`$state\` | \`let\` at the top level |
| \`$derived\` | \`$: x = …\` |
| \`$props\` | \`export let\` |

> Effects are an escape hatch: reach for \`$derived\` first.

See the [Svelte docs](https://svelte.dev/docs/svelte/what-are-runes) for the rest.`
