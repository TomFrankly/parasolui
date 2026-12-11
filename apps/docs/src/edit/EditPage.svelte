<!--
  Edit mode, on the dev server only: the page in the kit's PageEditor, read from its Markdown and
  saved back to its file in docs/ (`__docs/save`, scripts/docs-plugin.mjs). A pasted or dropped
  picture is saved in docs/images/<page>/ and the page keeps a path relative to its file. A change
  to the file from elsewhere (an agent, another tab) comes in when nothing here is unsaved.
  App.svelte loads this with a dynamic import behind `import.meta.env.DEV`, so a build has none of it.
-->
<script lang="ts">
	import { onDestroy } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import type { PageEditorHandle } from '@parasolui/editor'
	import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
	import { BarButton } from '@parasolui/ui/desktop'
	import type { DocsPage } from 'virtual:docs'
	import { site } from 'virtual:docs'
	import { docsSchema, type PMNode } from '../markdown'
	import { toaster } from '../toaster'
	import { editing } from './editing.svelte'
	import FileView from './FileView.svelte'
	import ExampleView from './ExampleView.svelte'

	let { page: opened, onclose }: { page: DocsPage; onclose: (page: DocsPage) => void } = $props()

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
	let saving = $state(false)
	/** The file changed on disk while this page had unsaved changes. */
	let changedOnDisk = $state(false)
	let editor: PageEditorHandle | null = null

	const dirty = $derived(body !== null && body !== saved)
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
		changedOnDisk = false
		doc = fromMarkdown(next.body, docsSchema)
	}

	async function save(): Promise<boolean> {
		editor?.flush()
		if (!dirty || body === null) return true
		saving = true
		try {
			const res = await fetch(api('save'), {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ body, hash: page.hash }),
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
			const wrote = body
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
	<div class="docs-edit-bar" role="toolbar" aria-label="Edit page">
		<span class="docs-edit-state" data-testid="docs-edit-state">
			{#if saving}Saving…{:else if changedOnDisk}The file changed on disk{:else if dirty}Unsaved changes{:else}Saved to <code>{page.file}</code>{/if}
		</span>
		{#if changedOnDisk}
			<BarButton icon="lucide:refresh-cw" label="Load from disk" short="Load" onclick={loadFromDisk} data-testid="docs-load" />
		{/if}
		<BarButton icon="lucide:save" label="Save" onclick={save} disabled={!dirty || saving} data-testid="docs-save" />
		<BarButton icon="lucide:check" label="Done" onclick={done} disabled={saving} data-testid="docs-done" />
	</div>
	<div class="docs-scroll">
		<div class="docs-article docs-edit-page max-w-3xl">
			<PageEditor
				id={page.id}
				{doc}
				output="node"
				label={page.meta.title}
				directives={{ file: FileView, example: ExampleView }}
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
</div>
