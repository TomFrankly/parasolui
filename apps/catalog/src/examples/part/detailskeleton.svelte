<!-- DetailSkeleton alone: the title is known, only the body is on its way. The loaded body has the layout the skeleton draws. -->
<script lang="ts">
	import { DetailFields, DetailSection, DetailSkeleton, Prose } from '@parasolui/ui/desktop'
	import { MeterList } from '@parasolui/ui/meter'
	import { Switch } from '@parasolui/ui/switch'

	let loading = $state(true)
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2"><Switch bind:checked={loading} />Loading</label>

	<div class="border-border h-72 overflow-y-auto rounded-lg border p-3" aria-busy={loading || undefined}>
		<h4 class="name font-semibold">Mocha</h4>
		{#if loading}
			<DetailSkeleton />
		{:else}
			<div class="mt-3">
				<Prose>A ceramic mug with a wide handle. It keeps a drink warm for about an hour, and it is happiest on a desk near a window.</Prose>
			</div>
			<DetailFields
				fields={[
					{ label: 'Holds', value: '350 ml' },
					{ label: 'Glaze', value: 'Matte brown' },
					{ label: 'Made in', value: 'Portugal' },
					{ label: 'Maker', value: 'Kiln & Co.' },
				]}
				title="Properties"
			/>
			<DetailSection title="Scores">
				<MeterList
					items={[
						{ key: 'warmth', label: 'Warmth', value: 82 },
						{ key: 'weight', label: 'Weight', value: 46 },
						{ key: 'grip', label: 'Grip', value: 71 },
						{ key: 'volume', label: 'Volume', value: 58 },
						{ key: 'polish', label: 'Polish', value: 33 },
						{ key: 'luck', label: 'Luck', value: 12 },
					]}
					graded
					label="Scores"
				/>
			</DetailSection>
		{/if}
	</div>

	<p class="text-label text-muted-foreground">Turn Loading off and on. The name shows at once. The skeleton has the lines, rows and bars the loaded body has, so nothing jumps.</p>
</div>

<style>
	.name {
		margin: 0;
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
</style>
