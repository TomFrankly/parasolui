<!-- The PageEditor example's `youtube` directive: what an app's own component gets, drawn plainly. -->
<script lang="ts">
	import type { DirectiveProps } from '@parasolui/editor'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Input } from '@parasolui/ui/input'

	let { label, attributes, readOnly, update }: DirectiveProps = $props()
	const start = $derived(attributes.find((a) => a.key === 'start')?.value)
</script>

<div class="flex items-center gap-3 rounded-lg border border-border px-3 py-2" data-testid="directive-youtube">
	<span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><ParasolIcon name="lucide:play" /></span>
	{#if label}
		<span class="font-medium">YouTube video</span>
		<span class="truncate text-label text-muted-foreground">{label}{start ? `, from ${start}s` : ''}</span>
	{:else}
		<Input class="flex-1" placeholder="Video ID" aria-label="Video ID" disabled={readOnly} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.value.trim() && update({ label: e.currentTarget.value.trim() })} />
	{/if}
</div>
