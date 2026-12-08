<!-- The PictureGroup and PictureItem types: one group that uses each way an item can draw its picture. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { PictureBrowser, type PictureGroup, type PictureItem } from '@parasolui/ui/picture-browser'
	import Code from '../../example/Code.svelte'

	let look = $state('sage')

	const items: PictureItem[] = [
		{ id: 'sage', name: 'background: a colour', background: 'var(--parasol-hue-green-tint)' },
		{ id: 'dawn', name: 'background: a gradient', background: 'linear-gradient(135deg, var(--parasol-hue-amber), var(--parasol-hue-pink))' },
		{ id: 'drawn', name: 'picture: a snippet', background: 'var(--parasol-hue-blue-tint)', picture: drawn },
		{ id: 'off', name: 'disabled', background: 'var(--parasol-hue-gray-tint)', disabled: true },
	]
	const groups: PictureGroup[] = [{ label: 'One group', items }]

	const CODE = `import { PictureBrowser, type PictureGroup, type PictureItem } from '@parasolui/ui/picture-browser'

const items: PictureItem[] = [
	{ id: 'sage', name: 'Sage', background: 'var(--parasol-hue-green-tint)' },
	{ id: 'beach', name: 'Beach', image: beachUrl },
	// \`drawn\` is a {#snippet drawn(item)} in the markup
	{ id: 'drawn', name: 'Drawn', picture: drawn },
	{ id: 'oak', name: 'Oak', image: oakUrl, disabled: true },
]
// label is optional: leave it out for one unnamed group
const groups: PictureGroup[] = [{ label: 'Desks', items }]

<PictureBrowser label="Desk" {groups} selected={look} onSelect={(id) => (look = id)} />`
</script>

{#snippet drawn(item: PictureItem)}
	<span class="drawn"><ParasolIcon name="lucide:coffee" class="size-5" />{item.id}</span>
{/snippet}

<div class="flex flex-col gap-3">
	<Code code={CODE} />
	<div class="host w-fit">
		<PictureBrowser label="Item kinds" {groups} selected={look} onSelect={(id) => (look = id)} />
	</div>
	<p class="text-label text-muted-foreground">Each tile is named for the field that draws it. A snippet gets its item, here to print the id. `image` takes a URL and covers the picture.</p>
</div>

<style>
	.host {
		--parasol-picture-browser-bg: var(--popover);
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	.drawn {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--parasol-hue-blue-text);
	}
</style>
