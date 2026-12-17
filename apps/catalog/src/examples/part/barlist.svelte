<!-- BarList: top pages, each row's bar as long as its views. The first list's rows are buttons; pick one. In a ChartCard the table button shows the rows as a table. -->
<script lang="ts">
	import { BarList, ChartCard } from '@parasolui/ui/chart'
	import { pages } from '../chart-data'

	let picked = $state('')
</script>

<div class="grid max-w-3xl gap-4 sm:grid-cols-2">
	<ChartCard title="Top pages" description={picked ? `Picked ${picked}` : 'Views, last 30 days'} rowHeader="Page">
		<BarList items={pages} onselect={(p) => (picked = p.name)} label="Top pages" />
	</ChartCard>
	<ChartCard title="Countries" description="Visitors" rowHeader="Country">
		<BarList
			color="var(--parasol-chart-2)"
			label="Countries"
			items={[
				{ name: 'United States', value: 11840 },
				{ name: 'United Kingdom', value: 4210 },
				{ name: 'Germany', value: 3010 },
				{ name: 'India', value: 2760 },
				{ name: 'Canada', value: 1980 },
			]}
		/>
	</ChartCard>
</div>
