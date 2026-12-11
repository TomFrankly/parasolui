<!-- The Theme menu inside another layer (`?in=dialog|popover|menu` in theme.ts), for theme-menu.spec.ts: a key or press meant for the menu stays with it. -->
<script lang="ts">
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import * as Dialog from '@parasolui/ui/dialog'
	import * as Popover from '@parasolui/ui/popover'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'
	import type { ThemeState } from '@parasolui/ui/theme'

	let { theme, kind }: { theme: ThemeState; kind: 'dialog' | 'popover' | 'menu' } = $props()
	let open = $state(false)
</script>

{#if kind === 'dialog'}
	<Dialog.Root bind:open>
		<Dialog.Trigger>
			{#snippet child({ props })}<Button {...props} data-testid="outer-open">Outer</Button>{/snippet}
		</Dialog.Trigger>
		<Dialog.Content data-testid="outer">
			<Dialog.Title>Outer</Dialog.Title>
			<ThemeMenu {theme} align="start" />
			<Button data-testid="inside">Inside</Button>
		</Dialog.Content>
	</Dialog.Root>
{:else if kind === 'popover'}
	<Popover.Root bind:open>
		<Popover.Trigger>
			{#snippet child({ props })}<Button {...props} data-testid="outer-open">Outer</Button>{/snippet}
		</Popover.Trigger>
		<Popover.Content data-testid="outer">
			<ThemeMenu {theme} align="start" />
			<Button data-testid="inside">Inside</Button>
		</Popover.Content>
	</Popover.Root>
{:else}
	<DropdownMenu.Root bind:open>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}<Button {...props} data-testid="outer-open">Outer</Button>{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content data-testid="outer">
			<ThemeMenu {theme} align="start" />
			<DropdownMenu.Item>Inside</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/if}
