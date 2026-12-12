<script lang="ts">
	import { buttonVariants } from "../button/index.js";
	import { cn } from "../../utils.js";
	import { Calendar as CalendarPrimitive } from "bits-ui";

	let {
		ref = $bindable(null),
		class: className,
		// Parasol UI: `look="parasol"` drops the upstream classes and uses only `class` (the date picker's look).
		look = "kit",
		...restProps
	}: CalendarPrimitive.DayProps & {
		/** `parasol` drops the kit classes and uses only `class` (the date picker's look). Default: 'kit'. */
		look?: "kit" | "parasol";
	} = $props();
</script>

<CalendarPrimitive.Day
	bind:ref
	class={look === "parasol" ? className : cn(
		buttonVariants({ variant: "ghost" }),
		"flex size-(--cell-size) flex-col items-center justify-center gap-1 p-0 leading-none font-normal whitespace-nowrap select-none",
		// Parasol UI: today is its number in red and bold with no fill, quieter than the chosen day (the date picker's and the calendar view's today).
		"[&[data-today]:not([data-selected])]:text-destructive-text [&[data-today]:not([data-selected])]:font-semibold [&[data-today][data-disabled]]:text-muted-foreground",
		"data-[selected]:bg-primary dark:data-[selected]:hover:bg-accent/50 data-[selected]:text-primary-foreground",
		// Outside months
		"[&[data-outside-month]:not([data-selected])]:text-muted-foreground [&[data-outside-month]:not([data-selected])]:hover:text-accent-foreground",
		// Disabled
		"data-[disabled]:text-muted-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
		// Unavailable
		"data-[unavailable]:text-muted-foreground data-[unavailable]:line-through",
		// hover
		"dark:hover:text-accent-foreground",
		// focus
		"parasol-focus-inset focus:relative",
		// inner spans
		"[&>span]:text-label [&>span]:opacity-70",
		className
	)}
	{...restProps}
/>
