<!-- The switcher between the hero's demo apps. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { DEMOS } from './demos/registry'
	import { stage } from './stage.svelte'
</script>

<SegmentedControl value={stage.current} onchange={(id) => void stage.show(id)} options={DEMOS.map((d) => ({ value: d.id, label: d.name }))} label="Demo app" fit={false} />
