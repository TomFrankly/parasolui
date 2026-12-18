<script lang="ts">
	import { docHeadings, PageEditor, type DirectiveViews, type LinkOpener, type LinkSearch, type LinkSuggestion, type PageEditorHandle, type SectionStep } from '@parasolui/editor'
	import Video from './pageeditor/video.svelte'
	import { Button } from '@parasolui/ui/button'
	import * as Select from '@parasolui/ui/select'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const h = (level: number, text: string) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('Call me Ishmael. Some years ago, never mind how long precisely, I thought I would sail about a little.'),
			// A link with a rel, as a page read from Markdown has it: `[the chandler](https://example.com/chandler){rel="nofollow sponsored"}`.
			{ type: 'paragraph', content: [{ type: 'text', text: 'Stores came from ' }, { type: 'text', text: 'the chandler', marks: [{ type: 'link', attrs: { href: 'https://example.com/chandler', attributes: '{rel="nofollow sponsored"}' } }] }, { type: 'text', text: ' on the wharf.' }] },
			// A link to one of the app's own pages (a chapter, below): its card has Open in new tab, and ⌘-click opens it there.
			{ type: 'paragraph', content: [{ type: 'text', text: 'It all began in ' }, { type: 'text', text: 'Loomings', marks: [{ type: 'link', attrs: { href: '/loomings/' } }] }, { type: 'text', text: '.' }] },
			// A page inside this one (a page block): without a pages service it draws the title it was saved with.
			{ type: 'page', attrs: { page: 'ship-log', title: 'Ship’s log' } },
			// Blocks a page read from Markdown has with `directives` and `htmlComments`: `<!--more-->`, `::youtube[…]{start=42}`, `::table[3]`.
			{ type: 'html_comment', attrs: { source: '<!--more-->' } },
			{ type: 'directive', attrs: { name: 'youtube', label: 'dQw4w9WgXcQ', attributes: '{start=42}' } },
			{ type: 'directive', attrs: { name: 'table', label: '3', attributes: null } },
			h(2, 'The voyage'), p('Whenever I find myself growing grim about the mouth, I account it high time to get to sea.'), h(3, 'Provisions'), p('A carpet-bag, a few shirts, and the hope of a whale.'), h(2, 'The crew'), p('Queequeg, a harpooneer, and his tomahawk pipe.'),
		],
	})
	let editor = $state<PageEditorHandle>()
	let readOnly = $state(false)
	let linkOptions = $state(true)
	let linkPreview = $state(true)
	let webSearch = $state(true)
	// `youtube` is drawn by this example's own component and has a row in the / menu; `table` has none, so it shows the editor's box.
	const directives: DirectiveViews = { youtube: { view: Video, insert: { label: 'YouTube video', icon: 'lucide:film' } } }
	// The link field searches these chapters (`linkSearch`), as an app's search would answer: by
	// title or slug, and a pasted address of one (example.com/<slug>/, a path) as its match.
	let linkSearchOn = $state(true)
	const chapters = ['Loomings', 'The Carpet-Bag', 'The Spouter-Inn', 'The Counterpane', 'Breakfast', 'The Street', 'The Chapel', 'The Pulpit', 'The Sermon', 'A Bosom Friend'].map((title, i): LinkSuggestion => {
		const slug = title.toLowerCase().replace(/[^a-z]+/g, '-')
		return { href: `/${slug}/`, title, subtitle: `/${slug}/ · Chapter ${i + 1}`, kind: 'Page', group: 'Pages' }
	})
	const linkSearch: LinkSearch = async (query) => {
		await new Promise((r) => setTimeout(r, 120))
		const q = query.toLowerCase().replace(/^(https?:\/\/)?(www\.)?example\.com/, '').replace(/#.*$/, '')
		const exact = chapters.find((c) => c.href === `/${q.replace(/^\/|\/$/g, '')}/`)
		if (exact) return [{ ...exact, match: true }]
		return chapters.filter((c) => c.title.toLowerCase().includes(q) || c.href.includes(q))
	}
	// The app's own pages for `linkOpener`: a chapter's path opens "in a new tab" (here, named under the page).
	let opened = $state('')
	const linkOpener: LinkOpener = {
		canOpen: (href) => chapters.some((c) => c.href === href),
		open: (href, how) => (opened = `${chapters.find((c) => c.href === href)?.title ?? href}${how.newTab ? ', in a new tab' : ''}`),
	}
	let at = $state('')
	const heads = $derived(docHeadings(doc))
	/** The path to a heading: the headings above it of a higher level, then itself. */
	const section = $derived.by((): SectionStep[] => {
		const i = heads.findIndex((x) => String(x.at) === at)
		if (i < 0) return []
		const path = [heads[i]]
		for (let j = i - 1; j >= 0; j--) if (heads[j].level < path[0].level) path.unshift(heads[j])
		return path.map(({ level, text }) => ({ level, text }))
	})
	const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
</script>

<div class="flex flex-col gap-3" data-testid="page-editor-demo">
	<div class="flex flex-wrap items-center gap-3">
		<div class="flex items-center gap-2">
			<Switch id="pe-read-only" bind:checked={readOnly} />
			<Label for="pe-read-only">Read only</Label>
		</div>
		<div class="flex items-center gap-2">
			<Switch id="pe-link-options" bind:checked={linkOptions} />
			<Label for="pe-link-options">Link options</Label>
		</div>
		<div class="flex items-center gap-2">
			<Switch id="pe-link-search" bind:checked={linkSearchOn} />
			<Label for="pe-link-search">Link search</Label>
		</div>
		<div class="flex items-center gap-2">
			<Switch id="pe-link-preview" bind:checked={linkPreview} />
			<Label for="pe-link-preview">Link preview</Label>
		</div>
		<div class="flex items-center gap-2">
			<Switch id="pe-web-search" bind:checked={webSearch} />
			<Label for="pe-web-search">Search the web</Label>
		</div>
		<!-- An app's command palette's Insert link: the handle's editLink(). The press keeps the page's selection. -->
		<Button size="sm" variant="outline" onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={() => editor?.editLink()} data-testid="pe-insert-link">Insert link</Button>
		<Select.Root type="single" bind:value={at}>
			<Select.Trigger size="sm" class="w-48" aria-label="Section">{heads.find((x) => String(x.at) === at)?.text ?? 'Whole page'}</Select.Trigger>
			<Select.Content>
				<Select.Item value="" label="Whole page" />
				{#each heads as x (x.at)}
					<Select.Item value={String(x.at)} label={x.text} />
				{/each}
			</Select.Content>
		</Select.Root>
	</div>
	<div class="grid gap-4 md:grid-cols-[1fr_14rem]">
		<div class="min-w-0 rounded-lg border border-border p-4 pl-10">
			{#if section.length}<p class="mb-2 font-semibold" data-testid="section-title">{section[section.length - 1].text}</p>{/if}
			<PageEditor {doc} {readOnly} {section} {linkOptions} {linkPreview} {linkOpener} {webSearch} linkSearch={linkSearchOn ? linkSearch : undefined} {directives} htmlComments onsectiongone={() => (at = '')} onchange={(d) => (doc = d)} onready={(e) => (editor = e)} />
		</div>
		<section class="flex min-w-0 flex-col gap-1" aria-label="Recent actions">
			<span class="text-label font-medium text-muted-foreground">Recent actions</span>
			{#if !editor?.history.steps.length}<span class="text-label text-muted-foreground">Type in the page: each change is a step.</span>{/if}
			{#each editor?.history.steps ?? [] as step, i (i)}
				<Button size="sm" variant="ghost" class="h-auto justify-start py-1 text-left font-normal {i >= (editor?.history.depth ?? 0) ? 'text-muted-foreground line-through' : ''}" aria-current={i === (editor?.history.depth ?? 0) - 1 ? 'step' : undefined} onclick={() => editor?.history.goTo(i + 1)}>
					<span class="flex min-w-0 flex-col"><span class="truncate">{step.summary}</span><span class="text-label text-muted-foreground tabular-nums">{time(step.at)}</span></span>
				</Button>
			{/each}
			{#if editor?.history.steps.length}<Button size="sm" variant="ghost" class="justify-start font-normal" onclick={() => editor?.history.goTo(0)}>Undo all</Button>{/if}
		</section>
	</div>
	{#if opened}<p class="text-label" data-testid="pe-opened">Opened {opened}</p>{/if}
	<p class="text-label text-muted-foreground">Read only stops changes but keeps selecting and copying. With Link options on, click "the chandler": its bar says Nofollow and Sponsored, and its Link options button sets them and Open in new tab. With Link search on, select some words and press ⌘K: type part of a chapter's name (spouter) or paste example.com/the-chapel/ to find it. With `directives` and `htmlComments`, the Read more line, the video and the table are each one block: click one to select it, drag its grip to move it, and type /youtube to put in another. A section shows one heading's part of the page (its title above, as an app would), while the page saved is still the whole one. Recent actions is the editor's own undo stack: click a step to go back to it or forward again, as ⌘Z and ⇧⌘Z do. Insert link is what an app's command palette offers (the handle's `editLink()`): select some words, or put the caret in a link, and press it. Rest the pointer on Loomings, a link to one of the app's own chapters (`linkOpener`): its card has Open in new tab, and ⌘-click opens it there too. With Search the web on, right-click selected words for Search the web for “…” (DuckDuckGo here; an app passes its own engine).</p>
</div>
