<script lang="ts" module>
	export const also = ['flourish:live-time']
</script>

<!--
  RelativeTime: times from a few seconds to a year ago, and whole days. Leave it open: "Just now"
  turns into "1 minute ago" on its own, the old words fading out under the new. Hover one for the
  exact date.
-->
<script lang="ts">
	import { RelativeTime } from '@parasolui/ui/value'

	const opened = Date.now()
	const MIN = 60_000
	const day = (offset: number) => {
		const d = new Date(opened + offset * 24 * 60 * MIN)
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
	}
	const moments = [
		{ name: 'Opened this page', value: opened - 20_000 },
		{ name: '50 seconds before', value: opened - 50_000 },
		{ name: '12 minutes before', value: opened - 12 * MIN },
		{ name: 'A day and an hour before', value: opened - 25 * 60 * MIN },
		{ name: 'Four days before', value: opened - 4 * 24 * 60 * MIN },
		{ name: 'Two months before', value: opened - 60 * 24 * 60 * MIN },
		{ name: 'In 3 hours', value: opened + 3 * 60 * MIN },
	]
	const days = [
		{ name: 'Today, as a day', value: day(0) },
		{ name: 'Yesterday, as a day', value: day(-1) },
		{ name: 'In 3 days, as a day', value: day(3) },
	]
</script>

<dl class="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-body">
	{#each [...moments, ...days] as m (m.name)}
		<dt class="text-muted-foreground">{m.name}</dt>
		<dd class="m-0"><RelativeTime value={m.value} /></dd>
	{/each}
</dl>
