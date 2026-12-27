<!-- A long list of lines of different heights drawn with RowWindow, found in with FindBar: only the
     lines near the screen are in the page, so ⌘F would miss the rest. -->
<script lang="ts">
	import { tick } from 'svelte'
	import { RowWindow } from '@parasolui/ui/list'
	import { FindBar } from '@parasolui/ui/find-bar'
	import { Button } from '@parasolui/ui/button'
	import { formatCount } from '@parasolui/ui/text'

	const WORDS = 'the quick brown fox jumps over a lazy dog while seven bright owls watch from the old oak tree near the river'.split(' ')
	const lines = Array.from({ length: 2000 }, (_, i) => {
		const n = 4 + ((i * 7) % 23)
		return { key: `l${i}`, n: i + 1, text: Array.from({ length: n }, (_, j) => WORDS[(i * 3 + j * 5) % WORDS.length]).join(' ') }
	})

	let pinned = $state<string | null>(null)
	const win = new RowWindow(() => lines, (l) => (l.text.length > 60 ? 52 : 32), { pins: () => [pinned] })

	let finding = $state(false)
	let bar = $state<ReturnType<typeof FindBar> | null>(null)
	let list = $state<HTMLElement | null>(null)
	/** Shows the bar with the caret in its field. */
	async function openFind() {
		finding = true
		await tick()
		void bar?.focus()
	}
	/** Hides the bar and gives the list its focus back. */
	function closeFind() {
		finding = false
		matches = []
		pinned = null
		list?.focus()
	}
	let query = $state('')
	let matches = $state<number[]>([])
	let at = $state(-1)

	function onsearch(q: string, caseSensitive: boolean) {
		const want = caseSensitive ? q : q.toLowerCase()
		matches = q ? lines.flatMap((l, i) => ((caseSensitive ? l.text : l.text.toLowerCase()).includes(want) ? [i] : [])) : []
		at = matches.length ? 0 : -1
		show()
	}
	function onstep(dir: 1 | -1) {
		if (!matches.length) return
		at = (at + dir + matches.length) % matches.length
		show()
	}
	function show() {
		const l = lines[matches[at]]
		if (!l) return
		pinned = l.key
		void win.reveal(l.key, () => document.querySelector(`[data-line="${l.key}"]`))
	}
	let frame = $state<HTMLElement | null>(null)
	/** ⌘F with the focus in the list opens the find bar. */
	function onkeydown(e: KeyboardEvent) {
		if (!frame?.contains(document.activeElement)) return
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
			e.preventDefault()
			void openFind()
		}
	}
</script>

<svelte:window {onkeydown} />

<div class="frame" bind:this={frame}>
	<!-- The list takes focus (Tab, a click) so ⌘F in it opens the find bar. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="scroller h-64 parasol-focus-inset" role="list" aria-label="Lines" tabindex="0" bind:this={list} {@attach win.scroller}>
		<div {@attach win.body}>
			<div style:height="{win.range.top}px"></div>
			{#each win.visible as l (l.key)}
				<div class="line" class:current={matches[at] === l.n - 1} role="listitem" aria-setsize={lines.length} aria-posinset={l.n} data-line={l.key} {@attach win.measure(l.key)}>
					<span class="n w-12">{l.n}</span>{l.text}
				</div>
			{/each}
			<div style:height="{win.range.bottom}px"></div>
		</div>
	</div>
	{#if finding}
		<FindBar bind:this={bar} class="bar" bind:query total={matches.length} current={at + 1} {onsearch} {onstep} onclose={closeFind} />
	{:else}
		<Button size="sm" variant="secondary" class="open" onclick={openFind}>Find</Button>
	{/if}
</div>
<p class="readout">{win.visible.length} of {formatCount(lines.length)} lines are in the page. Click the list and press ⌘F, or Find.</p>

<style>
	.frame {
		position: relative;
	}
	.scroller {
		overflow-y: auto;
		overscroll-behavior-y: none;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.line {
		padding: var(--parasol-space-1) var(--parasol-space-3);
		font-size: var(--parasol-type-body);
	}
	.line.current {
		background: var(--accent);
	}
	.n {
		display: inline-block;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.frame :global(.bar) {
		position: absolute;
		top: var(--parasol-space-2);
		right: var(--parasol-space-4);
	}
	.frame :global(.open) {
		position: absolute;
		top: var(--parasol-space-2);
		right: var(--parasol-space-4);
	}
	.readout {
		margin-top: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
