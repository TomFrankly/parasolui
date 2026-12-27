<script lang="ts">
	import * as Popover from './index'
	let { title = false, label, field, ...content }: { title?: boolean; label?: string; field?: string; trapFocus?: boolean; sheet?: boolean } = $props()
</script>

<Popover.Root open>
	<Popover.Trigger>Filter</Popover.Trigger>
	<Popover.Content aria-label={label} {...content}>
		{#if title}<Popover.Title>Sort by</Popover.Title>{/if}
		{#if field}<input type={field} aria-label="Field" />{/if}
		<button>Name</button>
	</Popover.Content>
</Popover.Root>
