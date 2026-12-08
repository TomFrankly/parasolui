<!-- Legend: series keys in the series order (--parasol-chart-1…8). The last key here is a comparison line in ink. Inside a ChartCard each key also hides and shows its series. -->
<script lang="ts">
	import { Legend } from '@parasolui/ui/chart'
</script>

<div class="flex max-w-xl flex-col gap-4">
	<Legend items={[{ name: 'Organic' }, { name: 'Direct' }, { name: 'Referral' }, { name: 'Social' }, { name: 'Email' }, { name: 'Paid' }, { name: 'Partners' }, { name: 'Other' }]} />
	<Legend items={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]} />
</div>
