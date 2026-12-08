<!-- PictureBrowser in a menu-like box with no padding: groups of CSS backgrounds, one drawn by a `picture` snippet, one disabled. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { PictureBrowser, type PictureGroup } from '@parasolui/ui/picture-browser'

	let desk = $state('sage')
	let name = $state('Sage')

	const groups: PictureGroup[] = [
		{
			label: 'Colors',
			items: [
				{ id: 'sage', name: 'Sage', background: 'var(--parasol-hue-green-tint)' },
				{ id: 'sky', name: 'Sky', background: 'var(--parasol-hue-sky-tint)' },
				{ id: 'rose', name: 'Rose', background: 'var(--parasol-hue-rose-tint)' },
				{ id: 'slate', name: 'Slate', background: 'var(--parasol-hue-slate)' },
			],
		},
		{
			label: 'Gradients',
			items: [
				{ id: 'dawn', name: 'Dawn', background: 'linear-gradient(135deg, var(--parasol-hue-amber), var(--parasol-hue-pink))' },
				{ id: 'lagoon', name: 'Lagoon', background: 'linear-gradient(135deg, var(--parasol-hue-teal), var(--parasol-hue-blue))' },
				{ id: 'dusk', name: 'Dusk', background: 'linear-gradient(135deg, var(--parasol-hue-indigo), var(--parasol-hue-purple))' },
				{ id: 'meadow', name: 'Meadow', background: 'linear-gradient(135deg, var(--parasol-hue-lime), var(--parasol-hue-teal))' },
			],
		},
		{
			label: 'Desks',
			items: [
				{ id: 'ruled', name: 'Ruled paper', background: 'var(--card)', picture: ruled },
				{ id: 'none', name: 'No background', picture: none },
				{ id: 'oak', name: 'Oak (not installed)', background: 'var(--parasol-hue-brown-tint)', disabled: true },
			],
		},
	]
</script>

{#snippet ruled()}
	<span class="lines"></span>
{/snippet}

{#snippet none()}
	<span class="empty"><ParasolIcon name="lucide:image-off" class="size-5" /></span>
{/snippet}

<div class="flex flex-col gap-3">
	<div class="host h-64 w-fit">
		<PictureBrowser
			label="Paper Background"
			{groups}
			selected={desk}
			onSelect={(id, item) => {
				desk = id
				name = item.name
			}}
		/>
	</div>
	<p class="text-label text-muted-foreground">Chosen: {name}. Click a picture, or Tab into the grid and use the arrow keys, then Enter. Scroll and watch the fades at the edges.</p>
</div>

<style>
	.host {
		--parasol-picture-browser-bg: var(--popover);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	.lines {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(to bottom, transparent 0 var(--parasol-space-1-5), var(--parasol-hue-sky) var(--parasol-space-1-5) calc(var(--parasol-space-1-5) + var(--parasol-space-0-5) / 2));
	}
	.empty {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--subtle-foreground);
	}
</style>
