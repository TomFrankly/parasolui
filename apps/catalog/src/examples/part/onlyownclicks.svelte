<!-- onlyOwnClicks: a list drawn over the button that opens it. It opens as the finger lifts, so the click the browser sends for that tap lands on a row; that click does nothing, and the next one picks. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { clickAway, onlyOwnClicks } from '@parasolui/ui/pointer'
	import Code from '../../example/Code.svelte'

	const roasts = ['Light', 'Medium', 'Dark']
	let roast = $state('Dark')
	let open = $state(false)
</script>

<div class="flex flex-col gap-3">
	<div class="relative flex h-32 max-w-sm flex-col items-start rounded-md border border-border p-3">
		<Button variant="outline" onpointerup={() => (open = true)} onclick={() => (open = true)}>Roast: {roast}</Button>
		{#if open}
			<div class="absolute start-3 top-3 flex flex-col rounded-md border border-border bg-popover p-1" role="group" aria-label="Roast" {@attach onlyOwnClicks} {@attach clickAway(() => (open = false))}>
				{#each roasts as name (name)}
					<Button variant="ghost" class="justify-start" aria-pressed={name === roast} onclick={() => ((roast = name), (open = false))}>{name}</Button>
				{/each}
			</div>
		{/if}
	</div>
	<p class="m-0 text-label text-muted-foreground">Press the button: the list opens under the finger and stays open, with nothing picked. Then pick a roast.</p>
	<Code
		code={`import { onlyOwnClicks } from '@parasolui/ui/pointer'

<div role="group" {@attach onlyOwnClicks}>…</div>`} />
</div>
