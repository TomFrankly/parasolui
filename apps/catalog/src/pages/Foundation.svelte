<!--
  A Foundations page: one family of tokens as specimens, under their groups, so the whole family
  can be judged at a glance (a ramp, a scale, a palette). Picking one opens its entry beside the
  page. It is one listbox: the arrows move through the specimens (↑ ↓ by what is above and below),
  Home / End go to the ends, and the entry follows.
-->
<script lang="ts">
	import { Tag } from '@parasolui/ui/tag'
	import { type Entry } from '../catalog'
	import { draft, fileValue } from '../draft.svelte'
	import Specimen from '../Specimen.svelte'
	import { theme } from '../theme.svelte'

	let {
		items,
		selected,
		rows = false,
		label,
		listId,
		onpick,
	}: {
		items: Entry[]
		selected: string | null
		/** One specimen a line. */
		rows?: boolean
		label: string
		listId: string
		onpick: (token: Entry) => void
	} = $props()

	let el = $state<HTMLElement | null>(null)
	/** How many times each motion specimen has been played. */
	let plays = $state<Record<string, number>>({})

	/** Groups in the order the tokens come, the old names last. */
	const groups = $derived.by(() => {
		const out: { name: string; items: Entry[] }[] = []
		for (const t of items) {
			let g = out.find((x) => x.name === t.group)
			if (!g) out.push((g = { name: t.group, items: [] }))
			g.items.push(t)
		}
		// A scale reads smallest to largest, whatever order its file lists it in.
		for (const g of out) {
			const sizes = g.items.map((t) => /^(-?[\d.]+)(rem|px|ms)$/.exec(fileValue(t, theme.shown)))
			if (sizes.every((m) => m)) {
				const px = new Map(g.items.map((t, i) => [t.id, Number(sizes[i]![1]) * (sizes[i]![2] === 'rem' ? 16 : 1)]))
				g.items.sort((a, b) => px.get(a.id)! - px.get(b.id)!)
			}
		}
		const old = (g: { items: Entry[] }) => g.items.every((t) => t.deprecated || t.path!.includes('legacy'))
		return [...out.filter((g) => !old(g)), ...out.filter(old)]
	})
	const flat = $derived(groups.flatMap((g) => g.items))
	const stop = $derived(flat.some((t) => t.id === selected) ? selected : flat[0]?.id)
	/** With the draft, so the page shows what the window is showing. The order stays the files'. */
	const valueOf = (t: Entry) => draft.value(t)

	// The selected specimen is kept in view, wherever it was picked (a link, the entry's ‹ ›).
	$effect(() => {
		if (selected) optionOf(selected)?.scrollIntoView({ block: 'nearest' })
	})

	function pick(t: Entry, play = true) {
		if (play && (t.type === 'duration' || t.type === 'cubicBezier')) plays[t.id] = (plays[t.id] ?? 0) + 1
		onpick(t)
	}
	const optionOf = (id: string) => el?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null

	/** The specimen above or below: the nearest row that way, then the closest across. */
	function vertical(from: HTMLElement, down: boolean): string | null {
		const a = from.getBoundingClientRect()
		let best: { id: string; top: number; dx: number } | null = null
		for (const o of el!.querySelectorAll<HTMLElement>('[role="option"]')) {
			const b = o.getBoundingClientRect()
			if (down ? b.top < a.bottom - 1 : b.bottom > a.top + 1) continue
			const top = down ? b.top : -b.top
			const dx = Math.abs(b.left - a.left)
			if (!best || top < best.top - 1 || (Math.abs(top - best.top) <= 1 && dx < best.dx)) best = { id: o.dataset.id!, top, dx }
		}
		return best?.id ?? null
	}

	/** Also takes the search field's arrows (ListSearch's `list`). */
	export function keydown(event: KeyboardEvent): boolean {
		if (!flat.length) return false
		const i = flat.findIndex((t) => t.id === selected)
		const inList = event.currentTarget === el
		let next: string | null | undefined
		switch (event.key) {
			case 'ArrowRight':
			case 'ArrowLeft':
				if (!inList) return false
				next = flat[Math.max(0, Math.min(flat.length - 1, i + (event.key === 'ArrowRight' ? 1 : -1)))]?.id
				break
			case 'ArrowDown':
			case 'ArrowUp': {
				const from = i < 0 ? null : optionOf(flat[i].id)
				next = from ? vertical(from, event.key === 'ArrowDown') : flat[0].id
				break
			}
			case 'Home':
			case 'End':
				if (!inList) return false
				next = flat[event.key === 'Home' ? 0 : flat.length - 1].id
				break
			case 'Enter':
			case ' ':
				if (i < 0 || (event.key === ' ' && !inList)) return false
				event.preventDefault()
				pick(flat[i])
				return true
			default:
				return false
		}
		event.preventDefault()
		const token = flat.find((t) => t.id === next)
		if (!token) return true
		pick(token, false)
		const option = optionOf(token.id)
		option?.scrollIntoView({ block: 'nearest' })
		if (inList) option?.focus({ preventScroll: true })
		return true
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={el} id={listId} class="specimens parasol-scroll-inset" data-focus-park role="listbox" aria-label={label} tabindex="-1" onkeydown={keydown}>
	{#each groups as g (g.name)}
		<div class="group" role="group" aria-label={g.name}>
			<h3>{g.name}<span>{g.items.length}</span></h3>
			<div class="grid" data-rows={rows || undefined}>
				{#each g.items as t (t.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="tile" role="option" id="{listId}-{t.id}" data-id={t.id} tabindex={t.id === stop ? 0 : -1} aria-selected={t.id === selected} aria-label={t.name} onclick={() => pick(t)}>
						<Specimen token={t} value={valueOf(t)} play={plays[t.id] ?? 0} />
						<span class="text">
							<span class="name">{t.name}{#if draft.get(t) !== undefined}<span class="edited" aria-label="In the draft"></span>{/if}</span>
							<span class="value">{valueOf(t)}</span>
						</span>
						{#if t.deprecated}<Tag label="Old" size="sm" />{/if}
					</div>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.specimens {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		padding: 0 var(--parasol-inset) var(--parasol-page-pad);
	}
	.group + .group {
		margin-top: var(--parasol-section-gap);
	}
	h3 {
		display: flex;
		align-items: baseline;
		gap: var(--parasol-space-2);
		margin: 0;
		padding: var(--parasol-space-2);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
		& span {
			font-variant-numeric: tabular-nums;
		}
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 2px;
	}
	.grid[data-rows] {
		grid-template-columns: minmax(0, 1fr);
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		min-width: 0;
		padding: var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		cursor: default;
		& > :global(.parasol-tag) {
			align-self: flex-start;
		}
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		/* Selected: a primary ring and tint (as a selected RecordCard), so it can't be mistaken for
		   the hover tint, which a tile's specimen mostly covers. */
		&[aria-selected='true'] {
			background: color-mix(in oklab, var(--primary) var(--parasol-selected-mix, 9%), transparent);
			box-shadow: inset 0 0 0 1px var(--primary);
		}
	}
	/* A row: the names in one column at the start, the specimens lined up beside them to compare. */
	.grid[data-rows] .tile {
		flex-direction: row-reverse;
		align-items: center;
		gap: var(--parasol-space-4);
		& .text {
			flex: none;
			width: 13rem;
		}
		& :global(.specimen) {
			flex: 1;
			height: auto;
			min-height: var(--parasol-space-7);
		}
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name,
	.value {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.edited {
		display: inline-block;
		width: var(--parasol-space-1-5);
		height: var(--parasol-space-1-5);
		margin-inline-start: var(--parasol-space-1-5);
		border-radius: 50%;
		background: var(--primary);
		vertical-align: middle;
	}
	.name {
		font-size: var(--parasol-type-label);
		color: var(--foreground-strong);
	}
	.value {
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
