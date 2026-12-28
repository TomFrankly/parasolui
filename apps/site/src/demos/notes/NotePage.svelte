<!--
  The open note: its title and page (PageShell with PageEditor under the title), and the path bar
  while one heading's section is shown (the title is then that heading, with its level before it). Paper, Focus and Hemingway mode are the kit's. Loaded after the lists, so they show first.
  In Plain Text Mode the page is its Markdown in the kit's source editor (MarkdownSource, CodeMirror),
  fetched the first time the mode is on; an edit there is read back into the page.
-->
<script lang="ts">
	import { untrack, type Component, type Snippet } from 'svelte'
	import type { Schema } from 'prosemirror-model'
	import { HeadingPathBar, PageShell } from '@parasolui/views'
	import PageEditor from '@parasolui/editor/page-editor'
	import type { PageEditorHandle, SectionStep } from '@parasolui/editor'
	import { EmptyState } from '@parasolui/ui/desktop'
	import { writingSetting } from '@parasolui/ui/writing'
	import { docJSON, readDoc, schema as pageSchema } from '@parasolui/editor/schema'
	import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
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
		plain = false,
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
		/** Plain Text Mode: the note's Markdown as plain text, in place of the rich page. */
		plain?: boolean
	} = $props()

	// While a heading's section is shown the title is that heading: typing renames it.
	let page = $state<ReturnType<typeof PageEditor>>()
	const head = $derived(section.at(-1) ?? null)
	let headTyped = $state<string | null>(null)
	function titleInput(e: Event & { currentTarget: HTMLTextAreaElement }) {
		const text = e.currentTarget.value
		if (!head) return note && store.setTitle(note.id, text)
		headTyped = text
		page?.renameSection(text.replace(/\n/g, ' '))
	}
	// A section shows from its top; the whole page comes back with the heading it showed in view.
	let titleEl = $state<HTMLTextAreaElement>()
	let was: { note?: string; path: SectionStep[] } = { path: [] }
	$effect(() => {
		const now = { note: note?.id, path: section }
		const before = was
		was = now
		headTyped = null
		if (now.note !== before.note || (!now.path.length && !before.path.length)) return
		const scroll = untrack(() => titleEl)?.closest<HTMLElement>('.dv-scroll')
		// After the editor has shown the change.
		requestAnimationFrame(() => {
			if (!now.path.length) return page?.headingElement(before.path)?.scrollIntoView({ block: 'start' })
			// Not the same section renamed.
			const renamed = now.path.length === before.path.length && now.path.every((s, i) => i === now.path.length - 1 || s.text === before.path[i].text)
			if (scroll && !renamed) scroll.scrollTop = 0
		})
	})

	const services = { uploads: { upload: keepPicture } }

	// Plain Text Mode. The source editor's code (CodeMirror) is fetched the first time it's on.
	let MarkdownSource = $state<Component<any> | null>(null)
	$effect(() => {
		if (plain && !MarkdownSource) void import('@parasolui/editor/source').then((m) => (MarkdownSource = m.MarkdownSource))
	})
	/** The rich page's schema, once it has shown; the kit's page schema before that. */
	let schema: Schema = pageSchema
	function ready(editor: PageEditorHandle) {
		schema = editor.view.state.schema
		onready(editor)
	}
	/**
	 * The Markdown the source editor starts from: written when the mode turns on or another note
	 * opens, not on each edit, so what's typed is never rewritten under the caret.
	 */
	let markdown = $state('')
	let markdownOf = ''
	$effect(() => {
		const key = plain && note ? `${note.id}:${store.rev}` : ''
		if (key === markdownOf) return
		markdownOf = key
		if (key && note) markdown = untrack(() => writeMarkdown(readDoc(schema, note.doc).doc))
	})
	/** An edit in the source: the page read back from its Markdown. */
	function typed(text: string) {
		if (note) store.setDoc(note.id, docJSON(fromMarkdown(text, schema)))
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col">
	<PageShell
		focusOnMount={false}
		title={head ? (headTyped ?? head.text) : (note?.title ?? '')}
		titleBadge={head ? `H${head.level}` : undefined}
		bind:titleEl
		ontitleinput={titleInput}
		ontitleblur={() => (headTyped = null)}
		toc={false}
		label={note ? `${note.title || 'Untitled'} note` : 'Note'}
		empty={note ? undefined : none}
		subbar={section.length ? path : undefined}
		{bar}
		{paper}
		{focus}
		data-testid="notes-page"
	>
		{#if note && plain}
			<div data-toc-content class="notes-plain">
				{#if MarkdownSource}
					{#key `${note.id}:${store.rev}`}
						<MarkdownSource value={markdown} label="{note.title || 'Untitled'} note, Markdown" placeholder="Write in Markdown" onchange={typed} data-testid="notes-plain-text" />
					{/key}
				{:else}
					<pre class="notes-plain-wait" aria-busy="true">{markdown}</pre>
				{/if}
			</div>
		{:else if note}
			{#key `${note.id}:${store.rev}`}
				<div data-toc-content>
					<PageEditor
						bind:this={page}
						id={note.id}
						initialDoc={note.doc}
						label="{note.title || 'Untitled'} note"
						section={section.length ? section : null}
						onsectiongone={() => onsection([])}
						{onsection}
						{services}
						hemingway={hemingway ? writingSetting.hemingway : null}
						onchange={(doc, id) => store.setDoc(id, doc)}
						onready={ready}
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

<style>
	/* Until the source editor has loaded: the text as it will show, in its font and lines. */
	.notes-plain-wait {
		margin: 0;
		font-family: var(--parasol-font-mono, ui-monospace, monospace);
		font-size: calc(var(--parasol-type-page-body) * var(--parasol-editor-scale, 1) * 0.9);
		line-height: var(--parasol-editor-line, calc(var(--parasol-leading-page-body) * var(--parasol-editor-scale, 1)));
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		color: var(--foreground);
	}
</style>
