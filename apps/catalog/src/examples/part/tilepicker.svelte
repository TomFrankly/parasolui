<!-- TilePicker: a setting whose options are looks. The trigger shows the current look; open it to search and pick by picture (↑ ↓ ← →, Enter). It stays open to compare; Escape closes. Gold is locked. -->
<script lang="ts">
	import { TilePicker } from '@parasolui/ui/tile-picker'
	import type { Hue } from '@parasolui/tokens/hues'

	type Look = { id: string; name: string; hue: Hue; rings: number; pro?: boolean }
	const groups: { id: string; label: string; items: Look[] }[] = [
		{
			id: 'vinyl',
			label: 'Vinyl',
			items: [
				{ id: 'black', name: 'Black', hue: 'gray', rings: 3 },
				{ id: 'splatter', name: 'Splatter', hue: 'rose', rings: 2 },
				{ id: 'clear', name: 'Clear', hue: 'teal', rings: 1 },
			],
		},
		{
			id: 'shellac',
			label: 'Shellac',
			items: [
				{ id: 'brown', name: 'Brown', hue: 'orange', rings: 4 },
				{ id: 'gold', name: 'Gold', hue: 'amber', rings: 2, pro: true },
			],
		},
	]
	let look = $state('splatter')
	let note = $state('')
</script>

<div class="flex flex-col items-start gap-2">
	<TilePicker label="Record look" noun={['look', 'looks']} {groups} value={look} key={(l) => l.id} name={(l) => l.name} locked={(l) => !!l.pro} onlocked={(l) => (note = `${l.name} comes with Pro`)} onpick={(l) => ((look = l.id), (note = ''))}>
		{#snippet preview(l)}
			<span class="flex h-14 items-center justify-center rounded-md" style:background="var(--parasol-hue-{l.hue}-tint)">
				<span class="record size-10 rounded-full" style:--disc="var(--parasol-hue-{l.hue})" style:--ring="calc(var(--parasol-space-5) / {l.rings})"></span>
			</span>
		{/snippet}
		{#snippet footer()}{note || 'Locked looks come with Pro.'}{/snippet}
	</TilePicker>
	<p class="m-0 text-label text-muted-foreground">Look: {look}</p>
</div>

<style>
	/* A record's grooves: rings of the disc's hue and a paler one, `--ring` wide. */
	.record {
		display: block;
		background: repeating-radial-gradient(circle, var(--disc) 0 var(--ring), color-mix(in oklab, var(--disc), var(--background) 40%) var(--ring) calc(2 * var(--ring)));
	}
</style>
