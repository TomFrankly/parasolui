<!-- DetailFields: the copy button on a value (on hover or focus, Notion's), text values, a slug shown as words, a missing value, a `value` snippet that draws one field as a tag, a data view's typed values drawn by the views' CellValue (as the table draws them), a list edited in place (a text value typed in a kit Input, a live Switch, a link with Edit beside it), and a narrow list whose values stack under their labels, lined up with the icons. -->
<script lang="ts">
	import { DetailFields, type DetailField } from '@parasolui/ui/desktop'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { Tag } from '@parasolui/ui/tag'
	import { CellValue, fieldIcon } from '@parasolui/views'
	import { copyValueText, isEmpty, type Field, type Value } from '@parasolui/views/core'

	let words = $state(true)
	let copies = $state(true)
	const fields = $derived<DetailField[]>([
		{ label: 'Owner', value: 'Mocha' },
		{ label: 'Kind', value: 'special-attack', slug: words },
		{ label: 'Status', value: 'In review', key: 'status' },
		{ label: 'Due' },
	])

	// A data view's fields and one row's values, drawn by CellValue exactly as the table draws them.
	const typed: { field: Field; value: Value }[] = [
		{ field: { id: 'caught', name: 'Caught', type: 'date' }, value: new Date(2026, 10, 12, 15, 45).toISOString() },
		{ field: { id: 'born', name: 'Hatched', type: 'date' }, value: '2026-03-04' },
		{ field: { id: 'stage', name: 'Stage', type: 'choice', options: [{ id: 'basic', label: 'Basic', hue: 'green' }] }, value: 'basic' },
		{ field: { id: 'types', name: 'Types', type: 'multi', options: [{ id: 'grass', label: 'Grass', hue: 'green' }, { id: 'poison', label: 'Poison', hue: 'purple' }] }, value: ['grass', 'poison'] },
		{ field: { id: 'weight', name: 'Weight', type: 'number', unit: 'kg' }, value: 1290.5 },
		{ field: { id: 'notes', name: 'Notes', type: 'text' }, value: null },
	]
	// The row keeps its value as `data`: DetailFields' own `value` is plain text.
	// `copy`: what its copy button copies, the value as it reads ("1,290.5 kg", "Grass, Poison").
	const typedRows = typed.map(({ field, value }) => ({ key: field.id, label: field.name, icon: fieldIcon(field), field, data: value, empty: isEmpty(value), copy: copyValueText(value, field) }))

	// The editable list: what is being edited, and the values it edits.
	let editing = $state<string | null>(null)
	let drink = $state('Mocha')
	let site = $state('example.com')
	let pinned = $state(true)
	let draft = $state('')
	const editable = $derived<DetailField[]>([
		{ key: 'drink', label: 'Drink', icon: 'lucide:coffee', value: drink, editable: true, empty: !drink },
		{ key: 'pinned', label: 'Pinned', icon: 'lucide:pin', live: true },
		{ key: 'site', label: 'Site', icon: 'lucide:link', value: site, live: !!site, editable: true, empty: !site, marked: site !== 'example.com' },
	])

	function edit(field: DetailField) {
		draft = field.value ?? ''
		editing = field.key ?? null
	}
	function keep() {
		if (editing === 'drink') drink = draft.trim()
		else if (editing === 'site') site = draft.trim()
		editing = null
	}

	// The narrow list: two typed values and the editable ones.
	const narrow = $derived<(DetailField & { field?: Field; data?: Value })[]>([...typedRows.slice(2, 4), ...editable])
	// The narrow list's own editing, so its editor doesn't open in the list above too.
	let narrowEditing = $state<string | null>(null)
	function keepNarrow() {
		if (narrowEditing === 'drink') drink = draft.trim()
		else if (narrowEditing === 'site') site = draft.trim()
		narrowEditing = null
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-x-6 gap-y-2">
		<label class="flex items-center gap-2 pointer-coarse:min-h-(--parasol-finger)"><Switch bind:checked={words} />Show the slug as words</label>
		<label class="flex items-center gap-2 pointer-coarse:min-h-(--parasol-finger)"><Switch bind:checked={copies} />Copy buttons</label>
	</div>

	<div class="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
		<DetailFields {fields} title="Text values" copyButtons={copies} />
		<DetailFields {fields} title="With a value snippet" copyButtons={copies}>
			{#snippet value(field)}
				{#if field.key === 'status' && field.value}
					<Tag hue="amber" label={field.value} />
				{:else}
					{field.value ?? '—'}
				{/if}
			{/snippet}
		</DetailFields>
	</div>

	<p class="text-label text-muted-foreground">Point at a value, or Tab to it, for its copy button: it copies the value as plain text and shows a check. A missing value has none. Flip the switch and watch Kind. A field with no value shows a dash. A value snippet draws every value itself, so the slug stays as it came.</p>

	<div class="max-w-sm">
		<DetailFields fields={typedRows} title="A view's values" copyButtons={copies}>
			{#snippet value(r)}<CellValue field={r.field} value={r.data} wrap />{/snippet}
		</DetailFields>
	</div>

	<p class="text-label text-muted-foreground">A data view's fields, drawn by CellValue from @parasolui/views in the value snippet: a moment with its local time, a day, choices as tags, a number with separators and its unit. The table, cards and pages draw them the same way, so never format them by hand.</p>

	<div class="max-w-sm">
		<DetailFields fields={editable} title="Edited in place" {editing} onedit={edit} copyButtons={copies}>
			{#snippet value(field)}
				{#if field.key === 'pinned'}
					<Switch bind:checked={pinned} aria-label="Pinned" />
				{:else if field.key === 'site'}
					<a class="underline" href="https://{field.value}" target="_blank" rel="noreferrer">{field.value}</a>
				{:else}
					{field.value}
				{/if}
			{/snippet}
			{#snippet editor(field)}
				<Input
					bind:value={draft}
					aria-label={field.label}
					onblur={keep}
					onkeydown={(e) => {
						if (e.key === 'Enter') keep()
						else if (e.key === 'Escape') (e.stopPropagation(), (editing = null))
					}}
					{@attach (el) => (el.focus(), el.select())}
				/>
			{/snippet}
		</DetailFields>
	</div>

	<p class="text-label text-muted-foreground">Narrow, the values stack under their labels, Notion's way: a value's text, tag or switch starts where its label's icon does, and its hover and focus face reaches out into the gutter.</p>
	<div class="w-56 rounded-lg border border-border px-3 py-2" data-testid="detailfields-narrow">
		<DetailFields fields={narrow} title="Narrow" editing={narrowEditing} onedit={(f) => ((draft = f.value ?? ''), (narrowEditing = f.key ?? null))} copyButtons={copies}>
			{#snippet value(r)}
				{#if r.field}
					<CellValue field={r.field} value={r.data ?? null} wrap />
				{:else if r.key === 'pinned'}
					<Switch bind:checked={pinned} aria-label="Pinned" />
				{:else}
					{r.value}
				{/if}
			{/snippet}
			{#snippet editor(field)}
				<Input bind:value={draft} aria-label={field.label} onblur={keepNarrow} onkeydown={(e) => { if (e.key === 'Enter') keepNarrow(); else if (e.key === 'Escape') (e.stopPropagation(), (narrowEditing = null)) }} {@attach (el) => (el.focus(), el.select())} />
			{/snippet}
		</DetailFields>
	</div>

	<p class="text-label text-muted-foreground">Click Drink to type it; Enter or a click away keeps it, Esc leaves it. After Enter or Esc the focus is back on Drink, so Enter edits it again and Tab goes on to the next value; a click somewhere else keeps the focus it chose. With Drink focused, ⌘C copies it through the copy button, so an editable row stays one Tab stop. Pinned and Site have controls of their own, so they are never inside a button: point at Site for its Edit button. The amber dot marks a site that isn't the default, and a cleared value shows Empty.</p>
</div>
