<!-- CodeBlock: code with its language, highlighted in the theme's syntax colours, and a hover bar: Copy, Wrap/Unwrap lines, and Collapse/Expand when it's tall (rule 109). Expanded unless set collapsed. -->
<script lang="ts">
	import { CodeBlock } from '@parasolui/ui/code-block'

	const SHORT = `npx tsx debounce.ts --wait 300 --log "a long argument that runs past the edge of the block when lines aren't wrapped"`
	const LONG = `/**
 * A small undo history for any value: push changes, step back and forward,
 * and merge quick edits (typing) into one step so Undo feels natural.
 */
export type HistoryOptions = {
	/** Most steps kept; the oldest fall off first. */
	limit?: number
	/** Edits closer together than this (ms) merge into one step. */
	mergeWithin?: number
}

type Step<T> = { value: T; at: number; label?: string }

export class History<T> {
	#past: Step<T>[] = []
	#future: Step<T>[] = []
	#present: Step<T>
	readonly #limit: number
	readonly #mergeWithin: number

	constructor(initial: T, { limit = 100, mergeWithin = 400 }: HistoryOptions = {}) {
		this.#present = { value: initial, at: 0 }
		this.#limit = limit
		this.#mergeWithin = mergeWithin
	}

	get value(): T {
		return this.#present.value
	}

	get canUndo(): boolean {
		return this.#past.length > 0
	}

	get canRedo(): boolean {
		return this.#future.length > 0
	}

	/** Record a new value. A label names the step in an undo menu. */
	push(value: T, label?: string, now = Date.now()): void {
		if (Object.is(value, this.#present.value)) return
		const merge = label === this.#present.label && now - this.#present.at < this.#mergeWithin
		if (!merge) {
			this.#past.push(this.#present)
			if (this.#past.length > this.#limit) this.#past.shift()
		}
		this.#present = { value, at: now, label }
		this.#future = []
	}

	undo(): T {
		const step = this.#past.pop()
		if (step) {
			this.#future.push(this.#present)
			this.#present = step
		}
		return this.#present.value
	}

	redo(): T {
		const step = this.#future.pop()
		if (step) {
			this.#past.push(this.#present)
			this.#present = step
		}
		return this.#present.value
	}

	/** Labels of the steps Undo would walk back through, newest first. */
	labels(): string[] {
		return this.#past.map((step) => step.label ?? 'Edit').reverse()
	}
}

// Usage
const text = new History('', { mergeWithin: 600 })
text.push('H', 'Typing')
text.push('Hi', 'Typing') // merges with the step above
text.push('Hi!', 'Punctuation')
console.log(text.undo(), text.canRedo) // "Hi" true`
	const TS = `type Rune = '$state' | '$derived' | '$effect'

/** How many times each rune shows up in a component. */
export function countRunes(source: string): Map<Rune, number> {
	const counts = new Map<Rune, number>()
	for (const match of source.matchAll(/\\$(state|derived|effect)\\(/g)) {
		const rune = \`$\${match[1]}\` as Rune
		counts.set(rune, (counts.get(rune) ?? 0) + 1)
	}
	return counts // e.g. { '$state' => 2 }
}`
	const SVELTE = `<script lang="ts">
	let count = $state(0)
	const doubled = $derived(count * 2)
<\/script>

<button onclick={() => count++}>Clicked {count} times ({doubled})</button>

<style>
	button { color: var(--accent); }
<\/style>`
	let collapsed = $state(true)
</script>

<div class="flex max-w-xl flex-col gap-3">
	<CodeBlock code={TS} language="ts" />
	<CodeBlock code={SVELTE} language="svelte" />
	<CodeBlock code={SHORT} language="bash" />
	<CodeBlock code={LONG} language="ts" bind:collapsed />
	<p class="text-label text-muted-foreground">Grammars load the first time a language shows up. Lines are numbered (<code>lineNumbers</code>, on by default; a one-line block shows none), and the line under the pointer tints. Rest on a block for its bar. The last starts collapsed (<code>collapsed</code>); “Show all” or Expand opens it. In a chat leave blocks expanded.</p>
</div>
