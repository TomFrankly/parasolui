<!-- The Look lab's 16: an Off / Subtle / Full switch in the page's header, for the whole page and the demos. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { lab, TACTS } from '../lab.svelte'
</script>

<SegmentedControl bind:value={lab.tact} options={TACTS} label="Tactility" fit={false} />
