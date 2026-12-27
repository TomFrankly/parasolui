<script lang="ts" generics="T">
	// Parasol UI: not a shadcn-svelte CLI component. shadcn's combobox recipe is Popover + Command;
	// the kit has no Command, so this is Popover + a listbox (ARIA combobox pattern), drawn
	// with the shared menu look (menu.variants.ts, [data-parasol-menu] tokens). Used by the
	// dropdowns that search or pick several (RevDropdownSelect with many options, the legacy
	// Select's searchable, creatable and multiple modes). Docs: docs/shadcn.md.
	//
	// `trigger="select"` draws the kit Select's own trigger (the same classes, chevron and sizes), so
	// a dropdown that searches looks exactly like one that doesn't. It shows `triggerText`, or the
	// chosen rows' labels, or `placeholder` in the placeholder's color; `triggerProps` puts an
	// aria-label, an id or a test id on it.
	//
	//   <Combobox trigger="select" search placeholder="Pick a country" triggerProps={{ "aria-label": "Country" }} {items} … />
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import type { Snippet } from "svelte";
	import { flushSync, tick, untrack } from "svelte";
	import { listEdge, listFade, revealRow } from "../../list-fade";
	import { revealSpan } from "../../virtual";
	import { cn } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { pointerIntent } from "../../pointer-intent";
	import { waitsForTap } from "../../search-focus";
	import { searchScrollsToTop } from "../../search-scroll";
	import { focusBeside } from "../../restore-focus";
	import { clickAway } from "../../click-away";
	import { onlyOwnClicks } from "../../openMenu.js";
	import { phoneSheet } from "../../phone-sheet";
	import ParasolIcon from "../../icon.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import { Button } from "../button/index.js";
	import LatePortal from "../../LatePortal.svelte";
	import { selectTriggerClass } from "../select/trigger.variants.js";
	import {
		menuIndicatorClass,
		type MenuWidthProps,
		menuMaxWidthClass,
		menuWideMaxWidthClass,
		menuIndicatorPadClass,
		menuItemClass,
		menuLabelClass,
		menuMotionClass,
		menuOptionTextClass,
		menuPartClass,
		menuScrollClass,
		menuSplitSurfaceClass,
		menuSearchClass,
		menuSurfaceClass,
	} from "../menu/menu.variants.js";
	import { listKeyMove, moveIndex } from "../../listbox-combobox";
	import { nextComboboxIndex, typeaheadIndex } from "./combobox.keys.js";
	import { ALL, GAP_KEYS, LONG, measureAs, OVERSCAN, partsOf, widestLabels, type Measure, type Near } from "./long-list.js";

	type Side = "top" | "right" | "bottom" | "left";
	type Align = "start" | "center" | "end";

	let {
		open = $bindable(false),
		query = $bindable(""),
		items,
		key,
		label,
		selected = () => false,
		disabled = () => false,
		header = () => false,
		onSelect,
		closeOnSelect = true,
		search = false,
		searchPlaceholder = "Find an option",
		emptyText = "No options",
		listLabel,
		multiple = false,
		side = "bottom",
		align = "start",
		sideOffset = 4,
		customAnchor,
		class: className,
		wide = false,
		style,
		trigger,
		triggerText,
		placeholder = "Select an option",
		size = "default",
		triggerProps,
		item: itemSnippet,
		evenRows = false,
		top,
		footer,
		onOpenChange,
		onHighlight,
		onListEnd,
	}: {
		/** The list is open. Bindable. */
		open?: boolean;
		/** The search text (bind it to filter `items` yourself). */
		query?: string;
		/** The rows to show, already filtered. Headers are rows `header()` marks. */
		items: T[];
		/** Returns an item's unique id, which keys its row. */
		key: (item: T) => string;
		/** A row's text: shown by default and used for its accessible name. */
		label: (item: T) => string;
		/** Which rows are chosen: they show a check. Default: none. */
		selected?: (item: T) => boolean;
		/** Which rows are off: shown but can't be picked or highlighted. Default: none. */
		disabled?: (item: T) => boolean;
		/** Which rows are group headers: shown as labels over the rows after them, never picked. Default: none. */
		header?: (item: T) => boolean;
		/** Called with the row that's picked (a click or Enter). */
		onSelect: (item: T) => void;
		/** Picking a row closes the list (not with `multiple`). Default: true. */
		closeOnSelect?: boolean;
		/** Show a search field above the list. */
		search?: boolean;
		/** The search field's placeholder. Default: 'Find an option'. */
		searchPlaceholder?: string;
		/** Shown when `items` is empty. Default: 'No options'. */
		emptyText?: string;
		/** Accessible name of the list. */
		listLabel?: string;
		/** Several rows can be chosen: the list stays open on a pick and is marked multi-select. */
		multiple?: boolean;
		/** Which side of the trigger the list opens on. Default: 'bottom'. */
		side?: Side;
		/** How the list lines up with the trigger along that side. Default: 'start'. */
		align?: Align;
		/** The gap between the trigger and the list (px). Default: 4. */
		sideOffset?: number;
		/** Anchor the list to this instead of the trigger. */
		customAnchor?: HTMLElement | null;
		/** Classes added to the list's surface. */
		class?: string;
		/** Inline styles for the list's surface. */
		style?: string;
		/**
		 * The trigger: spread `props` on your own element. Leave it out to open the list from
		 * code (`open`) next to `customAnchor`; a click on the anchor then doesn't count as an
		 * outside click, so the anchor's own toggle works.
		 */
		trigger?: Snippet<[{ props: Record<string, unknown> }]> | "select";
		/** With `trigger="select"`: the text it shows. Default: the chosen rows' labels, joined. */
		triggerText?: string;
		/** With `trigger="select"`: shown, in the placeholder's color, while nothing is chosen. Default: 'Select an option'. */
		placeholder?: string;
		/** With `trigger="select"`: its height, as Select.Trigger's: 'default' (32px) or 'sm' (28px). */
		size?: "sm" | "default";
		/** With `trigger="select"`: attributes for its button (`aria-labelledby`, `aria-label`, `id`, `disabled`, `class`, `data-testid`). An `aria-labelledby` gets the shown value added, so the name says it too. */
		triggerProps?: Record<string, unknown>;
		/** One row's content (default: its label). */
		item?: Snippet<[T, { selected: boolean; highlighted: boolean }]>;
		/**
		 * With `item`: every row is one line, and only its label makes it wider (an icon before the label,
		 * say). A list of more than 150 options then draws the ones near its scroll position, as it does
		 * with its own rows. Without this, a list with `item` draws them all. Default: false.
		 */
		evenRows?: boolean;
		/** Above the search field (a list title). */
		top?: Snippet;
		/** Below the list, inside the surface (e.g. a create row the caller handles). */
		footer?: Snippet;
		/** Called when the list opens or closes, with its new state. */
		onOpenChange?: (open: boolean) => void;
		/**
		 * The highlighted row changed: `how` says whether the keys moved it, the pointer did, or the
		 * list did (it opened, or its rows or search changed). For trying a row before it's picked.
		 */
		onHighlight?: (item: T | null, how: "keys" | "pointer" | "list") => void;
		/** The list was scrolled (or the keys moved) near its end: for loading more rows. */
		onListEnd?: () => void;
	} & MenuWidthProps = $props();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	// What the select-style trigger shows. While a search filters `items` the chosen rows may be
	// out of them: the trigger keeps what it showed before the search.
	let chosenBefore = "";
	const chosenText = $derived.by(() => {
		if (triggerText !== undefined) return triggerText;
		if (query.trim()) return chosenBefore;
		chosenBefore = items.filter((row) => !header(row) && selected(row)).map(label).join(", ");
		return chosenBefore;
	});

	const uid = $props.id();
	const listId = `${uid}-list`;
	const optionId = (index: number) => `${uid}-opt-${index}`;

	let highlighted = $state(-1);
	/** The highlighted index as one flag a row, so moving it wakes the row it left and the one it reached, not all of them. */
	const lit: Record<number, boolean> = $state({});

	function highlight(index: number, how: "keys" | "pointer" | "list") {
		if (index === highlighted && how !== "list") return;
		if (index !== highlighted) {
			lit[highlighted] = false;
			lit[index] = true;
			highlighted = index;
		}
		onHighlight?.(index >= 0 ? (items[index] ?? null) : null, how);
		if (how === "keys" && index >= items.length - 5) onListEnd?.();
	}

	function onListScroll() {
		if (listEl && listEl.scrollTop + listEl.clientHeight > listEl.scrollHeight - 200) onListEnd?.();
		look();
	}
	let listEl: HTMLElement | null = $state(null);
	let inputEl: HTMLInputElement | null = $state(null);
	let typeahead = "";
	let closedByKeyboard = false;
	/** Set when Tab (or ⇧Tab) closed the list: focus moves on from the trigger, as Tab would, instead of back to it. */
	let tabbedFrom: { trigger: HTMLElement; back: boolean; content: HTMLElement | null } | null = null;
	let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

	const headerId = (index: number) => `${uid}-hdr-${index}`;

	// A header row opens a section: its rows go in a role=group named by the header, so a screen
	// reader hears "Recent, group" (the listbox holds only options and groups). Rows before the
	// first header stay ungrouped.
	const sections = $derived.by(() => {
		const out: { header: number; rows: number[] }[] = [];
		items.forEach((row, index) => {
			if (header(row)) out.push({ header: index, rows: [] });
			else if (out.length) out[out.length - 1].rows.push(index);
			else out.push({ header: -1, rows: [index] });
		});
		return out;
	});

	/** The options in all the sections: each says which of them it is, as a browser counts them in a whole list. */
	const optionCount = $derived(sections.reduce((n, section) => n + section.rows.length, 0));

	// A long list draws the options near its scroll position and the highlighted one, with gaps for
	// the rest. Only with rows that are all one line, and as wide as their labels: the kit's own, or
	// an app's that says so (`evenRows`).
	const long = $derived((!itemSnippet || evenRows) && items.length > LONG);
	let near = $state.raw<Near>({ from: 0, to: 2 * OVERSCAN });
	/** An option's height, px, until one is measured. */
	let rowH = $state(28);
	/** Each header's height, px, in the order of `sections` (0 for the rows before the first). */
	let headerH = $state.raw<number[]>([]);
	/** How far down the list each section's first option is. */
	const tops = $derived.by(() => {
		let at = 0;
		return sections.map((section, i) => {
			const top = at + (section.header < 0 ? 0 : (headerH[i] ?? rowH));
			at = top + section.rows.length * rowH;
			return top;
		});
	});
	/** The highlighted option when it's out of the part drawn near the scroll position: it's drawn too, for `aria-activedescendant`. */
	const far = $derived.by(() => {
		if (!long || highlighted < 0) return -1;
		const at = sections.findLastIndex((section) => section.rows.length > 0 && section.rows[0] <= highlighted);
		if (at < 0) return -1;
		const top = tops[at] + (highlighted - sections[at].rows[0]) * rowH;
		return top + rowH > near.from && top < near.to ? -1 : highlighted;
	});
	let holdEl: HTMLElement | null = $state(null);

	/** Draws what's near the scroll position, once that's half the overscan from where it was. */
	function look() {
		if (!long || !listEl) return;
		const { scrollTop, clientHeight } = listEl;
		const bottom = scrollTop + clientHeight;
		if (Math.max(0, scrollTop - OVERSCAN / 2) >= near.from && bottom + OVERSCAN / 2 <= near.to) return;
		near = { from: Math.max(0, scrollTop - OVERSCAN), to: bottom + OVERSCAN };
	}
	function measure() {
		const height = (el: Element | null | undefined) => (el ? parseFloat(getComputedStyle(el).height) || 0 : 0);
		rowH = height(holdEl?.firstElementChild) || rowH;
		const headers = sections.map((section) => (section.header < 0 ? 0 : height(document.getElementById(headerId(section.header)))));
		if (headers.some((h, i) => h !== headerH[i])) headerH = headers;
		look();
	}
	let measureText = $state.raw<Measure | null>(null);
	const charWidths = new Map<string, number>();
	/** The rows that make a long list as wide as if it drew every option. Always of the rows there are now: `label` may know no others. */
	const widest = $derived.by(() => {
		if (!long) return [];
		const options = items.filter((row) => !header(row));
		return measureText ? widestLabels(options.map(label), measureText, charWidths).map((at) => options[at]) : options.slice(0, 1);
	});
	$effect(() => {
		if (!long || !holdEl) return;
		void widest;
		untrack(() => {
			measureText ??= measureAs(holdEl!.querySelector("[data-slot=menu-item-text]") ?? holdEl!);
			measure();
		});
	});
	/** On a row that only holds the width: it can't be found by an id or a test id. */
	const unnamed = (row: T) => (el: HTMLElement) => {
		void row;
		el.querySelectorAll("[id], [data-testid]").forEach((e) => (e.removeAttribute("id"), e.removeAttribute("data-testid")));
	};
	/** On the list and on one option while the list is long: a new size of either is measured. */
	const resized = (el: HTMLElement) => {
		if (typeof ResizeObserver === "undefined") return;
		const sizes = new ResizeObserver(() => {
			const at = listEl?.scrollTop;
			const [was, headers] = [rowH, headerH];
			measure();
			if (!listEl || at === undefined || (rowH === was && headerH === headers)) return;
			// The gaps take their new heights without moving the list, as if every option was in it.
			flushSync();
			listEl.scrollTop = at;
			look();
		});
		sizes.observe(el);
		return () => sizes.disconnect();
	};

	const selectable = (index: number) => {
		const row = items[index];
		return row !== undefined && !header(row) && !disabled(row);
	};

	function firstHighlight() {
		const first = nextComboboxIndex(items.length, -1, 1, selectable);
		// A search starts on the first match (the list is back at its top, design rule 22).
		if (query.trim()) return first;
		const chosen = items.findIndex((row, i) => selectable(i) && selected(row));
		return chosen >= 0 ? chosen : first;
	}

	// Each time it opens, or the rows or search change while open, start on the chosen row (else
	// the first; while searching, the first match). Callers often hand over a fresh `items` array
	// with the same rows (a re-derive, a config reload), and `selected` can change while open
	// (multiple); neither may pull the list back to the chosen row under a user who is scrolling.
	let shownRows: string | null = null;
	$effect(() => {
		if (!open) {
			shownRows = null;
			return;
		}
		const rows = items.map(key).join("\u0001") + "\u0002" + query.trim();
		if (rows === shownRows) return;
		shownRows = rows;
		highlight(firstHighlight(), "list");
		void tick().then(scrollToHighlighted);
	});

	function scrollToHighlighted() {
		if (highlighted < 0) return;
		const row = listEl?.querySelector<HTMLElement>(`#${CSS.escape(optionId(highlighted))}`);
		if (!long) return revealRow(listEl, row, '[role="option"]');
		if (!listEl || !row) return;
		// As revealRow does, where the first and last options drawn may not be the list's.
		if (!row.matches(":hover")) {
			const options = sections.filter((section) => section.rows.length);
			if (highlighted === options[0].rows[0]) listEl.scrollTop = 0;
			else if (highlighted === options.at(-1)!.rows.at(-1)) listEl.scrollTop = listEl.scrollHeight;
			else {
				const { scrollTop, clientHeight: viewport } = listEl;
				const box = listEl.getBoundingClientRect();
				const at = row.getBoundingClientRect();
				const toLayout = box.height > 0 ? listEl.offsetHeight / box.height : 1;
				const top = scrollTop + (at.top - box.top) * toLayout;
				const bottom = scrollTop + (at.bottom - box.top) * toLayout;
				const to = revealSpan({ top, bottom, scrollTop, viewport, fade: listEdge(listEl), max: listEl.scrollHeight - viewport });
				if (to !== null) listEl.scrollTop = to;
			}
		}
		look();
	}

	function choose(index: number) {
		if (!selectable(index)) return;
		onSelect(items[index]);
		if (closeOnSelect && !multiple) setOpen(false);
	}

	/**
	 * Once open, the list keeps its opening width as a minimum until it closes: filtering can
	 * widen it but never narrows it, so an end-aligned list's left edge stays put as you type.
	 */
	function holdWidth(el: HTMLElement) {
		el.style.minWidth = "";
		if (!open) return;
		const frame = requestAnimationFrame(() => (el.style.minWidth = getComputedStyle(el).width));
		return () => cancelAnimationFrame(frame);
	}

	function setOpen(next: boolean) {
		if (open === next) return;
		// The search clears as it opens, not as it closes, so the list doesn't jump back to every
		// row while it fades out.
		if (next) query = "";
		open = next;
		onOpenChange?.(next);
	}

	function move(delta: number) {
		highlight(nextComboboxIndex(items.length, highlighted, delta, selectable), "keys");
		void tick().then(scrollToHighlighted);
	}

	function onKeydown(event: KeyboardEvent) {
		closedByKeyboard = true;
		// Escape in a search with text clears it and nothing else; on an empty field it closes (rule 76).
		if (event.key === "Escape" && event.currentTarget === inputEl && query && !event.isComposing) {
			event.preventDefault();
			event.stopPropagation();
			query = "";
			return;
		}
		// Keys used in the list stay in it (an Enter that picks must not reach the app);
		// Escape goes on to Bits UI's escape layer.
		if (event.key !== "Escape" && event.key !== "Tab") event.stopPropagation();
		switch (event.key) {
			case "ArrowDown":
				event.preventDefault();
				move(1);
				return;
			case "ArrowUp":
				event.preventDefault();
				move(-1);
				return;
			case "Home":
			case "End":
				// In the search field Home/End move the caret.
				if (event.currentTarget === inputEl) return;
				event.preventDefault();
				highlight(
					event.key === "Home" ?
						nextComboboxIndex(items.length, -1, 1, selectable)
					:	nextComboboxIndex(items.length, items.length, -1, selectable),
					"keys"
				);
				void tick().then(scrollToHighlighted);
				return;
			case "Enter":
				event.preventDefault();
				choose(highlighted);
				return;
			case "Tab": {
				const content = listEl?.closest<HTMLElement>("[data-popover-content]") ?? null;
				const trigger = content?.id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(content.id)}"]`) : null;
				if (trigger) {
					event.preventDefault();
					tabbedFrom = { trigger, back: event.shiftKey, content };
				}
				setOpen(false);
				return;
			}
		}
		// PageUp / PageDown page through the list (listbox-combobox.ts); in the search field too.
		const page = listKeyMove(event);
		if (page === "pageUp" || page === "pageDown") {
			event.preventDefault();
			highlight(moveIndex(highlighted, page, items.length, { isSelectable: selectable }), "keys");
			void tick().then(scrollToHighlighted);
			return;
		}
		// Typeahead on the list when there is no search field.
		if (event.currentTarget === listEl && event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
			clearTimeout(typeaheadTimer);
			typeahead += event.key.toLowerCase();
			typeaheadTimer = setTimeout(() => (typeahead = ""), 700);
			const found = typeaheadIndex(items.map(label), typeahead, highlighted, selectable);
			if (found >= 0) {
				highlight(found, "keys");
				void tick().then(scrollToHighlighted);
			}
		}
	}
</script>

<PopoverPrimitive.Root bind:open={() => open, (next) => setOpen(next)}>
	{#if trigger === "select"}
		<PopoverPrimitive.Trigger>
			{#snippet child({ props })}
				<button
					type="button"
					{...triggerProps}
					{...props}
					data-slot="combobox-trigger"
					data-size={size}
					data-placeholder={chosenText ? undefined : ""}
					aria-labelledby={triggerProps?.["aria-labelledby"] ? `${triggerProps["aria-labelledby"]} ${uid}-value` : undefined}
					class={cn(selectTriggerClass, triggerProps?.class as string | undefined)}
				>
					<span id="{uid}-value" data-slot="select-value">{chosenText || placeholder}</span>
					<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4 pointer-events-none" />
				</button>
			{/snippet}
		</PopoverPrimitive.Trigger>
	{:else if trigger}
		<PopoverPrimitive.Trigger>
			{#snippet child({ props })}
				{@render trigger({ props })}
			{/snippet}
		</PopoverPrimitive.Trigger>
	{/if}
	<LatePortal drawn={open}>
		<PopoverPrimitive.Content
			data-slot="combobox-content"
			collisionBoundary={shellBoundary()}
			data-parasol-menu=""
			{side}
			{align}
			{sideOffset}
			{customAnchor}
			{style}
			collisionPadding={8}
			onInteractOutside={(event) => {
				if (!trigger && customAnchor && event.target instanceof Node && customAnchor.contains(event.target))
					event.preventDefault();
			}}
			onCloseAutoFocus={(event) => {
				// Tab closed it: focus moves on from the trigger (Bits would put it back on the trigger).
				const tabbed = tabbedFrom;
				tabbedFrom = null;
				if (tabbed) {
					event.preventDefault();
					if (!focusBeside(tabbed.trigger, tabbed.back, tabbed.content)) tabbed.trigger.focus();
					return;
				}
				// Without a trigger, a keyboard close returns focus to the anchor.
				if (trigger) return;
				event.preventDefault();
				if (closedByKeyboard) customAnchor?.focus({ preventScroll: true });
			}}
			onpointerdown={(event) => {
				closedByKeyboard = false;
				// With a search field, a press on anything in the surface that isn't a control (a heading,
				// a disabled row, the padding) keeps focus in the field rather than moving it to the list.
				if (inputEl && event.target instanceof Element && !event.target.closest("input, textarea, select, button, a, [contenteditable='true']"))
					event.preventDefault();
			}}
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				// Under a finger it opens on its options: the search waits for a tap.
				(waitsForTap(inputEl) ? listEl : (inputEl ?? listEl))?.focus({ preventScroll: true });
			}}
			class={cn(
				menuMotionClass,
				"z-[var(--parasol-z-menu,70)] flex max-h-[min(calc(var(--parasol-menu-max-height)+var(--parasol-menu-padding)*2+3rem),calc(var(--bits-popover-content-available-height)/var(--parasol-ui-scale,1)))] w-max min-w-[max(8rem,calc(var(--bits-popover-anchor-width)/var(--parasol-ui-scale,1)))] flex-col origin-(--bits-popover-content-transform-origin)",
				wide ? menuWideMaxWidthClass : menuMaxWidthClass,
				menuSurfaceClass,
				menuSplitSurfaceClass,
				className
			)}
			{@attach kitRoom(() => ({ side, align, sideOffset, anchor: customAnchor }))}
			{@attach paperMenu(() => customAnchor)}
			{@attach clickAway(() => setOpen(false))}
			{@attach holdWidth}
			{@attach onlyOwnClicks}
			{@attach phoneSheet({ close: () => setOpen(false) })}
		>
			{#if top}<div class={menuPartClass}>{@render top()}</div>{/if}
			{#if search}
				<div class={cn(menuPartClass, "relative pb-(--parasol-menu-padding)")}>
					<!-- Rule 76: a magnifier, the text, and an × once there is text. -->
					<span class="pointer-events-none absolute inset-y-0 start-[calc(var(--parasol-menu-item-inset)+var(--parasol-menu-item-px))] flex items-center pb-(--parasol-menu-padding) text-subtle-foreground">
						<ParasolIcon name="lucide:search" class="size-3.5" />
					</span>
					<input
						bind:this={inputEl}
						bind:value={query}
						type="search"
						autocomplete="off"
						spellcheck="false"
						role="combobox"
						aria-expanded="true"
						aria-controls={listId}
						aria-autocomplete="list"
						aria-label={listLabel ?? searchPlaceholder}
						aria-activedescendant={highlighted >= 0 ? optionId(highlighted) : undefined}
						placeholder={searchPlaceholder}
						size={1}
						class={cn(menuSearchClass, "ps-[calc(var(--parasol-menu-item-px)+1.375rem)] pe-8 [&::-webkit-search-cancel-button]:hidden")}
						onkeydown={onKeydown}
					/>
					<!-- The field is size 1, so it doesn't widen the menu; this holds the placeholder's width instead. -->
					<span aria-hidden="true" class={cn(menuSearchClass, "ps-[calc(var(--parasol-menu-item-px)+1.375rem)] pe-8 invisible block h-0 overflow-hidden whitespace-nowrap border-y-0 py-0")}>{searchPlaceholder}</span>
					{#if query}
						<span class="absolute inset-y-0 end-[calc(var(--parasol-menu-item-inset)+0.25rem)] flex items-center pb-(--parasol-menu-padding)">
							<Button
								variant="ghost"
								size="icon-xs"
								class="text-muted-foreground"
								aria-label="Clear search"
								tabindex={-1}
								onpointerdown={(event: PointerEvent) => event.preventDefault()}
								onclick={() => {
									query = "";
									inputEl?.focus();
								}}
							>
								<ParasolIcon name="lucide:x" class="size-3.5" />
							</Button>
						</span>
					{/if}
				</div>
			{/if}
			<!-- focus-ok: the highlighted option is the cursor (aria-activedescendant); it carries the ring in keyboard mode (twglobal.css) -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				bind:this={listEl}
				id={listId}
				role="listbox"
				aria-label={listLabel}
				aria-multiselectable={multiple || undefined}
				aria-activedescendant={!search && highlighted >= 0 ? optionId(highlighted) : undefined}
				tabindex={search ? -1 : 0}
				class={cn(menuScrollClass, "max-h-(--parasol-menu-max-height) outline-none")}
				onkeydown={onKeydown}
				onscroll={onListScroll}
				{@attach pointerIntent()}
				{@attach searchScrollsToTop(query)}
				{@attach listFade()}
				{@attach long && resized}
			>
				{#snippet options(rows: number[], section: number)}
					{@const heads = section + (sections[0].header < 0 ? 0 : 1)}
					{@const { parts, gaps } = partsOf(rows.length, long ? tops[section] : 0, rowH, long ? near : ALL, far < 0 ? -1 : rows.indexOf(far))}
					{#each parts as at (at < 0 ? GAP_KEYS[-at - 1] : key(items[rows[at]]))}
						{#if at < 0}
							<div role="presentation" class="[overflow-anchor:none]" style:height="{gaps[-at - 1]}px"></div>
						{:else}
							{@const index = rows[at]}
							{@const row = items[index]}
							{@const isSelected = selected(row)}
							{@const isHighlighted = lit[index] === true}
							<!-- Keys are handled on the list (aria-activedescendant); rows take the pointer. -->
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div
								id={optionId(index)}
								role="option"
								tabindex="-1"
								aria-selected={isSelected}
								aria-disabled={disabled(row) || undefined}
								aria-setsize={long ? optionCount : undefined}
								aria-posinset={long ? index - heads + 1 : undefined}
								data-slot="combobox-item"
								data-highlighted={isHighlighted ? "" : undefined}
								data-disabled={disabled(row) ? "" : undefined}
								data-selected={isSelected ? "" : undefined}
								class={cn(menuItemClass, menuOptionTextClass, menuIndicatorPadClass)}
								onpointermove={() => {
									if (selectable(index)) highlight(index, "pointer");
								}}
								onpointerdown={(event) => event.preventDefault()}
								onclick={() => choose(index)}
							>
								<span class={menuIndicatorClass}>
									{#if isSelected}<ParasolIcon name="lucide:check" />{/if}
								</span>
								<span class="flex min-w-0 flex-1 items-center gap-(--parasol-menu-item-gap)">
									{#if itemSnippet}
										{@render itemSnippet(row, { selected: isSelected, highlighted: isHighlighted })}
									{:else}
										<span class="truncate" data-slot="menu-item-text" {@attach shellTooltip({ text: label(row), truncated: true })}>{label(row)}</span>
									{/if}
								</span>
							</div>
						{/if}
					{/each}
				{/snippet}
				{#each sections as section, i (section.header < 0 ? "" : key(items[section.header]))}
					{#if section.header < 0}
						{@render options(section.rows, i)}
					{:else}
						<div role="group" aria-labelledby={headerId(section.header)}>
							<div id={headerId(section.header)} role="presentation" class={menuLabelClass}>{label(items[section.header])}</div>
							{@render options(section.rows, i)}
						</div>
					{/if}
				{:else}
					<div class="px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-(length:--parasol-menu-text) leading-(--parasol-menu-line) text-subtle-foreground">
						{emptyText}
					</div>
				{/each}
				{#if long}
					<!-- As tall as nothing: these hold the list's width, and an option's height is read from them. -->
					<div bind:this={holdEl} aria-hidden="true" class="invisible h-0 overflow-hidden">
						{#each widest as row, i (i)}
							<div class={cn(menuItemClass, menuOptionTextClass, menuIndicatorPadClass)} {@attach i === 0 && resized} {@attach unnamed(row)}>
								<span class={menuIndicatorClass}></span>
								<span class="flex min-w-0 flex-1 items-center gap-(--parasol-menu-item-gap)">
									{#if itemSnippet}
										{@render itemSnippet(row, { selected: false, highlighted: false })}
									{:else}
										<span class="truncate" data-slot="menu-item-text">{label(row)}</span>
									{/if}
								</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>
			{#if footer}<div class={menuPartClass}>{@render footer()}</div>{/if}
		</PopoverPrimitive.Content>
	</LatePortal>
</PopoverPrimitive.Root>
