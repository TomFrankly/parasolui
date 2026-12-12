<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { menuLabelClass } from "../menu/menu.variants.js";
	import type { ComponentProps } from "svelte";

	let {
		ref = $bindable(null),
		class: className,
		inset,
		...restProps
	}: ComponentProps<typeof DropdownMenuPrimitive.GroupHeading> & {
		/** Indents the heading to line up with rows that have an icon. */
		inset?: boolean;
	} = $props();
</script>

<DropdownMenuPrimitive.GroupHeading
	bind:ref
	data-slot="dropdown-menu-group-heading"
	data-inset={inset}
	class={cn(menuLabelClass, "data-inset:pl-[calc(var(--parasol-menu-item-px)*2+var(--parasol-menu-icon))]", className)}
	{...restProps}
/>
