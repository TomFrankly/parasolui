<!--
  The open note: its title and page (PageShell with PageEditor under the title), and the path bar
  while one heading's section is shown. Paper, Focus and Hemingway mode are the kit's. Loaded after the lists, so they show first.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { HeadingPathBar, PageShell } from '@parasolui/views'
	import PageEditor from '@parasolui/editor/page-editor'
	import type { PageEditorHandle, SectionStep } from '@parasolui/editor'
	import { EmptyState } from '@parasolui/ui/desktop'
	import { writingSetting } from '@parasolui/ui/writing'
	import { store, type Note } from './store.svelte'
	import { keepPicture } from './pictures'

	let {
		note,
		bar,
		section,
		onsection,
		onready,
		paper = false,
		focus = false,
		hemingway = false,
	}: {
		note: Note | null
		/** The top bar's contents. */
		bar: Snippet
		/** The heading whose section is shown, outermost heading first; empty for the whole page. */
		section: SectionStep[]
		onsection: (path: SectionStep[]) => void
		onready: (editor: PageEditorHandle) => void
		/** The writing modes (the kit's: PageShell draws Paper and Focus, PageEditor Hemingway). */
		paper?: boolean
		focus?: boolean
		hemingway?: boolean
	} = $props()

	const services = { uploads: { upload: keepPicture } }
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col">
	<PageShell
		focusOnMount={false}
		title={note?.title ?? ''}
		ontitleinput={(e) => note && store.setTitle(note.id, e.currentTarget.value)}
		toc={false}
		label={note ? `${note.title || 'Untitled'} note` : 'Note'}
		empty={note ? undefined : none}
		subbar={section.length ? path : undefined}
		{bar}
		{paper}
		{focus}
		data-testid="notes-page"
	>
		{#if note}
			{#key `${note.id}:${store.rev}`}
				<div data-toc-content>
					<PageEditor
						id={note.id}
						initialDoc={note.doc}
						label="{note.title || 'Untitled'} note"
						section={section.length ? section : null}
						onsectiongone={() => onsection([])}
						{onsection}
						{services}
						hemingway={hemingway ? writingSetting.hemingway : null}
						onchange={(doc, id) => store.setDoc(id, doc)}
						{onready}
					/>
				</div>
			{/key}
		{/if}
	</PageShell>
</div>

{#snippet path()}
	<HeadingPathBar title={note?.title || 'Untitled'} path={section} onnavigate={(depth) => onsection(section.slice(0, depth))} />
{/snippet}

{#snippet none()}
	<EmptyState icon="lucide:file-text" title="No note selected" />
{/snippet}
