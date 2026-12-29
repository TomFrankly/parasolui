<!--
  Tasks: a task manager built on the kit. The sidebar has the smart lists (Inbox, Today, Upcoming)
  with their counts, then Projects: the projects list itself, and each active project under it.
  A list is ViewHost's List layout over every task; a project shows its tasks in five views (To do,
  Cards, Board, Calendar, All tasks); Projects is a table of the projects with their progress. Every
  page opens with its title and count, and its views are at the top of its settings. A task opens in a center peek; a project opens its tasks. Checking a repeating task
  Done moves it to its next due date (store.svelte.ts). Its commands (commands.ts) run from the
  command palette (⌘K, or Search at the top of the sidebar, as every demo's). On a phone the shell is a stack: home is the
  sidebar, and a list or project is pushed over it.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import { ViewHost, layoutOf, type SavedViews } from '@parasolui/views'
	import { whenFirstContent } from '@parasolui/ui/host'
	import { refResolver, setRefResolver, setRowIcon, type ViewConfig } from '@parasolui/views/core'
	import { CommandPalette, DesktopShell, SettingRow, Sidebar, SidebarItem, SidebarSection, shellTooltip, type SidebarButton } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ActionRegistry, formatKey, hostPlatform, type Action } from '@parasolui/ui/actions'
	import { Toaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { EditableIcon, IconPicker } from '@parasolui/ui/icon-picker'
	import type { IconValue } from '@parasolui/ui/icon-value'
	import * as Popover from '@parasolui/ui/popover'
	import { ACTIVE, PROJECT_VIEWS, SMART, addProject, countOf, iconOf, inDays, linkResolver, projectViews, projects, resetData, sidebarCount, tasks, toaster, watchDone } from './store.svelte'
	import { tasksCommands } from './commands'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { lookRoot } from '../shared/appearance.svelte'
	import { DemoChrome, SIDEBAR } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import { setDemoIcons } from '../shared/icon-sources'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import SidebarSearch from '../shared/SidebarSearch.svelte'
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
	// A list opens first; the projects' table is in before it's asked for.
	$effect(() => whenFirstContent(() => layoutOf('table').preload()))
	const isProjects = $derived(place === 'projects')
	const title = $derived(SMART.find((s) => s.id === place)?.name ?? (isProjects ? 'Projects' : String(projects.cell(projectOf(place) ?? '', 'name').value ?? '')))

	/** The active projects, as the sidebar lists them. */
	const active = $derived(projects.rows.filter((p) => ACTIVE.includes(String(projects.cell(p, 'status').value))))
	const counts = $derived(Object.fromEntries([...SMART.map((s) => [s.id, sidebarCount(s.view)]), ...active.map((p) => [`project:${p}`, sidebarCount(viewsOf(`project:${p}`)[0])])]))

	const countText = (n: number) => `${n} ${isProjects ? 'project' : 'task'}${n === 1 ? '' : 's'}`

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

	const fmt = (day: string) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
	// A task checked Done leaves the list, and a repeating one comes back on its next date: say so, with Undo.
	// Said by the view, so it takes the place of the view's own note ("Set 3 values") and goes at the next change.
	onDestroy(
		watchDone((count, repeats) => {
			const next = repeats.map((r) => `“${r.name}” repeats: next due ${fmt(r.due)}`)
			const title = count ? (count === 1 ? 'Task completed' : `${count} tasks completed`) : next.shift()!
			const description = next.length ? next.join('. ') : undefined
			if (host && !isProjects) host.model().tell(title, 'undo', description)
			else toaster.success(title, { description })
		}),
	)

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
	/** The one being named is new: its page opens once it has a name. */
	let fresh = false
	/** Adds a project and names it in its sidebar row; Esc keeps it as New project. */
	function newProject() {
		fresh = true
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
		if (fresh) void go(`project:${id}`)
		else void tick().then(() => projectRow(id)?.focus())
		fresh = false
	}

	// A project's icon: a click on it at the top of its page, or Change icon in its sidebar menu.
	setDemoIcons()
	const projectRow = (id: string | null) => (id ? root?.querySelector<HTMLElement>(`[data-project="${CSS.escape(id)}"]`) : null)
	/** The project the sidebar's menu is open for. */
	let menuFor = $state('')
	/** The project whose icon is being picked beside its row. */
	let pickingFor = $state<string | null>(null)
	let headerIconOpen = $state(false)
	function changeIcon(id: string) {
		if (place === `project:${id}` && !narrow) headerIconOpen = true
		// After the menu has closed and put focus back on its row, so the picker's search keeps it.
		else requestAnimationFrame(() => requestAnimationFrame(() => (pickingFor = id)))
	}
	function pickedIcon(icon: IconValue | null) {
		if (pickingFor) setRowIcon(projects, pickingFor, icon)
		pickingFor = null
	}
	/** The picker's search takes focus, not its first button. */
	function pickerFocus(e: Event) {
		e.preventDefault()
		requestAnimationFrame(() => root?.ownerDocument.querySelector<HTMLInputElement>('[data-testid="tasks-icon-picker"] input')?.focus())
	}
	const sideButtons: SidebarButton[] = [{ icon: 'lucide:square-pen', label: 'New task', onclick: () => void newTask(), testid: 'tasks-new' }]
</script>

{#snippet nav()}
	<SidebarSection>
		{#if !narrow}<SidebarSearch onsearch={search} text="Search commands and tasks" testid="tasks" />{/if}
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
		<ContextMenu.Root bind:value={menuFor}>
		{#each active as p (p)}
			{#if naming === p}
				<li>
					<InlineEdit editing value={String(projects.cell(p, 'name').value ?? '')} label="Project name" placeholder="New project" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={(text) => named(p, text)} oncancel={() => named(p, null)} data-testid="tasks-project-name" />
				</li>
			{:else}
				<ContextMenu.Trigger value={p}>
					{#snippet child({ props })}
						<SidebarItem {...props} icon={iconOf(p)} label={String(projects.cell(p, 'name').value ?? '')} count={counts[`project:${p}`] || undefined} active={place === `project:${p}`} onclick={() => go(`project:${p}`)} menu={narrow ? undefined : grip} data-project={p} data-testid="tasks-project" />
						<!-- On a phone it would take the count's place; a long press opens the same menu. -->
						{#snippet grip()}<ContextMenu.Grip label="Project menu" icon="lucide:ellipsis" value={p} />{/snippet}
					{/snippet}
				</ContextMenu.Trigger>
			{/if}
		{/each}
		<ContextMenu.Content class="min-w-48" data-testid="tasks-project-menu">
			<ContextMenu.Item disabled={!menuFor} onSelect={() => (naming = menuFor)}><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
			<ContextMenu.Item disabled={!menuFor} onSelect={() => changeIcon(menuFor)} data-testid="tasks-change-icon"><ParasolIcon name="lucide:smile" />Change icon</ContextMenu.Item>
		</ContextMenu.Content>
		</ContextMenu.Root>
	</SidebarSection>
	<Popover.Root bind:open={() => !!pickingFor, (v) => !v && (pickingFor = null)}>
		<Popover.Content customAnchor={projectRow(pickingFor)} side="right" align="start" class="h-[min(26rem,70vh)] w-[min(24rem,calc(100vw-1rem))] p-0" trapFocus={false} onOpenAutoFocus={pickerFocus} aria-label="Change the project icon" data-testid="tasks-icon-picker">
			{#if pickingFor}<IconPicker value={iconOf(pickingFor)} label="Project icon" onpick={(icon) => pickedIcon(icon)} onremove={() => pickedIcon(null)} />{/if}
		</Popover.Content>
	</Popover.Root>
{/snippet}

<!-- The sidebar's foot: Settings and Theme, as every demo's. -->
{#snippet foot()}
	<SidebarFoot {chrome} phone={narrow} testid="tasks" workspace={PERSONAL} />
{/snippet}

<!-- The page's title and how many tasks (or projects) it lists. -->
{#snippet heading()}
	{@const project = projectOf(place)}
	<div class="tk-head">
		{#if project}
			<EditableIcon value={iconOf(project)} bind:open={headerIconOpen} size="1.375rem" label="Project icon" tip="Change icon" onchange={(icon) => setRowIcon(projects, project, icon)} data-testid="tasks-header-icon" />
		{/if}
		<h2 class="tk-title text-foreground-strong">{title}</h2>
	</div>
	<p class="tk-count text-muted-foreground">{countText(countOf(isProjects ? projects : tasks, view))}</p>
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
				<ViewHost bind:this={host} source={projects} {view} {views} rowIn="app" onopen={(id) => go(`project:${id}`)} {heading} nouns={{ row: ['project', 'projects'] }} tabs="settings" toolbar="compact" history="none" paneId="" strayKeys={false} {toaster} />
			{:else}
				{#key place}
					<ViewHost
						bind:this={host}
						source={tasks}
						{view}
						{views}
						bind:opened
						{heading}
						nouns={{ row: ['task', 'tasks'] }}
						container={root ?? 'parent'}
						tabs="settings"
						toolbar="compact"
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
	.tk-head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.tk-title {
		margin: 0;
		font-size: var(--parasol-type-page-h2);
		font-weight: var(--parasol-font-weight-semibold);
	}
	.tk-count {
		margin: var(--parasol-space-1) 0 0;
		font-size: var(--parasol-type-label);
	}
</style>
