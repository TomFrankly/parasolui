<!--
  User-created text in a menu row (a view's, property's, option's or page's name): one line that
  ends in "…" when the menu is at its widest (20rem, rule 115), with the whole text in a tooltip
  only while it's cut. Kit labels are short enough to fit and don't need it.

    <DropdownMenu.Item><ParasolIcon name="lucide:pencil" />Rename “<DropdownMenu.ItemText text={view.name} />”</DropdownMenu.Item>
-->
<script lang="ts">
	import { cn } from "../../utils.js";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";

	let { text, class: className }: { text: string; class?: string } = $props();
</script>

<span class={cn("min-w-0 truncate", className)} data-slot="menu-item-text" {@attach shellTooltip({ text, truncated: true })}>{text}</span>
