<!--
  The landing page's icon cell: the kit's icon picker, open in place, and a folder that wears the
  icon and color picked in it. Fills its container. See README.md.
-->
<script lang="ts">
	import Cell from './Cell.svelte'
	import { contained } from './contain'
</script>

<div class="h-full w-full" {@attach contained(Cell)}></div>
