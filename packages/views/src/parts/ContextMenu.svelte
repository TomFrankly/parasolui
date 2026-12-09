<!--
  The view's right-click menu: the kit ContextMenu, opened from `vm.menu`, which the
  layouts set on a right-click, ⇧F10, the ContextMenu key or the table grip (each knows its own row,
  value and point).
-->
<script lang="ts">
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import type { ViewModel } from '../view-model.svelte'
	import RowActions from './RowActions.svelte'
	let { vm }: { vm: ViewModel } = $props()
	const at = $derived(vm.menu && { at: { x: vm.menu.x, y: vm.menu.y }, value: vm.menu, keyboard: vm.menu.keyboard })
</script>

<ContextMenu.Root open={!!vm.menu} onOpenChange={(o) => !o && (vm.menu = null)}>
	<ContextMenu.Open {at} />
	<ContextMenu.Content class="min-w-56" data-testid="context-menu">
		{#if vm.menu}<RowActions {vm} row={vm.menu.row} field={vm.menu.field} />{/if}
	</ContextMenu.Content>
</ContextMenu.Root>
