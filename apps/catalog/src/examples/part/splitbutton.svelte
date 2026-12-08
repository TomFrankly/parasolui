<!-- SplitButton: Download, with the other formats behind the chevron. Each variant and size, so the joint and the round ends can be checked side by side. -->
<script lang="ts">
	import { SplitButton } from '@parasolui/ui/split-button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	let saved = $state('')
	const save = (format: string) => (saved = format)
	const variants = ['default', 'secondary', 'outline', 'destructive'] as const
	const sizes = ['xs', 'sm', 'default', 'lg'] as const
</script>

{#snippet formats()}
	<DropdownMenu.Item onSelect={() => save('PNG')}><ParasolIcon name="lucide:image" />PNG</DropdownMenu.Item>
	<DropdownMenu.Item onSelect={() => save('SVG')}><ParasolIcon name="lucide:pen-tool" />SVG</DropdownMenu.Item>
	<DropdownMenu.Item onSelect={() => save('PDF')}><ParasolIcon name="lucide:file-text" />PDF</DropdownMenu.Item>
{/snippet}

<div class="flex flex-col gap-3">
	{#each variants as variant (variant)}
		<div class="flex flex-wrap items-center gap-3">
			{#each sizes as size (size)}
				<SplitButton {variant} {size} onclick={() => save('PNG')} menuLabel="Other formats" menu={formats} data-testid="split-{variant}-{size}">
					<ParasolIcon name={variant === 'destructive' ? 'lucide:trash-2' : 'lucide:download'} />{variant === 'destructive' ? 'Delete' : 'Download'}
				</SplitButton>
			{/each}
		</div>
	{/each}
	<p class="note" aria-live="polite">{saved ? `Saved as ${saved}.` : 'Nothing saved yet.'}</p>
</div>

<style>
	.note {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
