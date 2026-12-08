<script lang="ts" module>
	/** The panel inside and the typed-date reader are the picker's own parts. */
	export const also = ['part:datepanel', 'part:parsetypeddate']
</script>

<script lang="ts">
	import { DatePicker, formatDate } from '@parasolui/ui/date-picker'
	import { Label } from '@parasolui/ui/label'
	import { Switch } from '@parasolui/ui/switch'

	const uid = $props.id()
	let due = $state<string | null>('2026-11-26')
	let trip = $state<string | null>('2026-12-04')
	let back = $state<string | null>('2026-12-09')
	let endDate = $state(true)
	let from = $state<string | null>('2026-11-01')
	let to = $state<string | null>('2026-11-23')
	let reportEnd = $state(true)
	let expandable = $state(true)
</script>

<div class="flex flex-col items-start gap-4">
	<div class="flex flex-col items-start gap-1.5">
		<Label id="{uid}-due">Due date</Label>
		<DatePicker bind:value={due} label="Due date" aria-labelledby="{uid}-due" />
		<p class="text-label text-muted-foreground">Stored as {due ?? 'nothing'}. Type a date (“tom”, “next fri”, “in 3 weeks”, “Dec 3 3pm”) or use the arrows, PageUp / PageDown and Enter.</p>
	</div>
	<div class="flex flex-col items-start gap-1.5">
		<Label id="{uid}-trip">Trip</Label>
		<DatePicker bind:value={trip} bind:end={back} bind:endDate ranges min="2026-11-23" max="2027-06-30" label="Trip" aria-labelledby="{uid}-trip" />
		<p class="text-label text-muted-foreground">End date on: {formatDate(trip, 'en-US') || '—'} to {formatDate(back, 'en-US') || '—'}. Days outside Nov 23, 2026 to Jun 30, 2027 can’t be picked.</p>
	</div>
	<div class="flex flex-col items-start gap-1.5">
		<Label id="{uid}-report">Report period</Label>
		<DatePicker bind:value={from} bind:end={to} bind:endDate={reportEnd} ranges wide {expandable} label="Report period" aria-labelledby="{uid}-report" />
		<p class="text-label text-muted-foreground">The wide variant: two months, presets on the left. The others open with one month; Expand switches.</p>
	</div>
	<label class="flex items-center gap-2 text-label">
		<Switch bind:checked={expandable} data-testid="date-example-expandable" />
		Expand button on the wide one
	</label>
</div>
