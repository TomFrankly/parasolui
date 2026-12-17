<script lang="ts" module>
	export const also = ['part:sidebarsection', 'part:sidebarmode']
</script>

<!--
  A Sidebar in a small DesktopShell of its own (fill="parent"), so it takes the catalog's look:
  with Floating or Inset the main area is a card, and hiding the sidebar shows how its button
  moves into the card's header.
-->
<script lang="ts">
	import { DesktopShell, ListHeader, Prose, Sidebar, SidebarItem, SidebarSection, shellTooltip, type SidebarCollapse, type SidebarMode } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'
	import type { IconName } from '@parasolui/ui/icon'
	import type { Hue } from '@parasolui/ui/tag'
	import Code from '../../example/Code.svelte'

	let mode = $state<SidebarMode>('open')
	let collapse = $state<SidebarCollapse>('rail')
	let view = $state('All mail')
	// On a phone the shell stacks its screens and the sidebar never collapses, so the choice goes.
	let narrow = $state(false)

	const COLLAPSE: { value: SidebarCollapse; label: string }[] = [
		{ value: 'rail', label: 'Icon rail' },
		{ value: 'hidden', label: 'Hidden' },
	]
	// Changing what it collapses to while collapsed moves it there.
	$effect(() => {
		const to = collapse
		if (mode !== 'open') mode = to
	})
	const library: { label: string; icon: IconName; count?: number }[] = [
		{ label: 'All mail', icon: 'lucide:mail', count: 48 },
		{ label: 'Sent', icon: 'lucide:send' },
		{ label: 'Archive', icon: 'lucide:archive', count: 312 },
	]
	const labels: { label: string; hue: Hue }[] = [
		{ label: 'Work', hue: 'blue' },
		{ label: 'Family', hue: 'green' },
	]
</script>

<div class="flex flex-col gap-2">
	<div class="h-72 overflow-hidden rounded-lg border border-border">
		<DesktopShell fill="parent" stack embedded bind:narrow>
			{#snippet sidebar()}
				<Sidebar title="Mail" label="Example sidebar" id="catalog-example" {collapse} bind:mode>
					<SidebarSection label="Library">
						{#each library as item (item.label)}
							<SidebarItem icon={item.icon} label={item.label} count={item.count} active={view === item.label} onclick={() => (view = item.label)} />
						{/each}
					</SidebarSection>
					<SidebarSection label="Labels">
						{#snippet actions()}
							<DropdownMenu.Root>
								<DropdownMenu.Trigger>
									{#snippet child({ props })}
										<Button {...props} size="icon-xs" variant="ghost" aria-label="Label options" data-testid="labels-options" {@attach shellTooltip('Label options')}><ParasolIcon name="lucide:ellipsis" /></Button>
									{/snippet}
								</DropdownMenu.Trigger>
								<DropdownMenu.Content align="start">
									<DropdownMenu.Item onSelect={() => (view = 'New label')}><ParasolIcon name="lucide:plus" />New label</DropdownMenu.Item>
									<DropdownMenu.Item onSelect={() => (view = 'Manage labels')}><ParasolIcon name="lucide:settings-2" />Manage labels</DropdownMenu.Item>
								</DropdownMenu.Content>
							</DropdownMenu.Root>
						{/snippet}
						{#each labels as item (item.label)}
							<SidebarItem hue={item.hue} label={item.label} active={view === item.label} onclick={() => (view = item.label)} />
						{/each}
					</SidebarSection>
					<SidebarSection label="Drafts" hideInRail>
						<SidebarItem label="Trip plan" active={view === 'Trip plan'} onclick={() => (view = 'Trip plan')} />
					</SidebarSection>
				</Sidebar>
			{/snippet}

			<ListHeader title={view} sidebarToggle>
				{#snippet actions()}
					{#if !narrow}
						<Select.Root type="single" bind:value={collapse}>
							<Select.Trigger size="sm" aria-label="Collapses to">Collapses to: {COLLAPSE.find((o) => o.value === collapse)?.label}</Select.Trigger>
							<Select.Content align="end">
								{#each COLLAPSE as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				{/snippet}
			</ListHeader>
			<div class="p-4"><Prose tone="muted">Press the button in the sidebar’s head. Pick what it collapses to: an icon rail, or hidden, where its button moves into this header.</Prose></div>
		</DesktopShell>
	</div>
	<p class="text-label text-muted-foreground">
		In a rail each section label turns into a divider, a row’s label becomes its tooltip, and the Drafts section (no icons, <code>hideInRail</code>) goes. Point at the Labels heading for its ⋯ menu (a section’s <code>actions</code>; always shown on a touch screen, none in a rail). Hidden, the button slides into the main area’s header as the sidebar closes (a header’s <code>sidebarToggle</code>, or <code>SidebarToggle</code>), and with Floating or Inset the card takes the room. While it’s hidden, point at the window’s left edge or the header’s button and it flies out over the page; it goes again when the pointer leaves, and its own button keeps it open (<code>flyout={'{'}false{'}'}</code> turns that off: only the button, the shortcut or a command brings it back). Drag the sidebar’s edge to resize it (arrow keys on the focused edge, double-click to reset); with an <code>id</code> the width is remembered.
	</p>
	<Code
		code={`import { DesktopShell, ListHeader, Sidebar, SidebarSection, SidebarItem, type SidebarMode } from '@parasolui/ui/desktop'

let mode = $state<SidebarMode>('open') // 'rail' or 'hidden' when collapsed

<DesktopShell>
	{#snippet sidebar()}
		<Sidebar title="Mail" collapse="hidden" bind:mode>   <!-- collapse="rail" (default): an icon rail -->
		<!-- keys={['Mod+\\']}: a shortcut that hides and shows it; flyout={false}: no parasol-out while hidden -->
			<SidebarSection label="Library">
				<SidebarItem icon="lucide:mail" label="All mail" count={48} active />
			</SidebarSection>
		</Sidebar>
	{/snippet}
	<ListHeader title="All mail" sidebarToggle />            <!-- the hidden sidebar's button -->
</DesktopShell>`}
	/>
</div>
