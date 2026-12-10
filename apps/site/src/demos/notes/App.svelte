<!--
  Notes: a plain note-taking app built on the kit. Folders, the notes in the picked folder (newest
  first), the open note's page, and its headings. Side by side when there's room; one pane at a
  time, with Back, when the demo's own box is phone-narrow. The data starts from seed.json and is
  kept in this browser (store.svelte.ts; README.md says how the shipped notes are written).
-->
<script lang="ts">
	import { onMount, tick, type Component } from 'svelte'
	import type { PageEditorHandle, SectionStep } from '@parasolui/editor'
	import { DesktopShell, DockPane, EmptyState, ListHeader, ListPane, ListRow, Skeleton, shellTooltip } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import { PageOutline } from '@parasolui/views'
	import { headingsOf, shortDate, snippet, store, type Folder, type Note } from './store.svelte'

	type Screen = 'folders' | 'notes' | 'page' | 'headings'

	const toaster = createToaster()

	// The demo's own width, not the window's: on the landing page it sits in a frame on a wide page.
	let width = $state(0)
	const phone = $derived(width > 0 && width < BREAKPOINTS.phone)
	/** Below this the headings pane starts shut (the page's bar opens it). */
	const HEADINGS_FROM = 960
	let headingsOpen = $state(true)
	let headingsPicked = false
	$effect(() => {
		if (!headingsPicked && width > 0) headingsOpen = width >= HEADINGS_FROM
	})
	let screen = $state<Screen>('notes')

	// The editor loads after the panes.
	let NotePage = $state<Component<any> | null>(null)
	onMount(() => {
		void import('./NotePage.svelte').then((m) => (NotePage = m.default))
	})

	const folder = $derived(store.folders.find((f) => f.id === store.folder) ?? null)
	const notes = $derived(store.notesIn(store.folder))
	const note = $derived(store.notes.find((n) => n.id === store.note) ?? null)
	const counts = $derived(Object.fromEntries(store.folders.map((f) => [f.id, store.notes.filter((n) => n.folder === f.id).length])))

	// The open note's headings, and the one whose section is shown.
	const heads = $derived(headingsOf(note?.doc))
	let section = $state<SectionStep[]>([])
	let sectionOf = ''
	$effect(() => {
		if (note?.id !== sectionOf) {
			sectionOf = note?.id ?? ''
			section = []
		}
	})
	/** The path to heading `i`: the headings it sits under, outermost first, then itself. */
	function pathTo(i: number): SectionStep[] {
		const path: SectionStep[] = [{ level: heads[i].level, text: heads[i].text }]
		for (let j = i - 1; j >= 0 && path[0].level > 1; j--) if (heads[j].level < path[0].level) path.unshift({ level: heads[j].level, text: heads[j].text })
		return path
	}
	const shownSection = $derived(section.length ? heads.findIndex((_, i) => JSON.stringify(pathTo(i)) === JSON.stringify(section)) : -1)

	let editor = $state<PageEditorHandle | null>(null)

	// Saving: a moment after a change, and when the page is left.
	$effect(() => {
		void [store.version, store.folders, store.notes, store.folder, store.note]
		const timer = setTimeout(() => store.save(), 300)
		return () => clearTimeout(timer)
	})
	$effect(() => {
		const leave = () => {
			editor?.flush()
			store.save()
		}
		window.addEventListener('pagehide', leave)
		return () => window.removeEventListener('pagehide', leave)
	})
	$effect(() => {
		if (store.saveError) toaster.error(store.saveError, { id: 'notes-save' })
	})

	// Lists and keys.
	let folderList = $state<ListPane<Folder> | null>(null)
	let noteList = $state<ListPane<Note> | null>(null)
	/** Enter is being handled: ListPane's `onopen` runs on a click too, and side by side a click only selects. */
	let entering = false
	function enterKey(e: KeyboardEvent) {
		if (e.key !== 'Enter') return
		entering = true
		setTimeout(() => (entering = false))
	}

	function openFolder(fromKeys = entering) {
		if (phone) screen = 'notes'
		else if (fromKeys) void tick().then(() => noteList?.focus())
	}
	function openNote(fromKeys = entering) {
		if (phone) screen = 'page'
		else if (fromKeys) editor?.view.focus()
	}
	function inField(e: KeyboardEvent) {
		return !!(e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')
	}
	function folderKeys(e: KeyboardEvent) {
		if (inField(e) || e.metaKey || e.ctrlKey || e.altKey) return
		if (e.key === 'ArrowRight' && store.folder) {
			e.preventDefault()
			openFolder(true)
		} else if (e.key === 'F2' && folder) {
			e.preventDefault()
			renaming = folder.id
		}
	}
	function noteKeys(e: KeyboardEvent) {
		if (inField(e) || e.metaKey || e.ctrlKey || e.altKey) return
		if (e.key === 'ArrowRight' && note) {
			e.preventDefault()
			openNote(true)
		} else if (e.key === 'ArrowLeft' && !phone) {
			e.preventDefault()
			folderList?.focus()
		} else if ((e.key === 'Backspace' || e.key === 'Delete') && note) {
			e.preventDefault()
			deleteNote(note.id)
		}
	}

	/** What each right-click menu was opened for. */
	let folderMenuFor = $state<unknown>()
	let noteMenuFor = $state<unknown>()

	// Folders.
	let renaming = $state<string | null>(null)
	function newFolder() {
		const f = store.addFolder()
		renaming = f.id
		if (phone) screen = 'folders'
	}
	function deleteFolder(id: string) {
		const done = store.deleteFolder(id)
		const name = done.folder.name || 'Untitled'
		toaster.success(done.count ? `Deleted ${name} and ${done.count === 1 ? '1 note' : `${done.count} notes`}` : `Deleted ${name}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
	}

	// Notes.
	async function newNote() {
		const n = store.addNote()
		if (!n) return
		if (phone) screen = 'page'
		// The new note's title, once its page is drawn.
		await tick()
		requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-notes-demo] [data-testid="notes-page"] textarea')?.focus())
	}
	function deleteNote(id: string) {
		const done = store.deleteNote(id)
		if (!done) return
		if (phone && screen === 'page') screen = 'notes'
		toaster.success(`Deleted ${done.note.title || 'Untitled'}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
	}
	function moveNote(id: string, to: Folder) {
		store.moveNote(id, to.id)
		toaster.success(`Moved to ${to.name || 'Untitled'}`)
	}

	// The app's ⋯ menu.
	function exportData() {
		const url = URL.createObjectURL(new Blob([store.exportFile()], { type: 'application/json' }))
		const a = document.createElement('a')
		a.href = url
		a.download = 'seed.json'
		a.click()
		setTimeout(() => URL.revokeObjectURL(url), 1000)
	}
	function resetData() {
		const before = store.reset()
		section = []
		toaster.success('Reset to sample data', { action: { label: 'Undo', undo: true, onClick: () => store.restore(before) } })
	}

	// Headings.
	async function jump(i: number) {
		if (phone) screen = 'page'
		await tick()
		requestAnimationFrame(() => editor?.reveal({ block: heads[i].at }))
	}
	function drill(i: number) {
		section = i < 0 ? [] : pathTo(i)
		if (phone) screen = 'page'
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1" bind:clientWidth={width} data-notes-demo>
	<DesktopShell skipLink={false}>
		{#snippet overlay()}<Toaster {toaster} hotkeys={false} />{/snippet}
		<div class="notes-row relative flex min-h-0 min-w-0 flex-1">
			{#if !width}
				<!-- Not measured yet: nothing, rather than the wrong layout for a frame. -->
			{:else if phone}
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					{#if screen === 'folders'}
						{@render foldersPane()}
					{:else if screen === 'notes'}
						{@render notesPane()}
					{:else if screen === 'page'}
						{@render pagePane()}
					{:else}
						{@render headingsPane()}
					{/if}
				</div>
			{:else}
				<DockPane side="start" defaultSize={188} min={140} max={280} room={320} label="Folders width">
					{@render foldersPane()}
				</DockPane>
				<DockPane side="start" defaultSize={248} min={200} max={400} room={320} label="Notes width">
					{@render notesPane()}
				</DockPane>
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">{@render pagePane()}</div>
				<DockPane side="end" bind:open={headingsOpen} defaultSize={200} min={150} max={320} room={320} label="Headings width">
					{@render headingsPane()}
				</DockPane>
			{/if}
		</div>
	</DesktopShell>
</div>

{#snippet back(label: string, to: Screen)}
	<Button variant="ghost" size="icon-sm" aria-label="Back to {label}" onclick={() => (screen = to)} {@attach shellTooltip(`Back to ${label}`)}>
		<ParasolIcon name="lucide:chevron-left" class="size-4" />
	</Button>
{/snippet}

{#snippet appMenu()}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" aria-label="More" data-testid="notes-app-menu" {@attach shellTooltip('More')}>
					<ParasolIcon name="lucide:ellipsis" class="size-4" />
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="min-w-48">
			<DropdownMenu.Item onSelect={exportData} data-testid="notes-export"><ParasolIcon name="lucide:download" />Export data</DropdownMenu.Item>
			<DropdownMenu.Item onSelect={resetData} data-testid="notes-reset"><ParasolIcon name="lucide:rotate-ccw" />Reset to sample data</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/snippet}

{#snippet foldersPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Folders">
		<ListHeader title="Folders">
			{#snippet actions()}
				<Button variant="ghost" size="icon-sm" aria-label="New Folder" onclick={newFolder} data-testid="notes-new-folder" {@attach shellTooltip('New Folder')}>
					<ParasolIcon name="lucide:folder-plus" class="size-4" />
				</Button>
				{@render appMenu()}
			{/snippet}
		</ListHeader>
		<ContextMenu.Root bind:value={folderMenuFor}>
			{@const target = store.folders.find((f) => f.id === folderMenuFor)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="flex min-h-0 flex-1 flex-col" onkeydowncapture={enterKey} onkeydown={folderKeys}>
					<ListPane bind:this={folderList} items={store.folders} key={(f) => f.id} bind:selected={() => store.folder, (id) => store.pickFolder(id)} label="Folders" rowHeight="2rem" autoSelect={!phone} onopen={() => openFolder()}>
						{#snippet row(f)}
							<ContextMenu.Trigger value={f.id}>
								{#snippet child({ props })}
									<div {...props} class="flex h-full w-full min-w-0 flex-1 items-center" data-testid="notes-folder">
										<ListRow title={f.name || 'Untitled'} meta={String(counts[f.id] ?? 0)} titleContent={renaming === f.id ? rename : undefined}>
											{#snippet leading()}<ParasolIcon name="lucide:folder" class="size-4 text-muted-foreground" />{/snippet}
										</ListRow>
									</div>
								{/snippet}
							</ContextMenu.Trigger>
							{#snippet rename()}
								<InlineEdit editing value={f.name} label="Folder name" placeholder="New Folder" oncommit={(text) => (text && store.renameFolder(f.id, text), (renaming = null))} oncancel={() => (renaming = null)} />
							{/snippet}
						{/snippet}
						{#snippet empty()}
							<EmptyState icon="lucide:folder" title="No folders" />
						{/snippet}
					</ListPane>
				</div>
				<ContextMenu.Content class="min-w-40">
					<ContextMenu.Item disabled={!target} onSelect={() => target && (renaming = target.id)}><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
					<ContextMenu.Item disabled={!target} onSelect={() => target && deleteFolder(target.id)}><ParasolIcon name="lucide:trash-2" />Delete</ContextMenu.Item>
				</ContextMenu.Content>
		</ContextMenu.Root>
	</section>
{/snippet}

<!-- A note's rows, in its right-click menu and the page's ⋯ menu (a ContextMenu's rows are the DropdownMenu's). -->
{#snippet noteMenuItems(n: Note)}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger disabled={store.folders.length < 2}><ParasolIcon name="lucide:folder-input" />Move to</DropdownMenu.SubTrigger>
		<DropdownMenu.SubContent class="min-w-40">
			{#each store.folders.filter((f) => f.id !== n.folder) as f (f.id)}
				<DropdownMenu.Item onSelect={() => moveNote(n.id, f)}><ParasolIcon name="lucide:folder" /><DropdownMenu.ItemText text={f.name || 'Untitled'} /></DropdownMenu.Item>
			{/each}
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
	<DropdownMenu.Item onSelect={() => deleteNote(n.id)}><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
{/snippet}

{#snippet notesPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Notes">
		<ListHeader title={folder?.name || 'Notes'} count={folder ? String(notes.length) : undefined}>
			{#snippet leading()}
				{#if phone}{@render back('Folders', 'folders')}{/if}
			{/snippet}
			{#snippet actions()}
				<Button variant="ghost" size="icon-sm" aria-label="New Note" disabled={!folder} onclick={newNote} data-testid="notes-new-note" {@attach shellTooltip('New Note')}>
					<ParasolIcon name="lucide:file-plus" class="size-4" />
				</Button>
			{/snippet}
		</ListHeader>
		<ContextMenu.Root bind:value={noteMenuFor}>
			{@const target = store.notes.find((n) => n.id === noteMenuFor)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="flex min-h-0 flex-1 flex-col" onkeydowncapture={enterKey} onkeydown={noteKeys}>
					<ListPane bind:this={noteList} items={notes} key={(n) => n.id} bind:selected={() => store.note, (id) => (store.note = id)} label="Notes" rowHeight="3.5rem" autoSelect={!phone} onopen={() => openNote()}>
						{#snippet row(n)}
							<ContextMenu.Trigger value={n.id}>
								{#snippet child({ props })}
									<div {...props} class="flex h-full w-full min-w-0 flex-1 items-center" data-testid="notes-note">
										<ListRow title={n.title || 'Untitled'} meta={shortDate(n.edited)}>
											{#snippet sub()}<span class="notes-snippet">{snippet(n.doc) || 'No additional text'}</span>{/snippet}
										</ListRow>
									</div>
								{/snippet}
							</ContextMenu.Trigger>
						{/snippet}
						{#snippet empty()}
							<EmptyState icon="lucide:file-text" title={folder ? 'No notes' : 'No folder'} />
						{/snippet}
					</ListPane>
				</div>
				<ContextMenu.Content class="min-w-40">
					{#if target}{@render noteMenuItems(target)}{/if}
				</ContextMenu.Content>
		</ContextMenu.Root>
	</section>
{/snippet}

{#snippet pageBar()}
	{#if phone}{@render back(folder?.name || 'Notes', 'notes')}{/if}
	<span class="flex-1"></span>
	{#if phone}
		<Button variant="ghost" size="icon-sm" aria-label="Headings" onclick={() => (screen = 'headings')} {@attach shellTooltip('Headings')}>
			<ParasolIcon name="lucide:list-tree" class="size-4" />
		</Button>
	{:else}
		<Button variant="ghost" size="icon-sm" aria-label={headingsOpen ? 'Hide Headings' : 'Show Headings'} aria-pressed={headingsOpen} onclick={() => ((headingsPicked = true), (headingsOpen = !headingsOpen))} data-testid="notes-headings-toggle" {@attach shellTooltip(headingsOpen ? 'Hide Headings' : 'Show Headings')}>
			<ParasolIcon name="lucide:panel-right" class="size-4" />
		</Button>
	{/if}
	{#if note}
		{@const n = note}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="icon-sm" aria-label="Note menu" data-testid="notes-note-menu" {@attach shellTooltip('Note menu')}>
						<ParasolIcon name="lucide:ellipsis" class="size-4" />
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-40">
				{@render noteMenuItems(n)}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
{/snippet}

{#snippet pagePane()}
	{#if NotePage}
		<NotePage {note} bar={pageBar} {section} onsection={(p: SectionStep[]) => (section = p)} onready={(e: PageEditorHandle) => (editor = e)} />
	{:else}
		<div class="notes-loading" aria-busy="true">
			<Skeleton class="h-8 w-2/3" />
			<Skeleton class="h-4 w-full" />
			<Skeleton class="h-4 w-5/6" />
		</div>
	{/if}
{/snippet}

{#snippet headingsPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Headings">
		<ListHeader title="Headings">
			{#snippet leading()}
				{#if phone}{@render back('Note', 'page')}{/if}
			{/snippet}
		</ListHeader>
		<div class="notes-outline parasol-scroll-inset" data-testid="notes-headings">
			<PageOutline headings={heads} active={shownSection} onjump={jump} ondrill={drill} empty="Headings in this note show here." />
		</div>
	</section>
{/snippet}

<style>
	.notes-snippet {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
	.notes-outline {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-gutter: stable;
		padding: var(--parasol-space-2) var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-2);
	}
	.notes-loading {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-12) var(--parasol-space-8);
	}
</style>
