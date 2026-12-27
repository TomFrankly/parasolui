<!--
  Edit mode, on the dev server only: the page in the kit's PageEditor, read from its Markdown and
  saved back to its file in docs/ (`__docs/save`, scripts/docs-plugin.mjs). It looks like the page
  it edits: the title and summary are typed in place, with the keys between them and the text a
  page shell has (TitleFlow: Enter and Down go into the text, Up and Backspace come back), and a
  save writes them, with the status (Published, Draft, Stub), to the front matter (`withMeta`).
  The bar is the page's own head row: the breadcrumbs, whether it's saved, then Status, Save, Done. A pasted or dropped
  picture is saved in docs/images/<page>/ and the page keeps a path relative to its file. A change
  to the file from elsewhere (an agent, another tab) comes in when nothing here is unsaved.
  App.svelte loads this with a dynamic import behind `import.meta.env.DEV`, so a build has none of it.
-->
<script lang="ts">
	import { onDestroy, type Snippet } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import type { PageEditorHandle } from '@parasolui/editor'
	import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
	import { BarButton } from '@parasolui/ui/desktop'
	import type { DocsPage } from 'virtual:docs'
	import type { AppIconName } from '../app-icons'
	import { site } from 'virtual:docs'
	import { docsSchema, type PMNode } from '../markdown'
	import { toaster } from '../toaster'
	import { editing } from './editing.svelte'
	import FileView from './FileView.svelte'
	import ExampleView from './ExampleView.svelte'

	let {
		page: opened,
		onclose,
		crumbs,
	}: {
		page: DocsPage
		onclose: (page: DocsPage) => void
		/** The page's breadcrumbs, at the start of the bar. */
		crumbs?: Snippet
	} = $props()

	type Status = 'ready' | 'draft' | 'stub'
	type Meta = { title: string; summary: string; status: Status }
	/** The page's status: only Published pages are in a build; Draft and Stub are on the dev server only. */
	const STATUS: { value: Status; label: string; icon: AppIconName }[] = [
		{ value: 'ready', label: 'Published', icon: 'lucide:circle-check' },
		{ value: 'draft', label: 'Draft', icon: 'lucide:pencil' },
		{ value: 'stub', label: 'Stub', icon: 'lucide:circle' },
	]
	const metaOf = (p: DocsPage): Meta => ({ title: p.meta.title ?? '', summary: p.meta.summary ?? '', status: (p.meta.status as Status) ?? 'draft' })

	// svelte-ignore state_referenced_locally
	let page = $state(opened)
	// svelte-ignore state_referenced_locally
	editing.page = page
	onDestroy(() => (editing.page = null))

	/** The body as last saved (or read): what "unsaved" is measured against. */
	// svelte-ignore state_referenced_locally
	let saved = $state(page.body)
	// svelte-ignore state_referenced_locally
	let doc = $state<PMNode>(fromMarkdown(page.body, docsSchema))
	let body = $state<string | null>(null)
	/** The title, summary and status as last saved, and as typed. */
	// svelte-ignore state_referenced_locally
	let savedMeta = $state<Meta>(metaOf(page))
	// svelte-ignore state_referenced_locally
	let meta = $state<Meta>(metaOf(page))
	const metaDirty = $derived(meta.title !== savedMeta.title || meta.summary !== savedMeta.summary || meta.status !== savedMeta.status)
	const status = $derived(STATUS.find((s) => s.value === meta.status) ?? STATUS[1])

	// The keys between the summary and the text, as a page shell has them; the title comes first.
	const flow = setTitleFlow(new TitleFlow())
	let titleEl = $state<HTMLTextAreaElement | null>(null)
	let summaryEl = $state<HTMLTextAreaElement | null>(null)
	$effect(() => {
		flow.field = summaryEl
	})
	/** In the title: Enter, Tab and Down on its last line go to the summary. */
	function titleKeys(e: KeyboardEvent) {
		const field = e.currentTarget as HTMLTextAreaElement
		const atEnd = field.selectionStart === field.value.length
		if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowDown' && atEnd)) {
			e.preventDefault()
			summaryEl?.focus()
			summaryEl?.setSelectionRange(0, 0)
		} else if (e.key === 'Escape') field.blur()
	}
	/** In the summary: Up at its start, or Backspace in an empty one, goes back to the title. */
	function summaryKeys(e: KeyboardEvent) {
		const field = e.currentTarget as HTMLTextAreaElement
		const atStart = field.selectionStart === 0 && field.selectionEnd === 0
		if ((e.key === 'ArrowUp' && atStart) || (e.key === 'Backspace' && !field.value) || (e.key === 'Tab' && e.shiftKey)) {
			e.preventDefault()
			titleEl?.focus()
			titleEl?.setSelectionRange(titleEl.value.length, titleEl.value.length)
			return
		}
		flow.keydown(e)
	}
	let saving = $state(false)
	/** The file changed on disk while this page had unsaved changes. */
	let changedOnDisk = $state(false)
	let editor: PageEditorHandle | null = null

	const dirty = $derived((body !== null && body !== saved) || metaDirty)
	const api = (route: string) => `${site.base}__docs/${route}?id=${encodeURIComponent(page.id)}`

	async function reload(): Promise<DocsPage | null> {
		const res = await fetch(api('page'))
		return res.ok ? ((await res.json()) as DocsPage) : null
	}

	function open(next: DocsPage) {
		page = next
		editing.page = next
		saved = next.body
		body = null
		savedMeta = metaOf(next)
		meta = metaOf(next)
		changedOnDisk = false
		doc = fromMarkdown(next.body, docsSchema)
	}

	async function save(): Promise<boolean> {
		editor?.flush()
		if (!dirty) return true
		if (!meta.title.trim()) {
			toaster.error('Not saved', { description: 'A page needs a title.' })
			titleEl?.focus()
			return false
		}
		saving = true
		try {
			const wroteMeta = { ...meta }
			const res = await fetch(api('save'), {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ body: body ?? saved, hash: page.hash, meta: metaDirty ? wroteMeta : undefined }),
			})
			if (res.status === 409) {
				changedOnDisk = true
				toaster.error('Not saved', { description: 'The file changed since this page read it. Load it, or copy your changes first.' })
				return false
			}
			if (!res.ok) {
				toaster.error('Not saved', { description: ((await res.json()) as { error: string }).error })
				return false
			}
			const wrote = body ?? saved
			savedMeta = wroteMeta
			const fresh = await reload()
			if (fresh) {
				page = fresh
				editing.page = fresh
			}
			saved = wrote
			return true
		} finally {
			saving = false
		}
	}

	async function done() {
		if (await save()) onclose((await reload()) ?? page)
	}

	async function loadFromDisk() {
		const fresh = await reload()
		if (fresh) open(fresh)
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key === 's') {
			event.preventDefault()
			void save()
		}
	}

	const images = /^(?:\.\.\/)+(images\/.+)$/
	const services = {
		uploads: {
			async upload(file: File, type: string) {
				const name = encodeURIComponent(file.name || 'picture')
				const res = await fetch(`${api('upload')}&name=${name}`, { method: 'POST', headers: { 'content-type': type || file.type }, body: file })
				const answer = (await res.json()) as { src?: string; error?: string }
				if (!res.ok || !answer.src) throw new Error(answer.error ?? 'The image was not saved.')
				return answer.src
			},
		},
		mediaPaths: {
			url: (src: string) => {
				const m = images.exec(src)
				return m ? `${site.base}${m[1]}` : src
			},
			path: (url: string) => {
				const at = url.indexOf(`${site.base}images/`)
				if (at < 0) return url
				const depth = page.id.split('/').length - 1
				return `${'../'.repeat(depth)}${url.slice(at + site.base.length)}`
			},
		},
	}

	if (import.meta.hot) {
		const changed = async ({ id, hash }: { id: string; hash: string }) => {
			if (id !== page.id || hash === page.hash) return
			const fresh = await reload()
			if (!fresh || fresh.hash === page.hash) return
			if (fresh.body === (body ?? saved)) {
				page = fresh
				editing.page = fresh
				saved = fresh.body
			} else if (dirty) changedOnDisk = true
			else open(fresh)
		}
		import.meta.hot.on('docs:changed', changed)
		onDestroy(() => import.meta.hot?.off('docs:changed', changed))
	}
</script>

<svelte:window {onkeydown} />

<div class="docs-edit">
	<div class="docs-head docs-edit-bar" role="toolbar" aria-label="Edit page">
		{@render crumbs?.()}
		<span class="docs-edit-state" data-testid="docs-edit-state">
			{#if saving}Saving…{:else if changedOnDisk}The file changed on disk{:else if dirty}Unsaved changes{:else}Saved<span class="docs-edit-file">{' to '}<code>{page.file}</code></span>{/if}
		</span>
		{#if changedOnDisk}
			<BarButton icon="lucide:refresh-cw" label="Load from disk" short="Load" onclick={loadFromDisk} data-testid="docs-load" />
		{/if}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<BarButton {...props} icon={status.icon} label={status.label} data-testid="docs-status" />{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end">
				<DropdownMenu.RadioGroup value={meta.status} onValueChange={(v) => v && (meta.status = v as Status)}>
					{#each STATUS as s (s.value)}
						<DropdownMenu.RadioItem value={s.value} data-testid="docs-status-{s.value}">{s.label}</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<BarButton icon="lucide:save" label="Save" onclick={save} disabled={!dirty || saving} data-testid="docs-save" />
		<BarButton icon="lucide:check" label="Done" onclick={done} disabled={saving} data-testid="docs-done" />
	</div>
	<div class="docs-article docs-edit-page">
		<!-- The title and summary are the page's own, typed in place: the caret shows focus, as in the text below (data-focus-park). -->
		<textarea
			data-focus-park
			bind:this={titleEl}
			bind:value={meta.title}
			class="docs-title docs-edit-field parasol-field-text"
			rows="1"
			placeholder="Untitled"
			aria-label="Title"
			onkeydown={titleKeys}
			onpaste={(e) => flow.paste(e)}
			data-testid="docs-edit-title"
		></textarea>
		<textarea
			data-focus-park
			bind:this={summaryEl}
			bind:value={meta.summary}
			class="docs-lead docs-edit-field parasol-field-text"
			rows="1"
			placeholder="Add a summary"
			aria-label="Summary"
			onkeydown={summaryKeys}
			onpaste={(e) => flow.paste(e)}
			data-testid="docs-edit-summary"
		></textarea>
		<PageEditor
			id={page.id}
			{doc}
			output="node"
			label={meta.title || page.meta.title}
			directives={{ file: FileView, example: ExampleView }}
			codeBlocks={{ lineNumbers: true }}
			htmlComments
			footnotes
			{services}
			onready={(handle) => (editor = handle)}
			onchange={(next) => {
				if (next) body = writeMarkdown(next as PMNode)
			}}
		/>
	</div>
</div>
