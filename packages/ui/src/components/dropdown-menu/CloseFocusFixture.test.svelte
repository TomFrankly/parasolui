<!-- A menu whose Rename opens an InlineEdit, which takes the focus as it mounts: before the menu in the page, or after it. -->
<script lang="ts">
	import { InlineEdit } from '../inline-edit'
	import * as DropdownMenu from './index.js'
	let { after = false }: { after?: boolean } = $props()
	let renaming = $state(false)
</script>

{#snippet name()}<InlineEdit value="Notes" label="Name" bind:editing={renaming} oncommit={() => {}} />{/snippet}

{#if renaming && !after}{@render name()}{/if}
<DropdownMenu.Root>
	<DropdownMenu.Trigger>Options</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<DropdownMenu.Item onSelect={() => (renaming = true)}>Rename</DropdownMenu.Item>
		<DropdownMenu.Item>Duplicate</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
{#if renaming && after}{@render name()}{/if}
