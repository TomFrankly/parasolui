<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		value = $bindable(""),
		class: className,
		look = "kit",
		...restProps
	}: TabsPrimitive.RootProps & {
		/** Parasol UI: "parasol" drops the kit classes and uses `class` as given (see tabs-list.variants.ts). */
		look?: "kit" | "parasol";
	} = $props();
</script>

<TabsPrimitive.Root
	bind:ref
	bind:value
	data-slot="tabs"
	class={look === "parasol" ? className : cn("gap-2 group/tabs flex data-horizontal:flex-col", className)}
	{...restProps}
/>
