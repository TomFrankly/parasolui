<script lang="ts" module>
	export const also = ['part:tips']
</script>

<!--
  Every one-time tip, with a switch that is on while it will show. The catalog's ⌘K shows its
  shortcut tip: run a command that has a shortcut from the palette (Show or hide the sidebar) and
  its keys show once in a toast. Turn the switch back on here (or in Settings › Tips) to see it
  again.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { TipList } from '@parasolui/ui/desktop'
	import { tips, ui } from '../../ui.svelte'
</script>

<div class="flex max-w-xl flex-col gap-3">
	<TipList {tips} />
	<div><Button size="sm" variant="secondary" onclick={() => (ui.palette = true)}>Open the palette</Button></div>
</div>
