<!--
  Tasks: a task manager built on the kit. The sidebar has the smart lists (Inbox, Today, Upcoming)
  with their counts, then Projects: the projects list itself, and each active project under it.
  A list is ViewHost's List layout over every task; a project shows its tasks in five views as
  tabs (To do, Cards, Board, Calendar, All tasks); Projects is a table of the projects with their
  progress. A task opens in a center peek; a project opens its tasks. Checking a repeating task
  Done moves it to its next due date (store.svelte.ts). Its commands (commands.ts) run from the
  command palette (⌘K, or Search at the sidebar's foot, beside Settings and Theme, as every demo's). On a phone the shell is a stack: home is the
  sidebar, and a list or project is pushed over it.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import { ViewHost, type SavedViews } from '@parasolui/views'
	import { refResolver, setRefResolver, type ViewConfig } from '@parasolui/views/core'
	import { CommandPalette, DesktopShell, SettingRow, Sidebar, SidebarItem, SidebarSection, shellTooltip, type SidebarButton } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ActionRegistry, formatKey, hostPlatform, type Action } from '@parasolui/ui/actions'
	import { Toaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import type { Hue } from '@parasolui/tokens/hues'
	import { ACTIVE, PROJECT_VIEWS, SMART, addProject, countOf, hueOfProject, inDays, linkResolver, projectViews, projects, resetData, tasks, toaster, watchDone } from './store.svelte'
	import { tasksCommands } from './commands'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { lookRoot } from '../shared/appearance.svelte'
	import { DemoChrome, SIDEBAR } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import { PERSONAL } from '../shared/workspace'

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

	/** The project on screen, for the name at the start of its toolbar. */
	const project = $derived(projectOf(place))

	/** The active projects, as the sidebar lists them. */
	const active = $derived(projects.rows.filter((p) => ACTIVE.includes(String(projects.cell(p, 'status').value))))
	const counts = $derived(Object.fromEntries([...SMART.map((s) => [s.id, countOf(tasks, s.view)]), ...active.map((p) => [`project:${p}`, countOf(tasks, viewsOf(`project:${p}`)[0])])]))

	const countText = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`

	let width = $state(0)
	let pushed = $state(false)
	let narrow = $state(false)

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
		...tasksCommands({ current: () => place, go, open, openPalette: (at) => (paletteAt = at), newProject }),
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
	/** Adds a task to the list on screen, due when the list needs it to be to show there; the projects page has no list, so there it goes to the Inbox. */
	async function newTask() {
		if (isProjects) await go('inbox')
		else if (narrow) pushed = true
		await tick()
		const due = place === 'today' ? inDays(0) : place === 'upcoming' ? inDays(1) : null
		let id = ''
		tasks.transact('New task', () => {
			id = tasks.addRow()
			host?.model().fillNew(id)
			if (due) tasks.write([{ row: id, field: 'due', value: due }])
		})
		await tick()
		host?.rename(id)
	}
	const sections = new FoldedSections('tasks')
	/** The project whose name is being typed in the sidebar. */
	let naming = $state<string | null>(null)
	/** Adds a project and names it in its sidebar row; Esc keeps it as New project. */
	function newProject() {
		const id = addProject('New project')
		made[`project:${id}`] = projectViews(id)
		sections.set('projects', true)
		// On a phone the sidebar is the stack's home.
		if (narrow) pushed = false
		naming = id
	}
	function named(id: string, text: string | null) {
		if (naming !== id) return
		naming = null
		if (text) projects.write([{ row: id, field: 'name', value: text }], 'Rename project')
		void go(`project:${id}`)
	}
	const sideButtons: SidebarButton[] = [{ icon: 'lucide:square-pen', label: 'New task', onclick: () => void newTask(), testid: 'tasks-new' }]
</script>

{#snippet nav()}
	<SidebarSection>
		{#each SMART as s (s.id)}
			<SidebarItem icon={{ type: 'icon', name: s.icon, color: s.hue }} label={s.name} count={counts[s.id] || undefined} active={place === s.id} onclick={() => go(s.id)} />
		{/each}
	</SidebarSection>
	<SidebarSection label="Projects" bind:open={() => sections.open('projects'), (v) => sections.set('projects', v)}>
		{#snippet actions()}
			<Button variant="ghost" size="icon-xs" aria-label="New project" onclick={newProject} data-testid="tasks-new-project" {@attach shellTooltip('New project')}>
				<ParasolIcon name="lucide:plus" class="size-4" />
			</Button>
		{/snippet}
		<SidebarItem icon="lucide:folders" label="All projects" active={isProjects} onclick={() => go('projects')} />
		{#each active as p (p)}
			{#if naming === p}
				<li>
					<InlineEdit editing value={String(projects.cell(p, 'name').value ?? '')} label="Project name" placeholder="New project" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={(text) => named(p, text)} oncancel={() => named(p, null)} data-testid="tasks-project-name" />
				</li>
			{:else}
				<SidebarItem hue={hueOfProject(p) as Hue} label={String(projects.cell(p, 'name').value ?? '')} count={counts[`project:${p}`] || undefined} active={place === `project:${p}`} onclick={() => go(`project:${p}`)} />
			{/if}
		{/each}
	</SidebarSection>
{/snippet}

<!-- The sidebar's foot: Search, Settings and Theme, as every demo's. -->
{#snippet foot()}
	<SidebarFoot {chrome} phone={narrow} onsearch={search} searchText="Search commands and tasks" testid="tasks" workspace={PERSONAL} />
{/snippet}

<!-- A smart list's title and how many tasks it has, at the top of its column. -->
{#snippet heading()}
	<h2 class="tk-title text-foreground-strong">{title}</h2>
	<p class="tk-count text-muted-foreground">{countText(counts[place] ?? 0)}</p>
{/snippet}

<!-- A project's name, with its sidebar dot, before its views' tabs. -->
{#snippet projectName()}
	{#if project}
		<!-- On a phone it's cut short where the toolbar's buttons need the room. -->
		<h2 class="tk-project text-foreground-strong" class:narrow style:max-width={narrow ? `${width - 236}px` : undefined}><span class="tk-dot" style:background="var(--parasol-hue-{hueOfProject(project)})" aria-hidden="true"></span><span class="truncate">{title}</span></h2>
	{/if}
{/snippet}

<div class="tk relative flex min-h-0 min-w-0 flex-1 overflow-hidden" bind:clientWidth={width} bind:this={root} {@attach lookRoot} data-testid="tasks">
	<DesktopShell fill="parent" embedded stack={BREAKPOINTS.phone} bind:pushed bind:narrow onsearch={search} searchLabel="Search tasks" searchKeys={paletteKeys}>
		{#snippet sidebar()}
			<Sidebar title={narrow ? 'Tasks' : undefined} toggleAt="start" buttons={sideButtons} label="Lists and projects" width={SIDEBAR} footer={foot}>{@render nav()}</Sidebar>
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
						heading={project ? undefined : heading}
						lead={project ? projectName : undefined}
						container={root ?? 'parent'}
						tabs={!!project && !narrow}
						toolbar={project ? 'full' : 'compact'}
						history="none"
						paneId=""
						strayKeys={false}
						holdRows
						viewMin={300}
						{toaster}>
					</ViewHost>
				{/key}
			{/if}
		{/if}
	</DesktopShell>
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} hues={paletteHue} placeholder="Search commands and tasks" container="parent" screen={narrow || undefined} />
</div>

<style>
	.tk-title {
		margin: 0;
		font-size: var(--parasol-type-page-h2);
		font-weight: var(--parasol-font-weight-semibold);
	}
	.tk-project {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-width: 0;
		margin: 0;
		margin-inline-end: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
		font-weight: var(--parasol-font-weight-semibold);
	}
	.tk-project.narrow {
		margin-inline-end: 0;
	}
	.tk-dot {
		flex: none;
		width: var(--parasol-space-2);
		aspect-ratio: 1;
		border-radius: 50%;
	}
	.tk-count {
		margin: var(--parasol-space-1) 0 0;
		font-size: var(--parasol-type-label);
	}
</style>
