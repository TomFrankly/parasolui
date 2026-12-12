<!--
  The landing page's formula cell: the kit's real formula editor over a book's properties, with
  example formulas to load. Fills its container. See README.md.
-->
<script lang="ts">
	import Cell from './Cell.svelte'
	import { contained } from './contain'
</script>

<div class="h-full w-full" {@attach contained(Cell)}></div>
