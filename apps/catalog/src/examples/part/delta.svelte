<!-- Delta: a change with an arrow for its direction. Green when it moved the good way: for errors and churn, `better="down"` makes a fall green. -->
<script lang="ts">
	import { Delta } from '@parasolui/ui/chart'
</script>

<div class="flex max-w-md flex-col gap-2">
	<div class="flex items-center gap-3"><span class="w-32 text-muted-foreground">Visitors</span><Delta value={8.4} /></div>
	<div class="flex items-center gap-3"><span class="w-32 text-muted-foreground">Revenue</span><Delta value={-2.1} /></div>
	<div class="flex items-center gap-3"><span class="w-32 text-muted-foreground">Error rate</span><Delta value={-12.5} better="down" /></div>
	<div class="flex items-center gap-3"><span class="w-32 text-muted-foreground">Churn</span><Delta value={1.3} better="down" /></div>
	<div class="flex items-center gap-3"><span class="w-32 text-muted-foreground">Bounce rate</span><Delta value={0} /></div>
</div>
