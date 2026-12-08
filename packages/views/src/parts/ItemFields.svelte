<!--
  A row's shown properties as one wrapping line of values, for item layouts (list, board): the
  values alone (after their names, when the view shows names), never a type's glyph. A ticked
  checkbox is its property's icon (a bookmark), an unticked one isn't shown. Empty values are left
  out; a value typed over its formula gets the amber mark.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { hoverTip } from './hover-tip'
	import SyncMark from './SyncMark.svelte'
	import { isOverride, type CellData, type Field } from '../core/model'
	import { isEmpty } from '../core/types'
	import type { ViewModel } from '../view-model.svelte'
	import CellValue from './CellValue.svelte'
	import { checkedIcon } from './field-ui'
	import { shownCover } from '../core/view'

	let { vm, id, fields, stack = false, line = false }: { vm: ViewModel; id: string; fields: Field[]; stack?: boolean; /** One line, cut to fit (a list row of a set number of lines). */ line?: boolean } = $props()

	const names = $derived(vm.view.gallery.showNames)
	type Shown = { f: Field; d: CellData }
	// Each value as it was last drawn: one written value redraws only itself, as the values that
	// didn't change keep their entry (the source hands back a new CellData on every read).
	let drawn = new Map<string, Shown>()
	const same = (a: CellData, b: CellData) => a.value === b.value && a.origin === b.origin && a.formula === b.formula && a.error === b.error
	const shown = $derived.by(() => {
		const cover = shownCover(vm.view)
		const next = new Map<string, Shown>()
		const out: Shown[] = []
		for (const f of fields) {
			if (f.primary || f.id === cover) continue
			const d = vm.cell(id, f.id)
			if ((isEmpty(d.value) && !d.error) || (f.type === 'checkbox' && d.value !== true)) continue
			const was = drawn.get(f.id)
			const s = was && was.f === f && same(was.d, d) ? was : { f, d }
			next.set(f.id, s)
			out.push(s)
		}
		drawn = next
		return out
	})
	// The values alone: a type's glyph says nothing a reader needs ("T 2m ago"). With names
	// off, hovering a value shows its name, and a screen reader hears it before the value,
	// from a hidden label; a ticked box's icon is named for its property. One element per value at
	// most beside it: a list redraws hundreds of these as it scrolls (count budgets), so the
	// name's tooltip is set up on the first hover (hoverTip), not for every value drawn.
</script>

{#if shown.length}
	<div class="dv-fields" class:stack class:line data-testid="item-fields">
		{#each shown as { f, d } (f.id)}
			<span class="dv-field" class:typed={isOverride(d)} data-field={f.id} {@attach hoverTip(names || f.type === 'checkbox' ? null : f.name)}>
				{#if names}<span class="dv-name">{f.name}</span>{:else if f.type !== 'checkbox'}<span class="sr-only">{f.name}: </span>{/if}
				{#if f.type === 'checkbox' && !vm.kind(f)?.cell}<ParasolIcon name={checkedIcon(f)} label={f.name} class="dv-checked size-3.5 shrink-0" />{:else}<CellValue field={f} value={d.value} error={d.error} kinds={vm.kinds} row={id} muted={d.origin === 'formula' && f.type === 'text'} />{/if}
				<SyncMark source={vm.source} row={id} field={f.id} />
			</span>
		{/each}
	</div>
{/if}

<style>
	.dv-fields {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-1) var(--parasol-space-3);
		min-width: 0;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		/* How far a leading pill hangs past the edge (optical alignment, below). */
		--dv-pill-hang: calc(0.75 * var(--parasol-space-1));
	}
	/* One line: values past the end are cut, never wrapped onto a second line. The cut starts a
	   pill's hang further left, so a pill that opens the line isn't clipped on its round end. */
	.dv-fields.line {
		flex-wrap: nowrap;
		overflow: hidden;
		padding-inline-start: var(--dv-pill-hang);
		margin-inline-start: calc(-1 * var(--dv-pill-hang));
	}
		/* Each value but the last keeps its width (up to half the line), and the last takes the cut: a
	   short name before a long preview stays whole ("Priya Natarajan  I think I was charged…"),
	   where shrinking them all alike would cut the name to a few letters. */
	.dv-fields.line > .dv-field {
		flex-shrink: 0;
		max-width: 50%;
	}
	.dv-fields.line > .dv-field:last-child {
		flex-shrink: 1;
		max-width: none;
		min-width: 0;
	}
	.dv-fields.stack {
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-1);
	}
	.dv-field {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		max-width: 100%;
	}
	.dv-field > :global(.dv-text),
	.dv-field > :global(.dv-link) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Optical alignment: a pill's round end and its tint read as starting inside its box, so a line
	   that opens with one (no name or icon before it) hangs it a little past the edge, and it lines
	   up with the square-edged title above. A stack opens every line; a flow only its first. */
	.dv-fields:not(.stack) > .dv-field:first-child:has(> :global(.parasol-tag-list)):not(:has(> .dv-name)),
	.dv-fields.stack > .dv-field:has(> :global(.parasol-tag-list)):not(:has(> .dv-name)) {
		translate: calc(-1 * var(--dv-pill-hang)) 0;
	}
	.dv-name {
		flex-shrink: 0;
		opacity: 0.7;
	}
	.dv-field.typed::after {
		content: '';
		position: absolute;
		top: 0;
		right: calc(-1 * var(--parasol-space-1-5));
		width: var(--parasol-space-1);
		height: var(--parasol-space-1);
		border-radius: var(--parasol-radius-full);
		background: var(--parasol-hue-amber);
	}
</style>
