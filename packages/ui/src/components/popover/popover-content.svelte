<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { restoreFocusOnClose } from "../../restore-focus";
	import { menuMotionClass } from "../menu/menu.variants.js";
	import PopoverPortal from "./popover-portal.svelte";
	import { nameDialog } from "./name-dialog";
	import { clickAway } from "../../click-away";
	import { getPopoverClose } from "./popover-close-context.js";
	import type { ComponentProps } from "svelte";
	import { keepScrollGutter } from "../../scroll-gutter";

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		side = "bottom",
		align = "center",
		// Fixed, like the kit's menus: Bits' popover defaults to absolute (preventScroll is
		// off), which the card's overflow clip (#height) cuts off at the card's bottom edge.
		strategy = "fixed",
		// A margin from the window's edges, like the menus' and tooltips': a popover that meets an
		// edge shifts or flips to stay this far inside it (Bits' default is 0, flush).
		collisionPadding = 8,
		portalProps,
		focusFallback,
		...restProps
	}: PopoverPrimitive.ContentProps & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof PopoverPortal>>;
		/** Where focus goes as it closes when what opened it is gone or hidden (Add cover, once the cover is in): else the document's first link. */
		focusFallback?: () => HTMLElement | null | undefined;
	} = $props();
	keepScrollGutter();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	// A press outside only closes it (design rule 89); it doesn't also press what's under it.
	const close = getPopoverClose();
</script>

<PopoverPortal {...portalProps}>
	<!-- The edge and shadow are the popover elevation (twglobal.css): a hairline ring, a top
	     highlight and a small layered shadow, in place of shadcn's ring-1 + shadow-md. -->
	<PopoverPrimitive.Content
		bind:ref
		data-slot="popover-content"
		collisionBoundary={shellBoundary()}
		role="dialog"
		{sideOffset}
		{side}
		{align}
		{strategy}
		{collisionPadding}
		class={cn(
			menuMotionClass,
			// No taller than the room on the side it opens: when neither side has room for all of it
			// (a short window), it scrolls inside rather than running off the window's edge, as the
			// menus do. Bits' room is in screen px; the kit's UI scale zooms the content.
			"max-h-[calc(var(--bits-popover-content-available-height)/var(--parasol-ui-scale,1))] overflow-y-auto",
			"bg-popover text-popover-foreground flex flex-col gap-2.5 rounded-lg p-2.5 text-body shadow-(--parasol-elevation-popover-ring) z-[var(--parasol-z-menu,70)] w-72 origin-(--bits-popover-content-transform-origin) outline-hidden",
			className
		)}
		{@attach kitRoom(() => ({ side, align, sideOffset }))}
		{@attach paperMenu(() => restProps.customAnchor)}
		{@attach restoreFocusOnClose({ fallback: () => focusFallback?.() })}
		{@attach nameDialog()}
		{@attach clickAway(close ? () => close() : false)}
		{...restProps}
	/>
</PopoverPortal>
