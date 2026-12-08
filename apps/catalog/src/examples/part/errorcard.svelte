<!--
  ErrorCard over a pretend load that fails until "Let it work" is on: it counts down and tries on
  its own (2 s, then 4 s, 8 s …), Retry now tries at once, Copy details copies the message with its
  error ID. When a try works the card goes and the list shows.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ErrorCard } from '@parasolui/ui/error-card'
	import { Switch } from '@parasolui/ui/switch'

	let works = $state(false)
	let loaded = $state(false)
	let run = $state(0)

	const load = () =>
		new Promise<void>((resolve, reject) => setTimeout(() => (works ? resolve() : reject(new Error('The server took too long to answer (pretend).'))), 500))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4 text-label">
		<label class="flex items-center gap-2"><Switch bind:checked={works} aria-label="Let it work" />Let it work</label>
		<Button
			variant="outline"
			size="sm"
			onclick={() => {
				loaded = false
				run += 1
			}}>Start again</Button
		>
	</div>
	<div class="flex min-h-36 flex-col rounded-lg border border-border bg-background p-3">
		{#if loaded}
			<ul class="m-0 flex list-none flex-col gap-1 p-0 text-body">
				<li>Daily notes</li>
				<li>Reading list</li>
				<li>Meeting capture</li>
			</ul>
		{:else}
			{#key run}
				<ErrorCard title="Couldn’t load your flows" description="Your flows are safe. This only failed to show them." error={new Error('Request timed out after 30 s')} retry={load} onrecover={() => (loaded = true)} />
			{/key}
		{/if}
	</div>
</div>
