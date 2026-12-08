<!-- ScatterChart: each page by visits and conversion, dot size by revenue. Point at a dot, or focus the chart and press ← →. -->
<script lang="ts">
	import { ChartCard, ScatterChart } from '@parasolui/ui/chart'

	const blog = [
		{ x: 3720, y: 1.2, label: '/blog/notion-databases', size: 14 },
		{ x: 2140, y: 0.8, label: '/blog/study-planner', size: 6 },
		{ x: 1610, y: 1.6, label: '/blog/second-brain', size: 9 },
		{ x: 980, y: 0.5, label: '/blog/habit-tracker', size: 2 },
	]
	const product = [
		{ x: 6210, y: 5.8, label: '/pricing', size: 60 },
		{ x: 4980, y: 3.1, label: '/docs/getting-started', size: 24 },
		{ x: 12840, y: 2.4, label: '/', size: 48 },
		{ x: 1940, y: 4.2, label: '/changelog', size: 12 },
	]
</script>

<div class="max-w-2xl">
	<ChartCard title="Pages" description="Visits and conversion, last 30 days" legend={[{ name: 'Blog' }, { name: 'Product' }]}>
		<ScatterChart xLabel="Visits" yLabel="Conversion" yFormat="percent" series={[{ name: 'Blog', points: blog }, { name: 'Product', points: product }]} />
	</ChartCard>
</div>
