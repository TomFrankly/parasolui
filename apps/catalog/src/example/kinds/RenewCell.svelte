<!--
  The Button kind's cell: a button that acts on its row, which the cell is given by id. In a table
  (`grid`) the cell around it takes the keyboard, so the button is out of the Tab order and marked
  `data-cell-press`: Enter or Space on the selected value presses it. On a row's page it is a Tab
  stop like any button. Its own press doesn't also select or open the row.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import type { FieldCellProps } from '@parasolui/views'
	import { renew } from './books.svelte'

	let { field, row, grid = false }: FieldCellProps = $props()
</script>

<Button
	variant="outline"
	size="xs"
	data-cell-press
	tabindex={grid ? -1 : undefined}
	onpointerdown={(e: PointerEvent) => e.stopPropagation()}
	ondblclick={(e: MouseEvent) => e.stopPropagation()}
	onclick={(e: MouseEvent) => {
		e.stopPropagation()
		if (row) renew(row)
	}}
	data-testid="renew-cell">{field.name}</Button
>
