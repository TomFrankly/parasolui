<!-- A table on a page the app leaves with Alt+ArrowLeft, as Back or a shortcut does: no click ends the typing first. -->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{ id: 'count', name: 'Count', type: 'number' },
		{ id: 'note', name: 'Note', type: 'text' },
		{ id: 'day', name: 'Day', type: 'date' },
		{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'red', label: 'Red' }, { id: 'blue', label: 'Blue' }] },
	]
	const source = new MemorySource(FIELDS, [
		{ id: 'p1', values: { name: 'One', count: 1, note: 'First', day: '2026-11-12', tags: ['red'] } },
		{ id: 'p2', values: { name: 'Two', count: 2, note: 'Second', day: '2026-11-13', tags: ['red'] } },
	])
	const view = $state(makeView(FIELDS, { kind: new URLSearchParams(location.search).get('kind') === 'list' ? 'list' : 'table' }))
	let here = $state(true)
	Object.assign(window, { kept: source })
</script>

<svelte:window onkeydowncapture={(e) => e.altKey && e.key === 'ArrowLeft' && (e.preventDefault(), (here = false))} />
{#if here}
	<div style:height="600px" data-testid="perf"><ViewHost {source} {view} /></div>
{:else}
	<p data-testid="left">Another page</p>
{/if}
