<!-- StatusBadge and its tones (StatusTone): every tone with its dot's shape, then one job whose status you step through. -->
<script lang="ts" module>
	export const also = ['part:statustone', 'flourish:color-blind']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge, type StatusTone } from '@parasolui/ui/desktop'

	const TONES: { tone: StatusTone; label: string }[] = [
		{ tone: 'ok', label: 'Synced' },
		{ tone: 'warn', label: 'Out of date' },
		{ tone: 'error', label: 'Failed' },
		{ tone: 'info', label: 'Syncing' },
		{ tone: 'neutral', label: 'Draft' },
	]
	let step = $state(0)
	const now = $derived(TONES[step % TONES.length])
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5">
		{#each TONES as t (t.tone)}
			<code class="text-(length:--parasol-type-label) text-muted-foreground">{t.tone}</code>
			<div class="flex items-center gap-2">
				<StatusBadge tone={t.tone} label={t.label} />
				<StatusBadge tone={t.tone} label={t.label} dot={false} />
			</div>
		{/each}
	</div>
	<div class="flex items-center gap-3">
		<span class="text-(length:--parasol-type-body)">Backup</span>
		<StatusBadge tone={now.tone} label={now.label} />
		<Button size="sm" variant="outline" onclick={() => step++}>Next status</Button>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">The five tones, with and without the dot. Press Next status to step one badge through them.</p>
</div>
