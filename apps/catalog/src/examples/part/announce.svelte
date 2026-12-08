<!--
  announce: buttons that say something to a screen reader, and a log of what the two hidden
  live regions really held. The log watches the regions themselves, so the catalog's own
  announcements show up in it too.
-->
<script module lang="ts">
	export const also = ['flourish:live-region']
</script>

<script lang="ts">
	import { announce } from '@parasolui/ui/announce'
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge } from '@parasolui/ui/desktop'

	type Line = { id: number; kind: string; text: string; at: string }
	let log = $state<Line[]>([])
	let position = $state(3)
	let nextId = 0

	const watched = new Map<Element, MutationObserver>()
	/** Watch each region once it exists (the first announce of its kind makes it). */
	function watchRegions() {
		for (const region of document.querySelectorAll('[data-parasol-announcer]')) {
			if (watched.has(region)) continue
			const kind = region.getAttribute('data-parasol-announcer') ?? ''
			const observer = new MutationObserver(() => {
				const text = region.textContent ?? ''
				if (text) log = [{ id: nextId++, kind, text, at: new Date().toLocaleTimeString() }, ...log].slice(0, 5)
			})
			observer.observe(region, { childList: true, characterData: true, subtree: true })
			watched.set(region, observer)
		}
	}
	$effect(() => {
		watchRegions()
		return () => {
			for (const observer of watched.values()) observer.disconnect()
			watched.clear()
		}
	})

	function say(text: string, assertive = false) {
		announce(text, { assertive })
		watchRegions()
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => say(`Moved to position ${position++}`)}>Move the row down</Button>
		<Button size="sm" variant="secondary" onclick={() => say('12 results')}>Say “12 results”</Button>
		<Button size="sm" variant="outline" onclick={() => say('Couldn’t reach the server', true)}>Fail (assertive)</Button>
	</div>
	<div class="flex min-h-28 max-w-md flex-col gap-1 rounded-md bg-background p-2 text-label">
		{#each log as line (line.id)}
			<div class="grid grid-cols-[auto_5rem_1fr] items-center gap-3">
				<span class="text-muted-foreground tabular-nums">{line.at}</span>
				<StatusBadge tone={line.kind === 'assertive' ? 'error' : 'info'} label={line.kind} dot={false} />
				<span>{line.text}</span>
			</div>
		{:else}
			<span class="text-muted-foreground">Nothing has been announced since this example opened.</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Press a button. Nothing changes on screen except this log, which shows the text as it lands in the hidden live region. Press “12 results” twice: the same words are said twice, because the region is emptied first. Polite waits for a pause; assertive interrupts, so keep it for errors.</p>
</div>
