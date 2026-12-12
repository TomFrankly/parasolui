<!--
  A real DesktopShell (fill="parent") inside the catalog's own. Nesting is safe as long as nothing
  inside the inner shell has a shellTooltip: the outer shell's tooltip host would draw the tip too.
  So the sidebar here has no rail button and no rail mode.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DesktopShell, PageHeader, Prose, Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { Switch } from '@parasolui/ui/switch'

	const toaster = createToaster()
	const pages: { id: string; label: string; icon: IconName; text: string }[] = [
		{ id: 'mail', label: 'Mail', icon: 'lucide:mail', text: 'The main area is the shell’s children. It takes the room the sidebar leaves.' },
		{ id: 'files', label: 'Files', icon: 'lucide:folder', text: 'Everything inside the shell reads the desktop sizes: rows, controls, type.' },
		{ id: 'settings', label: 'Settings', icon: 'lucide:settings', text: 'Menus, dialogs and toasts opened in here draw in the shell’s own layer.' },
	]
	let page = $state('mail')
	let bar = $state(false)
	const current = $derived(pages.find((p) => p.id === page) ?? pages[0])
</script>

{#snippet barTitle()}Acme · {current.label}{/snippet}

<div class="flex flex-col gap-2">
	<div class="h-64 overflow-hidden rounded-lg border border-border">
		<DesktopShell fill="parent" stack embedded titleBar={bar ? barTitle : false}>
			{#snippet sidebar()}
				<Sidebar title="Acme" collapsible={false}>
					<SidebarSection label="Workspace">
						{#each pages as p (p.id)}
							<SidebarItem icon={p.icon} label={p.label} active={page === p.id} onclick={() => (page = p.id)} />
						{/each}
					</SidebarSection>
				</Sidebar>
			{/snippet}

			<PageHeader title={current.label} level={2} sidebarToggle>
				{#snippet actions()}
					<Button size="sm" onclick={() => toaster.success(`${current.label} saved`)}>Save</Button>
				{/snippet}
			</PageHeader>
			<div class="p-4"><Prose>{current.text}</Prose></div>

			{#snippet overlay()}
				<Toaster {toaster} hotkeys={false} />
			{/snippet}
		</DesktopShell>
	</div>
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={bar} /> Title bar</label>
	<p class="text-label text-muted-foreground">A second shell in a box, with <code>fill="parent"</code>. Pick a sidebar row, then press Save: the toast sits in the shell’s overlay slot, at the bottom of the box. An app has one shell, with <code>fill="window"</code>. Turn on Title bar for an app in its own window with no system title bar (Electron’s <code>titleBarStyle: 'hiddenInset'</code>): the strip drags the window, keeps room at its start for the traffic lights, and goes gray while another window has focus. In an app’s own shell the first Tab shows Skip to content, which moves focus past the sidebar to the main area; this one, inside the catalog’s shell, leaves that to the outer one.</p>
</div>
