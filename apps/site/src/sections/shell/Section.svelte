<!--
  The landing page's Desktop shell section: the kit's app shell in its four looks (Flush,
  Floating, Inset, Islands), picked with a switcher above a small, real shell. The shell is a
  projects app: a resizable sidebar that collapses to a rail, a list of tasks, and a details pane
  docked beside it. It fills the box it's mounted in. The look is put on the shell's own frame (a
  look root), so the page and its other shells keep theirs.
-->
<script lang="ts">
	import {
		DesktopShell,
		DetailFields,
		DockPane,
		ListHeader,
		ListPane,
		ListRow,
		PageHeader,
		SegmentedControl,
		Sidebar,
		SidebarItem,
		SidebarSection,
		StatusBadge,
		shellTooltip,
		type DetailField,
		type SidebarMode,
	} from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import type { Look } from '@parasolui/ui/look'
	import { PROJECTS, TASKS, countOf, nameOf, projectOf, tasksIn, type Status, type Task, type ViewId } from './data'
	import { ISLANDS, scopedAppearance } from './scoped.svelte'
	type Layout = 'flush' | 'float' | 'inset' | 'islands'
	// The kit's layouts, by the kit's names (LOOK_LEVELS.layout in @parasolui/ui/look).
	const LOOKS: { value: Layout; label: string }[] = [
		{ value: 'flush', label: 'Flush' },
		{ value: 'float', label: 'Floating' },
		{ value: 'inset', label: 'Inset' },
		{ value: 'islands', label: 'Islands' },
	]
	/**
	 * This example's own theme and look (scoped.svelte.ts): the Theme menu at the sidebar's foot
	 * changes them, and they go on this box and the shell's frame only, never on the page.
	 */
	const appearance = scopedAppearance()
	const { theme, look } = appearance
	/**
	 * The switcher sets the look's layout, with the sidebar and shadow the kit gives that layout:
	 * Floating and Inset put the sidebar on the window, Flush and Islands give it back its fill, and
	 * Islands is the kit's preset, with no shadow. The rest of the look (backdrop, panels) stays.
	 */
	const layout = $derived(look.current.layout)
	function setLayout(next: Layout) {
		const was = look.current
		const patch: Partial<Look> = next === 'islands' ? { ...ISLANDS } : { layout: next, shadow: was.shadow === 'none' && was.layout === 'islands' ? 'soft' : was.shadow }
		if (next === 'flush' || next === 'islands') patch.sidebarTone = was.sidebarTone === 'window' ? 'theme' : was.sidebarTone
		look.set(patch)
	}

	// The shell's own width, not the window's: the section sits in a box on a wider page.
	let width = $state(0)
	/** Below this the sidebar starts as a rail, so the list keeps its room. */
	const RAIL_BELOW = 600
	let mode = $state<SidebarMode>('open')
	let sidebarWidth = $state(196)
	let narrow: boolean | null = null
	$effect(() => {
		if (!width) return
		const now = width < RAIL_BELOW
		if (now !== narrow) mode = now ? 'rail' : 'open'
		narrow = now
	})

	let view = $state<ViewId>('web')
	const tasks = $derived(tasksIn(view))
	let selected = $state<string | null>('t1')
	const task = $derived(TASKS.find((t) => t.id === selected) ?? null)
	let detailsOpen = $state(true)
	const detailsLabel = $derived(detailsOpen ? 'Hide details' : 'Show details')

	const TONE: Record<Status, 'ok' | 'info' | 'neutral'> = { Done: 'ok', 'In progress': 'info', 'To do': 'neutral' }

	function pick(v: ViewId) {
		view = v
		selected = tasksIn(v)[0]?.id ?? null
	}

	const fields = (t: Task): DetailField[] => [
		{ key: 'status', label: 'Status', value: t.status, icon: 'lucide:circle-dot' },
		{ label: 'Project', value: projectOf(t)?.name ?? '', icon: 'lucide:folder' },
		{ label: 'Owner', value: t.owner, icon: 'lucide:user' },
		{ label: 'Due', value: t.due, icon: 'lucide:calendar' },
	]
</script>

<!-- The sidebar's foot: the kit's Theme menu, as the demo apps have it, with the look's Options. -->
{#snippet sidebarFoot()}
	<SidebarSection>
		<ThemeMenu {theme} {look} side="right" align="end">
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" data-testid="shell-theme" />{/snippet}
		</ThemeMenu>
	</SidebarSection>
{/snippet}

<div class="shell-section {appearance.scope?.class ?? ''}" style:color-scheme={appearance.scope?.scheme}>
	<!-- The example's top bar (data-x-bar): full screen, the page's Back button sits at its start (page/expand.ts). -->
	<div class="shell-switch" data-section-controls data-x-bar>
		<!-- Wide: the four side by side. Narrow (the container query below): the same choice as a dropdown, as the Data views section's. -->
		<div class="shell-switch-wide">
			<SegmentedControl bind:value={() => layout, setLayout} options={LOOKS} label="Shell layout" fit={false} />
		</div>
		<div class="shell-switch-narrow">
			<Select.Root type="single" value={layout} onValueChange={(v) => setLayout(v as Layout)}>
				<Select.Trigger size="sm" aria-label="Shell layout" data-testid="shell-layout-select">{LOOKS.find((l) => l.value === layout)?.label}</Select.Trigger>
				<Select.Content align="center">
					{#each LOOKS as l (l.value)}<Select.Item value={l.value} label={l.label} />{/each}
				</Select.Content>
			</Select.Root>
		</div>
	</div>
	<div
		class="shell-frame"
		data-parasol-look=""
		{@attach appearance.attach}
		bind:clientWidth={width}
		data-testid="shell-frame">
		<DesktopShell fill="parent" embedded>
			{#snippet sidebar()}
				{#if width}
					<Sidebar title="Studio" label="Projects" bind:mode bind:width={sidebarWidth} minWidth={160} maxWidth={280} flyout={false} footer={sidebarFoot}>
						<SidebarSection>
							<SidebarItem icon="lucide:inbox" label="Inbox" count={countOf('inbox')} active={view === 'inbox'} onclick={() => pick('inbox')} />
							<SidebarItem icon="lucide:circle-check" label="My tasks" active={view === 'mine'} onclick={() => pick('mine')} />
						</SidebarSection>
						<SidebarSection label="Projects">
							{#each PROJECTS as p (p.id)}
								<SidebarItem hue={p.hue} label={p.name} count={countOf(p.id)} active={view === p.id} onclick={() => pick(p.id)} />
							{/each}
						</SidebarSection>
					</Sidebar>
				{/if}
			{/snippet}
			<div class="shell-row">
				<div class="shell-list">
					<ListHeader title={nameOf(view)} count={String(countOf(view))}>
						{#snippet actions()}
							<Button variant="ghost" size="icon-sm" aria-label={detailsLabel} aria-pressed={detailsOpen} onclick={() => (detailsOpen = !detailsOpen)} {@attach shellTooltip(detailsLabel)}>
								<ParasolIcon name="lucide:panel-right" class="size-4" />
							</Button>
						{/snippet}
					</ListHeader>
					<ListPane items={tasks} key={(t) => t.id} bind:selected label="Tasks" autoSelect>
						{#snippet row(t)}
							<ListRow title={t.title} meta={t.due}>
								{#snippet sub()}
									<span class="shell-sub">{t.owner}</span>
								{/snippet}
							</ListRow>
						{/snippet}
					</ListPane>
				</div>
				<DockPane side="end" bind:open={detailsOpen} defaultSize={280} min={220} max={400} room={260} collapse label="Details width">
					{#if task}
						<div class="shell-detail">
							<PageHeader title={task.title} level={2} compact />
							<div class="shell-detail-body">
								<DetailFields fields={fields(task)} copyButtons={false}>
									{#snippet value(f)}
										{#if f.key === 'status'}<StatusBadge tone={TONE[task.status]} label={task.status} />{:else}{f.value}{/if}
									{/snippet}
								</DetailFields>
								<p class="shell-note">{task.note}</p>
							</div>
						</div>
					{/if}
				</DockPane>
			</div>
		</DesktopShell>
	</div>
</div>

<style>
	.shell-section {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-width: 0;
		background: var(--background);
		color: var(--foreground);
		text-align: start;
	}
	/* The switcher's strip across the top of the box, like a window's toolbar. */
	.shell-switch {
		display: flex;
		flex: none;
		justify-content: center;
		min-width: 0;
		padding: var(--parasol-space-2);
		border-bottom: 1px solid var(--border-subtle);
		container-type: inline-size;
	}
	/* Both forms are the strip's one height, so swapping them never moves the shell. */
	.shell-switch-wide,
	.shell-switch-narrow {
		display: flex;
		align-items: center;
		height: max(var(--parasol-control-h-md), var(--parasol-finger, 0px));
	}
	.shell-switch-narrow {
		display: none;
	}
	/* Where a centered switcher would reach the page's Full screen button (a finger's 44px, 10px from the edge), it keeps that room at its end. */
	@container (width < 30rem) {
		.shell-switch-wide {
			margin-inline-end: calc(var(--parasol-space-12) + var(--parasol-space-1-5));
		}
	}
	/* Too narrow for four names beside it: the dropdown. */
	@container (width < 19rem) {
		.shell-switch-wide {
			display: none;
		}
		.shell-switch-narrow {
			display: flex;
		}
	}
	.shell-frame {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
		min-width: 0;
		overflow: hidden;
		isolation: isolate;
	}
	.shell-row {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
		min-width: 0;
	}
	.shell-list {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		min-width: 0;
	}
	.shell-sub {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.shell-detail {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		background: var(--parasol-pane-fill, var(--background));
	}
	.shell-detail-body {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-4);
		padding: 0 var(--parasol-inset) var(--parasol-space-4);
		overflow: auto;
		overscroll-behavior: var(--parasol-overscroll, none);
		min-height: 0;
	}
	.shell-note {
		margin: 0;
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		line-height: var(--parasol-leading-body);
	}
</style>
