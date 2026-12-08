<script lang="ts">
	import { Calendar } from '@parasolui/ui/calendar'
	import { Label } from '@parasolui/ui/label'
	import { DateFormatter, getLocalTimeZone, isWeekend, today, type DateValue } from '@internationalized/date'

	const uid = $props.id()
	const zone = getLocalTimeZone()
	const first = today(zone)
	let due = $state<DateValue | undefined>(first.add({ days: 3 }))
	const long = new DateFormatter('en-US', { dateStyle: 'full' })
</script>

<div class="flex flex-col items-start gap-2">
	<Label id="{uid}-due">Due date</Label>
	<Calendar
		type="single"
		bind:value={due}
		minValue={first}
		isDateUnavailable={(date) => isWeekend(date, 'en-US')}
		aria-labelledby="{uid}-due"
		class="rounded-lg"
	/>
	<p class="text-label text-muted-foreground">
		Due: {due ? long.format(due.toDate(zone)) : 'no date'}. Click a day, or move with the arrow keys and press Enter. Days before today are disabled and weekends can’t be picked.
	</p>
</div>
