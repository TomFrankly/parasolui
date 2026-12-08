<!-- The other value parts: CheckMark (shown, and as a button), RefChip (plain, opening, gone), LinkValue (one line, wrapping). -->
<script lang="ts" module>
	export const also = ['part:refchip', 'part:linkvalue']
</script>

<script lang="ts">
	import { CheckMark, LinkValue, RefChip } from '@parasolui/ui/value'

	let tested = $state(true)
	let opened = $state('')
	const url = 'https://www.example.com/specs/data-views/values-in-cards-and-rows'
</script>

<div class="flex flex-col gap-4 text-label">
	<div class="flex items-center gap-3">
		<span class="w-20 text-muted-foreground">CheckMark</span>
		<CheckMark checked label="Shipped" />
		<CheckMark checked={false} label="Reviewed" />
		<CheckMark checked={tested} label="Tested" ontoggle={() => (tested = !tested)} />
		<span class="text-muted-foreground">The last one toggles: {tested ? 'tested' : 'not tested'}</span>
	</div>
	<div class="flex items-center gap-3">
		<span class="w-20 text-muted-foreground">RefChip</span>
		<span class="flex gap-1">
			<RefChip label="Board" />
			<RefChip label="Undo" onopen={() => (opened = 'Undo')} />
			<RefChip label="part:old-grid" gone />
		</span>
		{#if opened}<span class="text-muted-foreground">Opened {opened}</span>{/if}
	</div>
	<div class="flex items-center gap-3">
		<span class="w-20 flex-none text-muted-foreground">LinkValue</span>
		<div class="w-48 min-w-0 rounded-md border border-border p-2"><LinkValue href={url} /></div>
		<div class="w-48 min-w-0 rounded-md border border-border p-2"><LinkValue href={url} wrap /></div>
	</div>
</div>
