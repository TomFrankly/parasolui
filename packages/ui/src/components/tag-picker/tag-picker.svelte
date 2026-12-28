<!--
  A find-or-add list of options, each drawn as a Tag in its hue: a find field on top (with the
  picked tags before it when several can be picked), the matching options under it with a tick on
  the picked ones, and an "Add <name>" row when what is typed is not an option yet. Use it to set
  a record's label, status or tags: in a table cell's editor, a Popover, a detail pane. For a
  plain list of text options use Combobox (@parasolui/ui/combobox); to pick a colour, HuePicker.

  The keys are the find field's: ↑ ↓ move the highlight, Enter picks (or adds), Backspace on an
  empty field removes the last picked tag (`multiple`), Esc and Tab finish. The part only reports:
  `onchange` when the picked ids change, `oncreate` for a new name, `onclose` when the person is
  done (and how), so its owner decides what to keep and when to shut it. It is the panel's content
  with its own surface; where it sits (a popover, over a cell) is the owner's.

    <TagPicker label="Labels" multiple options={labels} bind:value={picked}
      oncreate={(name) => addLabel(name)} onclose={() => (open = false)} />
-->
<script lang="ts" module>
	import type { Hue } from '@parasolui/tokens/hues'

	/** `note`: a muted word after the tag, saying what the row is when it isn't a plain option ("Group"). */
	export type TagOption = { id: string; label: string; hue?: Hue; note?: string }
	/** How the person finished: Enter on an empty find field (`multiple`), a key, or focus leaving. */
	export type TagPickerClose = 'enter' | 'escape' | 'tab' | 'shift-tab' | 'blur'
</script>

<script lang="ts">
	import type { Snippet } from 'svelte'
	import { untrack } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import Tag from '../tag/tag.svelte'
	import ParasolIcon from '../../icon.svelte'
	import { pointerIntent } from '../../pointer-intent'
	import { hitArea } from '../button/button.variants'
	import { RowWindow } from '../../row-window.svelte'
	import { widestRows, widthsOf, type Widths } from './widest'

	let field = $state<HTMLInputElement | null>(null)

	let {
		options,
		value = $bindable([]),
		multiple = false,
		label,
		placeholder,
		seed = '',
		query = $bindable(seed),
		autofocus = false,
		onchange,
		oncreate,
		onclose,
		footer,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'onchange' | 'onclose' | 'class'> & {
		/** What can be picked, in order. An option with no hue is gray. */
		options: readonly TagOption[]
		/** The picked ids (one at most unless `multiple`). Bindable. */
		value?: string[]
		/** Several can be picked: a pick toggles, and the picked tags sit before the find field. */
		multiple?: boolean
		/** The accessible name of the find field and the list ("Status options"). */
		label: string
		/** The find field's hint; "Find or add an option" when left out ("Find an option" with no `oncreate`). */
		placeholder?: string
		/** Text the find field starts with (the key that opened the picker). */
		seed?: string
		/** What's typed in the find field: an owner that closes the picker reads what was left there. Starts as `seed`. Bindable. */
		query?: string
		/** Put the focus in the find field when it appears. */
		autofocus?: boolean
		/** The picked ids after a pick: `[id]` when one can be picked, the toggled list when several. */
		onchange?: (ids: string[]) => void
		/** The typed name is not an option and the person chose "Add". Left out, no Add row is offered. */
		oncreate?: (label: string) => void
		/** The person is done; the owner keeps or drops the value and closes the picker. */
		onclose?: (reason: TagPickerClose) => void
		/** A last line under the list: a count, a link to edit the options. */
		footer?: Snippet
		/** Classes added to the picker's root element. */
		class?: string
	} = $props()

	// The find field is a combobox over the list, which is always shown: it names the
	// highlighted option with aria-activedescendant while focus stays in the field.
	const uid = $props.id()
	const listId = `${uid}-list`
	const optionId = (i: number) => `${uid}-option-${i}`

	let hi = $state(0)
	const needle = $derived(query.trim().toLowerCase())
	// Each label in lower case, kept while the label at that place is the same: an app may rename or add one in place.
	const labels: string[] = []
	const lowered: string[] = []
	const lower = ({ label }: TagOption, i: number) => (labels[i] === label ? lowered[i] : ((labels[i] = label), (lowered[i] = label.toLowerCase())))
	const matches = $derived(options.filter((o, i) => lower(o, i).includes(needle)))
	const canCreate = $derived(!!oncreate && !!needle && !options.some((o, i) => lower(o, i) === needle))
	/** What's listed: the matches, then the Add row. Its rows are made as they're drawn, so a long list costs only those. */
	const list = $derived({ matches, add: canCreate ? query.trim() : null, rows: new Map<number, Row>(), at: new Map<string, number>() })
	const count = $derived(list.matches.length + (list.add === null ? 0 : 1))
	const byId = $derived(multiple && value.length ? new Map(options.map((o) => [o.id, o])) : null)
	const picks = $derived(new Set(value))

	/** `add` on the Add row, `option` on the others. */
	type Row = { key: string; index: number; option?: TagOption; add?: string }
	function rowAt(i: number): Row {
		const option = list.matches[i] as TagOption | undefined
		const key = option ? option.id : `+${list.add}`
		let row = list.rows.get(i)
		if (!row || row.key !== key) list.rows.set(i, (row = option ? { key, index: i, option } : { key, index: i, add: list.add! }))
		list.at.set(key, i)
		return row
	}
	/** A row's height until one is measured, and the list's most (max-h-56), px. */
	const ROW_H = 26
	const LIST_H = 224
	/** A row with a note, or the Add row (''), can be taller (the note's own line, or two): their heights as drawn, by id, and the rows, for the gaps. */
	let notedH = $state.raw<ReadonlyMap<string, number>>(new Map())
	const noted = $derived.by(() => {
		const out: [number, number][] = []
		if (count <= win.threshold) return out
		const usual = notedH.values().next().value ?? ROW_H
		list.matches.forEach((o, i) => o.note && out.push([i, notedH.get(o.id) ?? usual]))
		if (list.add !== null) out.push([count - 1, notedH.get('') ?? usual])
		return out
	})
	const measureNoted = (id: string) => (el: HTMLElement) =>
		untrack(() => {
			const h = el.offsetHeight
			if (h && notedH.get(id) !== h) notedH = new Map(notedH).set(id, h)
		})
	// A long list draws the rows near its scroll position, and the highlighted one wherever it is:
	// the find field names it. A short one draws every row, with no gaps.
	const win = new RowWindow<Row>(() => [], () => ROW_H, {
		positional: () => ({ count, at: rowAt, indexOf: (key) => list.at.get(key) ?? -1, estimate: ROW_H, odd: noted }),
		pins: () => [hi < count ? rowAt(hi).key : null],
		anchor: true,
	})
	win.viewH = LIST_H
	let ul = $state<HTMLElement | null>(null)
	// As the list changes under a scroll, a browser keeps the first row on the screen that's still
	// listed where it is (scroll anchoring). A long list may not have it drawn after the change, so it does it here.
	const anchors = typeof CSS !== 'undefined' && !!CSS.supports?.('overflow-anchor', 'auto')
	const topOf = (el: Element) => el.getBoundingClientRect().top - ul!.getBoundingClientRect().top
	let last: { list: typeof list; on: boolean } | null = null
	/** A scrolled list's rows on the screen as it changes, and where they sat. */
	let held: { rows: { id: string; top: number; index: number }[]; was: string[] } | null = null
	/** The row kept last, and the scroll position then: until the list is scrolled it's the one to keep again, so typing a letter and deleting it comes back to the same place. */
	let again: { id: string; at: number } | null = null
	$effect.pre(() => {
		const now = { list, on: win.on }
		const was = last
		last = now
		held = null
		if (!was || was.list === now.list || !(was.on || now.on) || !ul?.scrollTop) return
		const rows: { id: string; top: number; index: number }[] = []
		for (const li of anchors ? ul.querySelectorAll<HTMLElement>('[data-index]') : []) {
			const top = topOf(li)
			const id = was.list.matches[Number(li.dataset.index)]?.id
			if (top + li.offsetHeight > 0 && top < ul.clientHeight && id !== undefined) rows.push({ id, top, index: Number(li.dataset.index) })
		}
		const first = again?.at === ul.scrollTop ? rows.findIndex((r) => r.id === again!.id) : -1
		if (first > 0) rows.unshift(...rows.splice(first, 1))
		held = { rows, was: rows.length ? was.list.matches.map((o) => o.id) : [] }
	})
	$effect(() => {
		void list
		if (!held || !ul) return
		const { rows, was } = held
		held = null
		const places = new Map(list.matches.map((o, i) => [o.id, i]))
		const kept = RowWindow.stays(rows, was, places)
		if (kept) {
			const at = places.get(kept.id)!
			if (win.on) win.toKey(rowAt(at).key, -kept.top)
			else ul.scrollTop += topOf(ul.querySelector(`[data-index="${at}"]`)!) - kept.top
		}
		// A shorter list leaves the scroller at its new end: read before the paint, not at the next scroll event.
		else if (win.on) win.scrollTop = ul.scrollTop
		again = kept ? { id: kept.id, at: ul.scrollTop } : null
	})
	const scroller = (el: HTMLElement) => {
		const off = win.scroller(el)
		win.origin = parseFloat(getComputedStyle(el).paddingTop) || 0
		return () => (off(), (el.style.overflowAnchor = ''))
	}

	/** The rows that make a long list as wide as if every row was drawn (widest.ts). */
	let widest = $state.raw<TagOption[]>([])
	let tagText: Widths | null = null
	let noteText: Widths | null = null
	const drawnAs = (part: string) => {
		const el = ul?.querySelector(part)
		return el ? widthsOf(el) : null
	}
	$effect(() => {
		if (!win.on || !ul) return void (widest = [])
		tagText ??= drawnAs('.parasol-tag')
		noteText ??= drawnAs('.parasol-tag-picker-new')
		if (tagText) widest = widestRows(list.matches, picks, tagText, noteText ?? tagText).map((o) => ({ ...o }))
	})

	function set(ids: string[]) {
		value = ids
		onchange?.(ids)
	}

	function choose(i: number) {
		if (i >= count) return
		const it = list.matches[i]
		// The field empties after every pick or add, so the next name starts fresh.
		if (!it) return (oncreate?.(list.add!), (query = ''))
		if (!multiple) return set([it.id])
		set(value.includes(it.id) ? value.filter((x) => x !== it.id) : [...value, it.id])
		query = ''
	}

	function onkeydown(e: KeyboardEvent) {
		e.stopPropagation()
		if (e.isComposing) return
		// ↑ ↓ wrap at the ends, as the kit's other lists do.
		if (e.key === 'ArrowDown') (e.preventDefault(), count && (hi = (hi + 1) % count))
		else if (e.key === 'ArrowUp') (e.preventDefault(), count && (hi = (hi - 1 + count) % count))
		else if (e.key === 'Enter') {
			e.preventDefault()
			// With several to pick, Enter on an empty field means "that's all of them".
			if (count && (needle || !multiple)) choose(hi)
			else if (multiple) onclose?.('enter')
		} else if (e.key === 'Backspace' && !query && multiple && value.length) set(value.slice(0, -1))
		// Escape clears what's typed first (rules 9, 76), then closes.
		else if (e.key === 'Escape' && query) (e.preventDefault(), (query = ''))
		else if (e.key === 'Escape') (e.preventDefault(), onclose?.('escape'))
		// Tab is the owner's when it listens (a cell editor moves to the next cell); otherwise focus moves on as usual.
		else if (e.key === 'Tab' && onclose) (e.preventDefault(), onclose(e.shiftKey ? 'shift-tab' : 'tab'))
	}
	$effect(() => {
		void query
		hi = 0
	})

	function onfocusout(e: FocusEvent) {
		if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return
		onclose?.('blur')
	}

	const focus = (el: HTMLInputElement) => {
		if (!autofocus) return
		// No scroll: a picker that floats over a value focuses before it's placed, and the page would jump to where it was.
		el.focus({ preventScroll: true })
		el.setSelectionRange(el.value.length, el.value.length)
	}
</script>

{#snippet content(o: TagOption | undefined, add?: string)}
	{#if !o}<span class="parasol-tag-picker-new">Add</span>{/if}
	<Tag hue={o?.hue ?? 'gray'} label={o?.label ?? add ?? ''} size="sm" />
	{#if o?.note}<span class="parasol-tag-picker-new">{o.note}</span>{/if}
	{#if picks.has(o?.id ?? '')}<ParasolIcon name="lucide:check" class="parasol-tag-picker-tick size-4" aria-hidden="true" />{/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions (focus leaving the whole part is what it listens for) -->
<div {...rest} class={['parasol-tag-picker', className]} data-slot="tag-picker" data-parasol-menu="" {onfocusout}>
	<div class="parasol-tag-picker-top" class:search={!multiple}>
		{#if !multiple}<ParasolIcon name="lucide:search" class="parasol-tag-picker-glass size-3.5" aria-hidden="true" />
		{:else}
			{#each value as id (id)}
				{@const o = byId?.get(id)}
				<Tag hue={o?.hue ?? 'gray'} label={o?.label ?? id} size="sm" />
			{/each}
		{/if}
		<input class="parasol-field-text min-w-24" bind:this={field} bind:value={query} {@attach focus} {onkeydown} role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={hi < count ? optionId(hi) : undefined} placeholder={placeholder ?? (multiple && value.length ? (oncreate ? 'Find or add' : 'Find') : !oncreate ? 'Find an option' : options.length ? 'Find or add an option' : 'Add an option')} aria-label={label} />
		<!-- Always in the row (hidden while the field is empty), so it doesn't push the field onto a new line as you type. -->
		<button type="button" class={['parasol-tag-picker-clear', hitArea]} class:off={!query} aria-label="Clear search" aria-hidden={!query} tabindex={query ? undefined : -1} onpointerdown={(e) => e.preventDefault()} onclick={() => ((query = ''), field?.focus())}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
	</div>
	<!-- The options take the click; the press doesn't take focus from the find field, so typing carries on. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul bind:this={ul} onpointerdown={(e) => e.preventDefault()} role="listbox" id={listId} aria-label={label} aria-multiselectable={multiple} class="max-h-56" {@attach win.on && scroller} {@attach pointerIntent({ onhover: (row) => (hi = Number(row.dataset.index)), resetOn: list })}>
		{#each win.parts as p (p.key)}
			{#if 'gap' in p}
				<li class="parasol-tag-picker-gap" role="presentation" style:height="{p.gap}px"></li>
			{:else}
				{@const i = p.item.index}
				{@const o = p.item.option}
				<!-- svelte-ignore a11y_click_events_have_key_events (the keys are the find field's: ↑ ↓ Enter) -->
				<li role="option" id={optionId(i)} tabindex="-1" aria-selected={picks.has(o?.id ?? '')} aria-setsize={win.on ? count : undefined} aria-posinset={win.on ? i + 1 : undefined} class:hi={i === hi} data-index={i} onclick={() => choose(i)} {@attach win.on && (!o || o.note ? measureNoted(o?.id ?? '') : win.measure(o.id))}>
					<!-- Through the row, not the option: a row made again reads an option its app changed in place. -->
					{@render content(p.item.option, p.item.add)}
				</li>
			{/if}
		{/each}
		{#each widest as o, i (i)}<li class="parasol-tag-picker-widest" role="presentation" aria-hidden="true">{@render content(o)}</li>{/each}
		{#if win.on && list.add !== null}<li class="parasol-tag-picker-widest" role="presentation" aria-hidden="true">{@render content(undefined, list.add)}</li>{/if}
		<!-- Nothing to pick: a line says what to do, so the list isn't a blank strip under the field. -->
		{#if !count}<li class="parasol-tag-picker-hint" role="presentation" data-testid="tag-picker-hint">{query ? 'No matches' : oncreate ? 'Type a name to add an option' : 'No options'}</li>{/if}
	</ul>
	{#if footer}<div class="parasol-tag-picker-foot">{@render footer()}</div>{/if}
</div>

<style>
	/* The menus' surface (menu.variants.ts, with the [data-parasol-menu] tokens it reads): their
	   background, edge, corners and shadow, so a theme that draws menus its own way (Neo-Brutal's
	   thick edge) draws this the same. */
	.parasol-tag-picker {
		--tag-picker-field-h: var(--parasol-space-6);
		--tag-picker-clear-h: var(--parasol-control-h-xs);
		background: var(--color-parasol-menu-bg);
		color: var(--foreground);
		border: var(--parasol-menu-border-width, 1px) solid var(--color-parasol-menu-border);
		border-radius: var(--parasol-menu-radius);
		box-shadow: var(--parasol-menu-shadow);
		padding: var(--parasol-space-1);
	}
	/* A finger's sizes: 44px rows and field. */
	@media (pointer: coarse) {
		.parasol-tag-picker {
			--tag-picker-row-h: var(--parasol-touch-target);
			--tag-picker-field-h: var(--parasol-touch-target);
			--tag-picker-clear-h: var(--parasol-touch-target);
		}
	}
	/* So does a phone's sheet, whatever points at it. */
	:global([data-phone-sheet]) .parasol-tag-picker {
		--tag-picker-row-h: var(--parasol-touch-target);
		--tag-picker-field-h: var(--parasol-touch-target);
		--tag-picker-clear-h: var(--parasol-touch-target);
	}
	/* Straight in the sheet, the sheet is its surface, and the list is as tall as the room left under the field. */
	:global([data-phone-sheet]) > .parasol-tag-picker {
		display: flex;
		flex-direction: column;
		min-height: 0;
		padding: 0 var(--parasol-space-3);
		border: 0;
		border-radius: 0;
		background: none;
		box-shadow: none;
		> :not(ul) {
			flex: none;
		}
		> ul {
			flex: 0 1 auto;
			min-height: 0;
			max-height: none;
		}
	}
	.parasol-tag-picker-clear {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--tag-picker-clear-h);
		height: var(--tag-picker-clear-h);
		margin-inline-start: auto;
		border: 0;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		background: transparent;
		&.off {
			visibility: hidden;
		}
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-tag-picker-top {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
		align-items: center;
		padding: var(--parasol-space-1);
		border-bottom: 1px solid var(--border);
	}
	/* Picking one, the field only finds: the search field of the kit's other lists (menuSearchClass, the Combobox's). */
	.parasol-tag-picker-top.search {
		flex-wrap: nowrap;
		gap: var(--parasol-menu-item-gap);
		padding: 0 var(--parasol-space-1) 0 var(--parasol-menu-item-px);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		transition:
			border-color var(--parasol-duration-fast),
			box-shadow var(--parasol-duration-fast);
		& > :global(.parasol-tag-picker-glass) {
			flex: none;
			color: var(--subtle-foreground);
		}
		& input {
			font-size: var(--parasol-menu-text);
			height: calc(var(--parasol-menu-line) + 2 * var(--parasol-menu-item-py));
		}
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
			}
		}
		&:focus-within {
			border-color: var(--input-focus);
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
	}
	.parasol-tag-picker-top input {
		flex: 1;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		height: var(--tag-picker-field-h);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: var(--parasol-space-1) 0 0;
		overflow: hidden auto;
		overscroll-behavior-y: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-1-5);
		min-width: 0;
		min-height: var(--tag-picker-row-h, 0);
		border-radius: var(--parasol-menu-item-radius, var(--parasol-radius-6));
		cursor: default;
	}
	/* A long name ends in an ellipsis inside the row; the tick keeps its room. */
	li > :global(.parasol-tag) {
		flex: 0 1 auto;
		min-width: 0;
	}
	/* A long list: the height of the rows not drawn, and the widest rows, which only hold the width. */
	li.parasol-tag-picker-gap {
		min-height: 0;
		padding: 0;
	}
	li.parasol-tag-picker-widest {
		height: 0;
		min-height: 0;
		padding-block: 0;
		overflow: hidden;
		visibility: hidden;
	}
	li.parasol-tag-picker-hint {
		color: var(--muted-foreground);
	}
	li.hi {
		background: var(--color-parasol-menu-highlight);
	}
	.parasol-tag-picker-new {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	li :global(.parasol-tag-picker-tick) {
		flex: none;
		margin-inline-start: auto;
		color: var(--muted-foreground);
	}
	.parasol-tag-picker-foot {
		margin-top: var(--parasol-space-1);
		padding-top: var(--parasol-space-1);
		border-top: 1px solid var(--border);
		:global([data-slot='button']) {
			min-height: var(--tag-picker-row-h, 0);
		}
	}
</style>
