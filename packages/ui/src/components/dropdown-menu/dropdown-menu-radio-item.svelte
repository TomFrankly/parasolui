<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";
	import {
		menuIndicatorClass,
		menuIndicatorPadClass,
		menuActionTextClass,
		menuItemClass,
	} from "../menu/menu.variants.js";

	let {
		ref = $bindable(null),
		class: className,
		children: childrenProp,
		closeOnSelect = false,
		indicator = "check",
		...restProps
	}: WithoutChild<DropdownMenuPrimitive.RadioItemProps> & {
		/** Parasol UI: "check" (the default) shows the picked row's check; "none" leaves the indicator to the row's own content. */
		indicator?: "check" | "none";
	} = $props();
</script>

<!-- Parasol UI: in a menu, a radio row has the same text color as its other rows (action, checkbox,
	submenu rows), so a group of choices ("Open in": Side peek, Center peek, Full page) doesn't stand
	out brighter than the rest. Select and Combobox, lists of options only, keep body text. -->
<DropdownMenuPrimitive.RadioItem
	bind:ref
	{closeOnSelect}
	data-slot="dropdown-menu-radio-item"
	class={cn(
		menuItemClass,
		menuActionTextClass,
		indicator === "check" && menuIndicatorPadClass,
		"data-inset:pl-[calc(var(--parasol-menu-item-px)*2+var(--parasol-menu-icon))]",
		className
	)}
	{...restProps}
>
	{#snippet children({ checked })}
		{#if indicator === "check"}
			<span class={menuIndicatorClass} data-slot="dropdown-menu-radio-item-indicator">
				<!-- The current choice is a check, as in macOS and Notion menus and the kit Select. -->
				{#if checked}
					<ParasolIcon name="lucide:check" />
				{/if}
			</span>
		{/if}
		{@render childrenProp?.({ checked })}
	{/snippet}
</DropdownMenuPrimitive.RadioItem>
