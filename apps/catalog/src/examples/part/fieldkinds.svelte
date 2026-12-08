<!--
  A shelf of library books with four of the app's own kinds of property, each stored as one of
  Parasol UI's types. `fieldKinds([...])` makes the registry and the source carries it.

  Status is stored as a choice. The kind gives it its name and icon in the menus, three options to
  start with, and a filter test of its own: Filter → Status → "is not done".

  Rating is stored as a number. Its cell draws stars and declines when there is no rating; its
  editor is the star picker, in the table (click a rating, or select it and press a digit), on a
  book's page, and for several books at once (select rows → Edit property → Rating). Its column
  offers no Sum.

  Due back is stored as a date. The kind's "is" test lists Today, Tomorrow and Yesterday before
  "Custom date": pick one in the Due back chip above the table.

  Renew is a button: its cell gets the row's id and adds two weeks to that book's Due back. Select
  a Renew value and press Enter, or press the button on a book's page.

  "+" at the end of the header, Insert and Type in a header's menu and Properties → New property
  all list Parasol UI's types and then Status, Rating and Due date. Rating's header menu has the app's
  own item, Clear every rating (ViewHost's `fieldMenu`).
-->
<script lang="ts">
	import { ViewHost, fieldKinds, type FieldMenuItem } from '@parasolui/views'
	import { makeView, TYPES, type Edit, type Field } from '@parasolui/views/core'
	import { books, FIELDS } from '../../example/kinds/books.svelte'
	import { dueKind } from '../../example/kinds/due'
	import RatingCell from '../../example/kinds/RatingCell.svelte'
	import RatingEditor from '../../example/kinds/RatingEditor.svelte'
	import RenewCell from '../../example/kinds/RenewCell.svelte'

	books.kinds = fieldKinds([
		{
			id: 'status',
			type: 'choice',
			label: 'Status',
			icon: 'lucide:loader-circle',
			addable: true,
			field: { options: [{ id: 'todo', label: 'Not started', hue: 'gray' }, { id: 'doing', label: 'In progress', hue: 'blue' }, { id: 'done', label: 'Done', hue: 'green' }] },
			// The choice type's tests, and one of its own: the last option is the finished one.
			def: { ops: [...TYPES.choice.ops, { id: 'open', label: 'is not done', test: (v, _a, f) => v !== f.options?.at(-1)?.id }] },
		},
		{
			id: 'rating',
			type: 'number',
			label: 'Rating',
			icon: 'lucide:star',
			addable: true,
			cell: RatingCell,
			editor: RatingEditor,
			// Stars don't add up: the column offers every calculation but Sum.
			summaries: (usual) => usual.filter((k) => k.id !== 'sum'),
		},
		dueKind,
		{ id: 'button', type: 'text', label: 'Button', icon: 'lucide:mouse-pointer-click', live: true, cell: RenewCell, field: { readOnly: true } },
	])

	const view = $state(makeView(FIELDS, { name: 'Books', quickFilters: [{ id: 'quick-due', field: 'due', op: 'is', value: null }] }))

	/** The app's own item in Rating's header menu. */
	const fieldMenu = (f: Field): FieldMenuItem[] =>
		f.kind === 'rating' ? [{ id: 'clear-ratings', label: 'Clear every rating', icon: 'lucide:eraser', run: () => books.write(books.rows.map((row): Edit => ({ row, field: f.id, value: null })), 'Clear every rating') }] : []
</script>

<div class="border-border h-[26rem] overflow-hidden rounded-lg border" data-testid="example-field-kinds">
	<ViewHost source={books} {view} {fieldMenu} paneId="example-field-kinds" />
</div>
