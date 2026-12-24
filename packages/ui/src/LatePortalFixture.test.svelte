<script lang="ts">
	import { DropdownMenu as BitsMenu } from 'bits-ui'
	import { Combobox } from './components/combobox'
	import * as ContextMenu from './components/context-menu'
	import * as Dialog from './components/dialog'
	import * as DropdownMenu from './components/dropdown-menu'
	import * as Popover from './components/popover'
	import * as Select from './components/select'
	import * as Tooltip from './components/tooltip'

	import { onMount } from 'svelte'

	/** `mounted`: what's open once the page has mounted. */
	let { open = $bindable({}), kept = false, mounted }: { open?: Record<string, boolean>; kept?: boolean; mounted?: () => Record<string, boolean> } = $props()
	onMount(() => {
		if (mounted) open = mounted()
	})
	const box = (k: string): { get: () => boolean; set: (v: boolean) => void } => ({ get: () => !!open[k], set: (v) => void (open[k] = v) })
	const menu = box('menu'), popover = box('popover'), select = box('select'), combobox = box('combobox'), tooltip = box('tooltip')
	const dialog = box('dialog'), surface = box('surface'), app = box('app')
</script>

<DropdownMenu.Root bind:open={menu.get, menu.set}>
	<DropdownMenu.Trigger data-testid="menu">Menu</DropdownMenu.Trigger>
	<DropdownMenu.Content data-is="menu">
		<DropdownMenu.Item>Row</DropdownMenu.Item>
		<DropdownMenu.Sub><DropdownMenu.SubTrigger data-testid="sub">More</DropdownMenu.SubTrigger><DropdownMenu.SubContent data-is="sub"><DropdownMenu.Item>Deep</DropdownMenu.Item></DropdownMenu.SubContent></DropdownMenu.Sub>
	</DropdownMenu.Content>
</DropdownMenu.Root>
<Popover.Root bind:open={popover.get, popover.set}>
	<Popover.Trigger data-testid="popover">Popover</Popover.Trigger>
	<Popover.Content data-is="popover" forceMount={kept || undefined}>Words</Popover.Content>
</Popover.Root>
<Select.Root type="single" bind:open={select.get, select.set}>
	<Select.Trigger data-testid="select" aria-label="Select">a</Select.Trigger>
	<Select.Content data-is="select"><Select.Item value="a" label="A" /></Select.Content>
</Select.Root>
<Combobox trigger="select" bind:open={combobox.get, combobox.set} triggerProps={{ 'aria-label': 'Combobox', 'data-testid': 'combobox' }} items={['a', 'b']} key={(x) => x} label={(x) => x} listLabel="Letters" onSelect={() => {}} />
<Tooltip.Provider><Tooltip.Root bind:open={tooltip.get, tooltip.set}><Tooltip.Trigger data-testid="tooltip">Tip</Tooltip.Trigger><Tooltip.Content data-is="tooltip">Words</Tooltip.Content></Tooltip.Root></Tooltip.Provider>
<Dialog.Root bind:open={dialog.get, dialog.set}><Dialog.Trigger data-testid="dialog">Dialog</Dialog.Trigger><Dialog.Content data-is="dialog"><Dialog.Title>Title</Dialog.Title></Dialog.Content></Dialog.Root>
<Dialog.Root bind:open={surface.get, surface.set}><Dialog.Trigger data-testid="surface">Surface</Dialog.Trigger><Dialog.Content look="surface" data-is="surface"><Dialog.Title>Title</Dialog.Title></Dialog.Content></Dialog.Root>
<!-- An app's own Bits root round the kit's content, inside a kit menu that is closed. -->
<ContextMenu.Root>
	<BitsMenu.Root bind:open={app.get, app.set}><BitsMenu.Trigger data-testid="app">App</BitsMenu.Trigger><DropdownMenu.Content data-is="app"><DropdownMenu.Item>Row</DropdownMenu.Item></DropdownMenu.Content></BitsMenu.Root>
</ContextMenu.Root>
