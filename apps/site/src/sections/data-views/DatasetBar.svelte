<!--
  The Data views toolbar's start (ViewHost's `lead`): the Dataset menu, Load all rows and the row
  count (datasets.svelte.ts). `narrow` (a phone-sized box) keeps only the menu and a short count:
  Load all rows is for a computer, where hundreds of thousands of rows fit in memory.
-->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { OPTIONS, type Datasets } from './datasets.svelte'

	let { data, narrow = false }: { data: Datasets; narrow?: boolean } = $props()

	const now = $derived(OPTIONS.find((o) => o.value === data.id))
	const n = (x: number) => x.toLocaleString('en-US')
	const mb = (bytes: number) => `${Math.round(bytes / 1e6).toLocaleString('en-US')} MB`
	const count = $derived(
		data.failed
			? data.failed
			: data.loading != null
				? data.want
					? `Loading ${n(data.loading)} of ${n(data.want)} rows…`
					: 'Loading…'
				: data.rows < data.total
					? narrow
						? `${n(data.rows)} of ${n(data.total)}`
						: `${n(data.rows)} of ${n(data.total)} rows`
					: `${n(data.rows)} rows`,
	)
	const allTip = $derived.by(() => {
		if (!data.more) return 'All rows are shown'
		const bytes = data.id ? data.bytesOf(data.id) : 0
		return `Shows all ${n(data.total)} rows${bytes ? ` (${mb(bytes)} of data, uncompressed)` : ''}`
	})
</script>

<div class="dv-datasets">
	<Select.Root type="single" value={data.id ?? undefined} onValueChange={(v) => data.pick(v)}>
		<Select.Trigger size="sm" aria-label="Dataset" data-testid="dataset-select" {@attach shellTooltip('Dataset')}>
			{#if now}<ParasolIcon name={now.icon} />{now.label}{:else}Dataset{/if}
		</Select.Trigger>
		<Select.Content align="start">
			{#each OPTIONS as o (o.value)}
				<Select.Item value={o.value} label={o.label}>
					{#snippet children()}<ParasolIcon name={o.icon} /><span>{o.label}</span>{/snippet}
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	{#if !narrow}
		<label class="dv-all" data-disabled={!data.more || undefined} {@attach shellTooltip(allTip)}>
			<Checkbox checked={data.all} disabled={!data.more} onCheckedChange={(on) => data.setAll(on)} data-testid="load-all" />
			<span>Load all rows</span>
		</label>
	{/if}
	<span class="dv-count" role="status" data-failed={data.failed ? '' : undefined} data-testid="dataset-count">{count}</span>
</div>

<style>
	.dv-datasets {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		min-width: 0;
	}
	/* The menu keeps its name and arrow; the count gives way. */
	.dv-datasets > :global([data-slot='select-trigger']) {
		flex: none;
	}
	.dv-all {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
		white-space: nowrap;
		cursor: default;
	}
	.dv-all[data-disabled] {
		color: var(--muted-foreground);
	}
	.dv-count {
		min-width: 0;
		overflow: hidden;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* The smallest phones: no room for the whole count, and a cut number says the wrong one. */
	@container (max-width: 330px) {
		.dv-count:not([data-failed]) {
			display: none;
		}
	}
	.dv-count[data-failed] {
		color: var(--destructive-text, var(--destructive));
	}
</style>
