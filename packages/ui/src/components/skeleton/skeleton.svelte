<script lang="ts">
	// Parasol UI: a loading placeholder bar. Size it with classes (`h-3 w-24`) or `width`/`height`;
	// it pulses softly and holds still with reduced motion.
	import type { HTMLAttributes } from "svelte/elements";
	import { cn, type WithElementRef } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		width,
		height,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLSpanElement>> & { width?: string; height?: string } = $props();
</script>

<span
	bind:this={ref}
	aria-hidden="true"
	data-slot="skeleton"
	class={cn("block h-3 w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none", className)}
	style:width
	style:height
	{...restProps}
></span>
