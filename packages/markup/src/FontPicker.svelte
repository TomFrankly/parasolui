<!--
  @component
  Markup's Google Fonts picker, for the Style tool: a button with the family, which opens a list
  under it (inside the Style panel, not a popover, so it stays in markup's own layer). Popular
  families come first; more load as you scroll, and typing searches the whole catalog. Each name is
  shown in its own typeface; moving through the list tries the family on the part (`onpreview`).
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { ParasolIcon } from '@parasolui/ui/icon';
	import { Button } from '@parasolui/ui/button';
	import { comboboxProps, listboxProps, listKeyMove, moveIndex, optionProps } from '@parasolui/ui/a11y';
	import { fontCatalog, loadFontName, type FontEntry } from './fonts';
	import { listFade, revealRow } from '@parasolui/ui/list';
	import { pointerIntent } from '@parasolui/ui/pointer';

	let {
		value,
		label,
		onpick,
		onpreview
	}: {
		value: string;
		label: string;
		/** After a family is picked. */
		onpick: (family: string) => void;
		/** The highlighted family while the list is open, and null when it closes, to try it before picking. */
		onpreview?: (family: string | null) => void;
	} = $props();

	const PAGE = 40;
	const CATEGORY: Record<string, string> = { sans: 'Sans serif', serif: 'Serif', display: 'Display', hand: 'Handwriting', mono: 'Monospace' };
	const uid = $props.id();
	const listId = `${uid}-fonts`;

	let open = $state(false);
	let query = $state('');
	let fonts = $state<FontEntry[]>([]);
	let shown = $state(PAGE);
	let active = $state(-1);
	/** Whether the list has been moved through or typed in: opening it tries nothing yet. */
	let moved = false;
	let input = $state<HTMLInputElement | null>(null);
	let list = $state<HTMLElement | null>(null);
	let button = $state<HTMLButtonElement | null>(null);

	const matches = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return fonts;
		const starts = fonts.filter((f) => f.family.toLowerCase().startsWith(q));
		const rest = fonts.filter((f) => !f.family.toLowerCase().startsWith(q) && f.family.toLowerCase().includes(q));
		return [...starts, ...rest];
	});
	const visible = $derived(matches.slice(0, shown));

	async function show() {
		open = true;
		query = '';
		shown = PAGE;
		moved = false;
		if (!fonts.length) fonts = await fontCatalog();
		active = visible.findIndex((f) => f.family === value);
		await tick();
		input?.focus();
		scrollToActive();
	}

	function close(refocus = true) {
		open = false;
		onpreview?.(null);
		if (refocus) button?.focus();
	}

	function pick(family: string) {
		open = false;
		onpick(family);
		button?.focus();
	}

	function scrollToActive() {
		revealRow(list, list?.querySelector(`#${CSS.escape(`${listId}-option-${active}`)}`));
	}

	function setActive(i: number) {
		active = i;
		if (active >= shown - 5 && shown < matches.length) shown += PAGE;
		if (moved && i >= 0) onpreview?.(visible[i]?.family ?? null);
		void tick().then(scrollToActive);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			if (query) query = '';
			else close();
			return;
		}
		if (e.key === 'Enter') {
			e.preventDefault();
			if (active >= 0 && visible[active]) pick(visible[active].family);
			return;
		}
		const move = listKeyMove(e);
		if (move == null || !visible.length) return;
		e.preventDefault();
		moved = true;
		setActive(moveIndex(active, move, visible.length, { pageSize: 8 }));
	}

	function oninput() {
		moved = true;
		shown = PAGE;
		setActive(visible.length ? 0 : -1);
	}

	function onscroll(e: Event) {
		const el = e.currentTarget as HTMLElement;
		if (el.scrollTop + el.clientHeight > el.scrollHeight - 200 && shown < matches.length) shown += PAGE;
	}

	/** Loads the letters of a family's name once its row scrolls into view. */
	function nameFont(family: string) {
		return (node: HTMLElement) => {
			const io = new IntersectionObserver((entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					loadFontName(family);
					io.disconnect();
				}
			});
			io.observe(node);
			return () => io.disconnect();
		};
	}
</script>

<div class="min-w-0 flex-1">
	<Button
		bind:ref={button}
		variant="outline"
		size="sm"
		class="w-full justify-between rounded-lg font-normal"
		aria-label="{label}: {value}"
		aria-expanded={open}
		onclick={() => (open ? close() : void show())}
		data-testid="markup-font"
	>
		<span class="truncate">{value}</span>
		<ParasolIcon name="lucide:chevrons-up-down" class="text-muted-foreground" />
	</Button>
	{#if open}
		<div class="parasol-markup-fonts bg-popover mt-1 overflow-hidden rounded-lg border border-parasol-menu-border" data-markup-popover>
			<div class="flex items-center gap-2 border-b border-border px-2">
				<ParasolIcon name="lucide:search" class="text-muted-foreground size-4 shrink-0" />
				<input
					bind:this={input}
					bind:value={query}
					class="parasol-markup-font-search text-body h-8 min-w-0 flex-1 bg-transparent"
					placeholder={fonts.length ? `Search ${fonts.length.toLocaleString()} fonts` : 'Search fonts'}
					spellcheck="false"
					autocomplete="off"
					{...comboboxProps({ listId, activeIndex: active, label: 'Search fonts' })}
					{oninput}
					{onkeydown}
					onblur={(e) => {
						if (!(e.relatedTarget instanceof Node && e.currentTarget.closest('.parasol-markup-fonts')?.contains(e.relatedTarget))) close(false);
					}}
					data-testid="markup-font-search"
				/>
				{#if query}
					<Button variant="ghost" size="icon-xs" aria-label="Clear search" onclick={() => ((query = ''), input?.focus())}>
						<ParasolIcon name="lucide:x" />
					</Button>
				{/if}
			</div>
			<div
				bind:this={list}
				class="max-h-64 overflow-y-auto p-1"
				{...listboxProps({ id: listId, label: 'Fonts' })}
				{onscroll}
				{@attach listFade()}
				{@attach pointerIntent({ onhover: (row) => (active = Number(row.id.slice(`${listId}-option-`.length))), resetOn: query })}
			>
				{#each visible as f, i (f.family)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						class="parasol-markup-font flex items-center gap-2 rounded-md px-2 py-1"
						{...optionProps(listId, i, { selected: i === active })}
						onpointerdown={(e) => e.preventDefault()}
						onclick={() => pick(f.family)}
					>
						<span {@attach nameFont(f.family)} class="text-body min-w-0 flex-1 truncate" style:font-family="'{f.family}', system-ui">{f.family}</span>
						<span class="text-caption text-muted-foreground shrink-0">{CATEGORY[f.category] ?? ''}</span>
						<ParasolIcon name="lucide:check" class="size-3.5 shrink-0 {f.family === value ? '' : 'invisible'}" />
					</div>
				{:else}
					<div class="text-body text-muted-foreground px-2 py-6 text-center">{fonts.length ? 'No fonts match' : 'Loading fonts…'}</div>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.parasol-markup-font {
		cursor: default;
	}
	.parasol-markup-font[data-highlight] {
		background: var(--parasol-tint-hover);
	}
	.parasol-markup-font-search:focus-visible {
		box-shadow: none;
	}
</style>
