<!--
  Rule 67: the same controls in Light and in a theme that changes shape. The heights under each
  scene are measured from the page: the theme repaints and reshapes, and no box changes size.
-->
<script lang="ts">
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { tick } from 'svelte'

	const PICKS: { value: Theme; label: string }[] = [
		{ value: 'neoBrutalLight', label: 'Neo-Brutal' },
		{ value: 'aquaLight', label: 'Aqua' },
		{ value: 'highContrastLight', label: 'High Contrast' },
	]
	let picked = $state<Theme>('neoBrutalLight')
	let on = $state(true)

	let base = $state<HTMLElement | null>(null)
	let themed = $state<HTMLElement | null>(null)
	type Box = { name: string; height: number }
	let sizes = $state<{ base: Box[]; themed: Box[] }>({ base: [], themed: [] })
	const measure = (scene: HTMLElement | null): Box[] =>
		scene ? [...scene.querySelectorAll<HTMLElement>('[data-box]'), scene].map((el) => ({ name: el.dataset.box ?? 'Scene', height: Math.round(el.getBoundingClientRect().height * 10) / 10 })) : []
	$effect(() => {
		void picked
		const read = () => (sizes = { base: measure(base), themed: measure(themed) })
		tick().then(read)
		const watch = new ResizeObserver(read)
		if (base) watch.observe(base)
		if (themed) watch.observe(themed)
		return () => watch.disconnect()
	})
	const moved = $derived(sizes.themed.filter((box, i) => box.height !== sizes.base[i]?.height).map((box) => box.name))
</script>

{#snippet scene(theme: Theme, boxes: Box[])}
	<figure class="side">
		<figcaption class="font-medium">{themeInfo[theme].label}</figcaption>
		<div class="scene {theme === 'light' ? 'light-mode' : `ui-lab-${theme}`}" style:color-scheme={themeInfo[theme].scheme} {@attach (node) => {
			if (theme === 'light') base = node
			else themed = node
		}}>
			<Input value="Untitled" aria-label="Name in {themeInfo[theme].label}" data-box="Field" />
			<div class="row" data-box="Row"><span>Sync this folder</span><Switch bind:checked={on} aria-label="Sync this folder in {themeInfo[theme].label}" /></div>
			<div class="line"><Button size="sm" data-box="Button">Save</Button><Button size="sm" variant="secondary">Cancel</Button></div>
		</div>
		<p class="read">{#each boxes as box, i (box.name)}{i ? ' · ' : ''}{box.name} {box.height}{/each}</p>
	</figure>
{/snippet}

<div class="top"><SegmentedControl bind:value={picked} label="Theme to compare" options={PICKS} /></div>

<div class="sides grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
	{@render scene('light', sizes.base)}
	{@render scene(picked, sizes.themed)}
</div>

<p class="caption leading-snug">
	Pick a theme. Colours, edges, corners and shadows change. The numbers are each box’s measured height:
	{#if !sizes.base.length}measuring.{:else if moved.length}{moved.join(', ')} differ from Light.{:else}every one matches Light.{/if}
</p>

<style>
	.top {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.sides {
		display: grid;
		gap: var(--parasol-space-3);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
		margin: 0;
	}
	figcaption {
		font-size: var(--parasol-type-label);
	}
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		color: var(--foreground);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		font-size: var(--parasol-type-body);
	}
	.line {
		display: flex;
		gap: var(--parasol-space-2);
		/* Room for a theme's hard shadow, which is painted outside the button. */
		padding-bottom: var(--parasol-space-1);
	}
	.read,
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		text-wrap: pretty;
	}
	.caption {
		margin-top: var(--parasol-space-3);
	}
</style>
