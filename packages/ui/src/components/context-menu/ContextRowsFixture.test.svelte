<script lang="ts">
	import * as ContextMenu from './index.js'
	/** `drawn` counts: read each time a row's element is drawn. */
	let { n, seen }: { n: number; seen: { readonly drawn: string } } = $props()
</script>

<ContextMenu.Root>
	{#each { length: n } as _, i (i)}
		<ContextMenu.Trigger value={i}>
			{#snippet child({ props })}<div {...props} data-row={i} title={seen.drawn}></div>{/snippet}
		</ContextMenu.Trigger>
	{/each}
	<ContextMenu.Content><ContextMenu.Item>Open</ContextMenu.Item></ContextMenu.Content>
</ContextMenu.Root>
