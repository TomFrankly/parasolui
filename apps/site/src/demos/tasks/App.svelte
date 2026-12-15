<!--
  Tasks: a task manager built on the kit. The sidebar has the smart lists (Inbox, Today, Upcoming)
  with their counts, then Projects: the projects list itself, and each active project under it.
  A list is ViewHost's List layout over every task; a project shows its tasks in four views as
  tabs (To do, Board, Calendar, All tasks); Projects is a table of the projects with their
  progress. A task opens in the side pane; a project opens its tasks. Checking a repeating task
  Done moves it to its next due date (store.svelte.ts). Its commands (commands.ts) run from the
  command palette (⌘K, or Search at the sidebar's foot, beside Settings and Theme, as every demo's). On a phone the shell is a stack: home is the
  sidebar, and a list or project is pushed over it.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import { ViewHost, type SavedViews } from '@parasolui/views'
	import { refResolver, setRefResolver, type ViewConfig } from '@parasolui/views/core'
	import { CommandPalette, DesktopShell, SettingRow, Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ActionRegistry, formatKey, hostPlatform, type Action } from '@parasolui/ui/actions'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import type { IconName } from '@parasolui/ui/icon'
	import type { Hue } from '@parasolui/tokens/hues'
	import { ACTIVE, PROJECT_VIEWS, SMART, countOf, hueOfProject, linkResolver, projectViews, projects, resetData, tasks, watchDone } from './store.svelte'
	import { tasksCommands } from './commands'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { lookRoot } from '../shared/appearance.svelte'
	import { DemoChrome } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'

	const toaster = createToaster()
	let host = $state<ReturnType<typeof ViewHost>>()

	/** Where the demo is: a smart list's id, `projects`, or `project:<id>`. */
	let place = $state('today')
	const projectOf = (p: string) => (p.startsWith('project:') ? p.slice(8) : null)

	// Each project's views, made when it's first gone to (`go`) and kept, so a tab picked stays picked.
	const made = $state<Record<string, ViewConfig[]>>({ projects: PROJECT_VIEWS, ...Object.fromEntries(projects.rows.map((p) => [`project:${p}`, projectViews(p)])) })
	const viewsOf = (p: string): ViewConfig[] => {
		const smart = SMART.find((s) => s.id === p)
		if (smart) return [smart.view]
		const project = projectOf(p)
		return made[p] ?? (project ? projectViews(project) : [])
	}
	let picked = $state<Record<string, string>>({})
	const all = $derived(viewsOf(place))
	const view = $derived(all.find((v) => v.id === picked[place]) ?? all[0])
	const views: SavedViews = {
		get all() {
			return all
		},
		select: (id) => (picked = { ...picked, [place]: id }),
	}
	const isProjects = $derived(place === 'projects')
	const title = $derived(SMART.find((s) => s.id === place)?.name ?? (isProjects ? 'Projects' : String(projects.cell(projectOf(place) ?? '', 'name').value ?? '')))

	/** The active projects, as the sidebar lists them. */
	const active = $derived(projects.rows.filter((p) => ACTIVE.includes(String(projects.cell(p, 'status').value))))
	const counts = $derived(Object.fromEntries([...SMART.map((s) => [s.id, countOf(tasks, s.view)]), ...active.map((p) => [`project:${p}`, countOf(tasks, viewsOf(`project:${p}`)[0])])]))

	let width = $state(0)
	let pushed = $state(false)
	let narrow = $state(false)
	const SIDEBAR = 220

	let opened = $state<string | null>(null)
	async function go(p: string) {
		const project = projectOf(p)
		if (project && !made[p]) made[p] = projectViews(project)
		place = p
		opened = null
		if (narrow) pushed = true
		await tick()
		host?.focus()
	}
	/** Opens a task: in the list on screen when it shows it, else in its project's All tasks. */
	async function open(id: string) {
		if (isProjects || (host && host.model().position(id) < 0)) {
			const link = tasks.cell(id, 'project').value
			const p = typeof link === 'string' ? `project:${link.slice(8)}` : 'inbox'
			if (!made[p] && projectOf(p)) made[p] = projectViews(projectOf(p)!)
			place = p
			const table = viewsOf(p).find((v) => v.kind === 'table')
			if (table) picked = { ...picked, [p]: table.id }
			await tick()
		}
		if (narrow) pushed = true
		host?.model().open(id)
	}

	// Links name their task or project in every view; a click on one goes there.
	const before = refResolver()
	const links = linkResolver((id) => (id.startsWith('project:') ? go(id) : open(id.slice(5))))
	setRefResolver(links)
	// Put back what was there, unless a demo mounted since has set its own.
	onDestroy(() => refResolver() === links && setRefResolver(before))

	// A repeating task checked Done comes back on its next date: say so.
	const fmt = (day: string) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
	onDestroy(watchDone((name, due) => toaster.show({ title: `“${name}” repeats: next due ${fmt(due)}` })))

	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	const actions = new ActionRegistry()
	/** Settings and the Theme menu, as every demo's sidebar foot opens them. General has Reset data. */
	const chrome = new DemoChrome([{ id: 'general', label: 'General', icon: 'lucide:settings', keywords: ['Reset data', 'Start over'] }])
	function reset() {
		resetData()
		chrome.settingsOpen = false
	}
	actions.register(
		{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], inFields: true, hidden: true, run: () => (palette = true) },
		{ id: 'app.resetData', label: 'Reset data', group: 'App', icon: 'lucide:rotate-ccw', aliases: ['restore data', 'start over'], run: reset },
		...tasksCommands({ current: () => place, go, open, openPalette: (at) => (paletteAt = at) }),
		...chrome.actions(() => (paletteAt = 'theme.set')),
	)
	// The view's own commands, for whichever host is on screen (Tasks or Projects).
	$effect(() => {
		if (!host) return
		const own: Action[] = host.actions('view', 'List')
		actions.register(...own)
		return () => actions.unregister(...own)
	})
	let root = $state<HTMLElement>()
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))
	const paletteKeys = formatKey('Mod+K', hostPlatform() === 'mac')
	const search = () => (palette = true)
</script>

{#snippet nav()}
	<SidebarSection>
		{#each SMART as s (s.id)}
			<SidebarItem icon={s.icon as IconName} label={s.name} count={counts[s.id] || undefined} active={place === s.id} onclick={() => go(s.id)} />
		{/each}
	</SidebarSection>
	<SidebarSection label="Projects">
		<SidebarItem icon="lucide:folders" label="All projects" active={isProjects} onclick={() => go('projects')} />
		{#each active as p (p)}
			<SidebarItem hue={hueOfProject(p) as Hue} label={String(projects.cell(p, 'name').value ?? '')} count={counts[`project:${p}`] || undefined} active={place === `project:${p}`} onclick={() => go(`project:${p}`)} />
		{/each}
	</SidebarSection>
{/snippet}

<!-- The sidebar's foot: Search, Settings and Theme, as every demo's. -->
{#snippet foot()}
	<SidebarFoot {chrome} phone={narrow} onsearch={search} searchText="Search commands and tasks" testid="tasks" />
{/snippet}

<div class="tk relative flex min-h-0 min-w-0 flex-1 overflow-hidden" bind:clientWidth={width} bind:this={root} {@attach lookRoot} data-testid="tasks">
	<DesktopShell fill="parent" embedded stack={BREAKPOINTS.phone} bind:pushed bind:narrow onsearch={search} searchLabel="Search tasks" searchKeys={paletteKeys}>
		{#snippet sidebar()}
			<Sidebar title="Tasks" label="Lists and projects" width={SIDEBAR} footer={foot}>{@render nav()}</Sidebar>
		{/snippet}
		{#snippet overlay()}
			<Toaster {toaster} undoKey hotkeysWithin={root} />
			<DemoSettings {chrome} phone={narrow}>
				{#snippet page(p)}
					{#if p.id === 'general'}
						<SettingRow label="Reset data" description="Puts back the tasks and projects the demo ships with. Your edits are lost.">
							<Button size="sm" variant="secondary" onclick={reset} data-testid="tasks-reset-data">Reset</Button>
						</SettingRow>
					{/if}
				{/snippet}
			</DemoSettings>
		{/snippet}
		{#if width && view}
			{#if isProjects}
				<ViewHost bind:this={host} source={projects} {view} {views} rowIn="app" onopen={(id) => go(`project:${id}`)} tabs={!narrow} history="none" paneId="" strayKeys={false} {toaster} />
			{:else}
				{#key place}
					<ViewHost
						bind:this={host}
						source={tasks}
						{view}
						{views}
						bind:opened
						tabs={!!projectOf(place) && !narrow}
						toolbar={projectOf(place) ? 'full' : 'compact'}
						history="none"
						paneId=""
						strayKeys={false}
						holdRows
						viewMin={300}
						{toaster}>
						{#snippet lead()}
							{#if !projectOf(place)}<h2 class="tk-title text-foreground-strong truncate font-semibold">{title}</h2>{/if}
						{/snippet}
					</ViewHost>
				{/key}
			{/if}
		{/if}
	</DesktopShell>
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} hues={paletteHue} placeholder="Search commands and tasks" container="parent" screen={narrow} />
</div>

<style>
	/* The title starts where the rows' text does: the toolbar's padding plus this is the list's padding plus an item's. */
	.tk-title {
		min-width: 0;
		margin: 0;
		padding-inline-start: var(--parasol-space-4);
		font-size: var(--parasol-type-body);
	}
</style>
