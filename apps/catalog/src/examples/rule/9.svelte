<!-- Rule 9: two filter fields. Type in each: one always shows its ×, the other only once there is text. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Input } from '@parasolui/ui/input'
	import Compare from '../../example/Compare.svelte'

	let a = $state('')
	let b = $state('')
</script>

{#snippet field(value: string, set: (v: string) => void, always: boolean)}
	<div class="field">
		<Input {value} oninput={(e) => set(e.currentTarget.value)} placeholder="Filter icons by name" aria-label="Filter icons by name" />
		{#if always || value}
			<span class="clear">
				<Button variant="ghost" size="icon-sm" aria-label="Clear the filter" {@attach shellTooltip('Clear the filter')} onclick={() => set('')}>
					<ParasolIcon name="lucide:x" class="size-4" />
				</Button>
			</span>
		{/if}
	</div>
{/snippet}

<Compare dontNote="The × is there while the field is empty. Press it: nothing happens." okNote="Type something and the × appears. Clear it and the × goes with the text.">
	{#snippet dont()}{@render field(a, (v) => (a = v), true)}{/snippet}
	{#snippet ok()}{@render field(b, (v) => (b = v), false)}{/snippet}
</Compare>

<style>
	.field {
		position: relative;
	}
	.clear {
		position: absolute;
		inset-block: 0;
		inset-inline-end: var(--parasol-space-0-5);
		display: flex;
		align-items: center;
	}
</style>
