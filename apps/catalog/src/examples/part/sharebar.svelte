<!-- ShareBar: parts of a whole in one thin bar. Point at a segment for its value. -->
<script lang="ts">
	import { ShareBar } from '@parasolui/ui/chart'
	import { devices } from '../chart-data'
</script>

<div class="flex max-w-md flex-col gap-6">
	<div class="flex flex-col gap-2"><span class="text-label text-muted-foreground">Devices</span><ShareBar parts={devices} /></div>
	<div class="flex flex-col gap-2">
		<span class="text-label text-muted-foreground">Storage, 64 GB</span>
		<ShareBar
			format={(v) => `${v} GB`}
			parts={[
				{ name: 'Photos', value: 21 },
				{ name: 'Video', value: 14 },
				{ name: 'Documents', value: 6 },
				{ name: 'Free', value: 23, color: 'var(--parasol-chart-track)' },
			]}
		/>
	</div>
</div>
