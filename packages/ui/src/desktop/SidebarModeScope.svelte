<!--
  Sets the sidebar mode for what's inside it, so rows render as they would in that mode. The rail's
  folder menu (SidebarItem) draws its rows inside one set to 'open', with their labels.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { setSidebarMode, type SidebarMode } from './sidebar'

	let { mode, children }: { mode: SidebarMode; children: Snippet } = $props()
	setSidebarMode(() => mode)
</script>

{@render children()}
