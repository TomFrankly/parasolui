<!--
  Sixty orders in a view with `loadLimit: 10`: the table shows ten, then Load more, which shows ten
  more each time it's pressed.

  Counts stay those of every row: the Count under Order says 60 and the Sum under Total adds all
  sixty, however many are loaded.

  Sort, filter, group or search and the view starts from its limit again.

  Grouped (the second view, `loadLimit: 3`): each group has its own Load more, which loads that
  group only, and each heading counts all the group's rows.

  A board (the third view) puts Load more at the foot of each column. A gallery, a calendar and a
  graph show every row.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'order', name: 'Order', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'new', label: 'New', hue: 'blue' }, { id: 'packed', label: 'Packed', hue: 'yellow' }, { id: 'sent', label: 'Sent', hue: 'green' }] },
		{ id: 'customer', name: 'Customer', type: 'text' },
		{ id: 'total', name: 'Total', type: 'number', unit: '$' },
	]
	const CUSTOMERS = ['Ana Ruiz', 'Tom Baker', 'Jun Sato', 'Mia Chen', 'Leo Novak', 'Ivy Park']
	const STATUS = ['new', 'packed', 'sent', 'sent', 'new', 'sent', 'packed']
	const rows = () => Array.from({ length: 60 }, (_, i) => ({ id: `o${i + 1}`, values: { order: `Order ${1001 + i}`, status: STATUS[i % STATUS.length], customer: CUSTOMERS[(i * 5) % CUSTOMERS.length], total: 20 + ((i * 37) % 180) } }))

	const source = new MemorySource(FIELDS, rows())
	const view = $state(makeView(FIELDS, { name: 'Orders', loadLimit: 10, summaries: { order: 'count', total: 'sum' } }))
	const grouped = $state(makeView(FIELDS, { name: 'By status', kind: 'list', loadLimit: 3, group: { field: 'status', collapsed: [] } }))
	const board = $state(makeView(FIELDS, { name: 'Board', kind: 'board', loadLimit: 3, group: { field: 'status', collapsed: [] } }))
</script>

<div class="flex flex-col gap-2">
	<div class="border-border h-[26rem] overflow-hidden rounded-lg border" data-testid="example-load-limit">
		<ViewHost {source} {view} paneId="example-load-limit" />
	</div>

	<h3 class="text-title mt-2 font-medium">Grouped: Load more under each group</h3>
	<div class="border-border h-[24rem] overflow-hidden rounded-lg border" data-testid="example-load-limit-grouped">
		<ViewHost {source} view={grouped} paneId="example-load-limit-grouped" />
	</div>

	<h3 class="text-title mt-2 font-medium">On a board: Load more at the foot of each column</h3>
	<div class="border-border h-[24rem] overflow-hidden rounded-lg border" data-testid="example-load-limit-board">
		<ViewHost {source} view={board} paneId="example-load-limit-board" />
	</div>
</div>
