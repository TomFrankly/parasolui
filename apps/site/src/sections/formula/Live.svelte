<!--
  The real formula editor (@parasolui/formula/editor), over the sample book's properties. Loaded on
  its own (Cell.svelte imports it once the cell has painted), as it brings the editor (ProseMirror)
  and the whole formula language with it.
-->
<script lang="ts">
	import { onMount } from 'svelte'
	import { FormulaEditor, type FormulaVariableOption } from '@parasolui/formula/editor'
	import { EMPTY, formatFormulaValue, makeBoolean, makeDate, makeNumber, makeText, type FormulaRef, type FormulaValue } from '@parasolui/formula'
	import { ROW, documentOf, type SampleProperty } from './sample'

	let {
		source,
		version,
		root,
		onedit,
	}: {
		/** The formula to start from. */
		source: string
		/** Changes when an example is loaded: the editor starts over with `source`. */
		version: number
		/** The cell, whose focus the editor must not take as it first appears. */
		root: HTMLElement
		onedit?: (source: string) => void
	} = $props()

	const valueOf = (p: SampleProperty): FormulaValue =>
		p.type === 'text' ? makeText(String(p.value))
		: p.type === 'number' ? makeNumber(Number(p.value))
		: p.type === 'checkbox' ? makeBoolean(!!p.value)
		: makeDate(String(p.value))
	const values = new Map(ROW.map((p) => [p.key, valueOf(p)]))
	const variables: FormulaVariableOption[] = ROW.map((p) => ({
		key: p.key,
		name: p.name,
		value: formatFormulaValue(values.get(p.key)!),
		section: 'Properties',
		icon: p.icon,
		ref: { id: p.key, name: p.name },
	}))
	const resolveVariable = (ref: FormulaRef) => values.get(ref.id) ?? EMPTY

	let width = $state(0)
	/** Beside the list, the highlighted function's docs, where the cell is wide enough. */
	const docsPane = $derived(width >= 600)

	// workaround: FormulaEditor focuses its field when it mounts (it opens in a dialog). Here it
	// mounts as the page scrolls by, so the focus goes back where it was (the page keeps its scroll).
	const before = document.activeElement
	const scroll = { x: window.scrollX, y: window.scrollY }
	onMount(() => {
		const now = document.activeElement
		if (now && now !== before && root.contains(now)) {
			if (before instanceof HTMLElement && before !== document.body) before.focus({ preventScroll: true })
			else (now as HTMLElement).blur()
		}
		if (window.scrollX !== scroll.x || window.scrollY !== scroll.y) window.scrollTo(scroll.x, scroll.y)
	})
</script>

<div class="fx-live" bind:clientWidth={width}>
	{#key version}
		<FormulaEditor
			value={documentOf(source)}
			{variables}
			{resolveVariable}
			host="property"
			embedded
			{docsPane}
			onDraft={(doc) => onedit?.(doc.source)} />
	{/key}
</div>

<style>
	.fx-live {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		/* The field starts at three lines (the editor's own default is for a whole dialog); it still grows as the formula does. */
		--formula-input-min: 4.6em;
	}
</style>
