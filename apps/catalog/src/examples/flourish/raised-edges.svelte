<!-- Raised edges: the edge options on the real SettingsDialog, a menu, a popover and dialog-danger's well. The switchers set <html data-parasol-raised-edge> and data-parasol-well-edge while this example is open. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl, SettingRow, SettingsDialog, type SettingsPage } from '@parasolui/ui/desktop'
	import * as Dialog from '@parasolui/ui/dialog'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import * as Popover from '@parasolui/ui/popover'
	import { Switch } from '@parasolui/ui/switch'

	let edge = $state('none')
	let well = $state('none')
	let settings = $state(false)
	let deleting = $state(false)
	let sync = $state(true)

	// Page-wide while this example is open: dialogs and menus are portalled to <body>.
	$effect(() => {
		const root = document.documentElement
		if (edge === 'none') root.removeAttribute('data-parasol-raised-edge')
		else root.setAttribute('data-parasol-raised-edge', edge)
		if (well === 'none') root.removeAttribute('data-parasol-well-edge')
		else root.setAttribute('data-parasol-well-edge', well)
		return () => {
			root.removeAttribute('data-parasol-raised-edge')
			root.removeAttribute('data-parasol-well-edge')
		}
	})

	const PAGES: SettingsPage[] = [
		{ id: 'general', label: 'General', icon: 'lucide:settings' },
		{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette' },
		{ id: 'shortcuts', label: 'Keyboard shortcuts', icon: 'lucide:keyboard' },
	]
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<SegmentedControl
			bind:value={edge}
			label="Edge"
			options={[
				{ value: 'none', label: 'None' },
				{ value: 'hairline', label: 'Hairline' },
				{ value: 'lit', label: 'Lit top' },
				{ value: 'rim', label: 'Rim' },
			]}
		/>
		<SegmentedControl
			bind:value={well}
			label="Wells"
			options={[
				{ value: 'none', label: 'None' },
				{ value: 'shadow', label: 'Inner shadow' },
				{ value: 'glow', label: 'Inner glow' },
			]}
		/>
	</div>
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant="secondary" onclick={() => (settings = true)}>Open Settings</Button>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} size="sm" variant="secondary">Open a menu</Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content>
				<DropdownMenu.Item>Rename</DropdownMenu.Item>
				<DropdownMenu.Item>Duplicate</DropdownMenu.Item>
				<DropdownMenu.Item>Move to…</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive">Delete</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<Popover.Root>
			<Popover.Trigger>
				{#snippet child({ props })}<Button {...props} size="sm" variant="secondary">Open a popover</Button>{/snippet}
			</Popover.Trigger>
			<Popover.Content>
				<p class="caption">A popover takes the same edge as a menu.</p>
			</Popover.Content>
		</Popover.Root>
		<Button size="sm" variant="secondary" onclick={() => (deleting = true)}>Delete…</Button>
	</div>
	<p class="caption">
		Pick an edge, then open each surface. None is today's look: dialogs and sheets are a fill and a shadow, and menus, popovers and toasts
		have a hairline. Wells are the boxes that sit into a dialog, such as the list of what a delete takes with it.
	</p>
</div>

<SettingsDialog bind:open={settings} pages={PAGES}>
	{#snippet content(page)}
		<SettingRow label="{page.label} sync" description="Keep this in step on every device."><Switch bind:checked={sync} aria-label="{page.label} sync" /></SettingRow>
	{/snippet}
</SettingsDialog>

<Dialog.Danger
	bind:open={deleting}
	level="confirm"
	title="Delete Tom’s Library?"
	description="This deletes the workspace for everyone in it."
	consequences={[
		{ icon: 'lucide:workflow', count: 38, label: 'flows' },
		{ icon: 'lucide:history', count: '12,480', label: 'captures in history' },
	]}
	keeps="Your Notion pages stay in Notion."
	actionLabel="Delete workspace"
	onconfirm={() => {}}
/>

<style>
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
