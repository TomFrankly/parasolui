<!-- The kit's parts that hold typing or a person's work, one per `?at=`, with what the app has been given shown as text. -->
<script lang="ts">
	import { MarkupMode } from '@parasolui/markup'
	import { vaultKeyStore } from '@parasolui/sources'
	import { Button } from '@parasolui/ui/button'
	import { ChatComposer } from '@parasolui/ui/chat'
	import * as Dialog from '@parasolui/ui/dialog'
	import * as Drawer from '@parasolui/ui/drawer'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { lazy, openLater } from '@parasolui/ui/lazy'
	import { NumberField } from '@parasolui/ui/number-field'
	import { offline } from '@parasolui/ui/offline'
	import { SyncTracker } from '@parasolui/ui/sync'
	import { TagPicker } from '@parasolui/ui/tag-picker'
	import { Textarea } from '@parasolui/ui/textarea'
	import { TimeField } from '@parasolui/ui/time-field'
	import { createToaster, Toaster } from '@parasolui/ui/toast'
	import { MemorySource, persistSource } from '@parasolui/views'
	import { onMount } from 'svelte'

	const at = new URLSearchParams(location.search).get('at')
	const toaster = createToaster()

	let open = $state(false)
	let size = $state(10)
	let seconds = $state(60)
	let name = $state('Old name')
	let renaming = $state(false)
	let made = $state<string[]>([])
	let picker = $state(false)

	// A composer whose send fails after a moment, and one that hands the text back at once.
	let message = $state('')
	let failed = $state('')
	const refuse = new URLSearchParams(location.search).has('refuse')
	async function send(text: string) {
		if (refuse) {
			// Not signed in, say: the app keeps what was written in the field.
			failed = 'Sign in to send'
			message = text
			return
		}
		await new Promise((r) => setTimeout(r, 50))
		failed = 'Couldn’t send'
		throw new Error('Offline')
	}

	// Code that loads later, and what an app does before a reload of the kit's.
	const panel = lazy(() => import('./gone'), 'The panel', { pick: (m) => m.default })
	let shown = $state('')
	let saves = $state(0)
	if (at === 'later') onMount(() => offline.start({ toaster, beforeReload: () => void (localStorage.setItem('saved', 'yes'), saves++) }))
	if (at === 'keys') Object.assign(window, { keys: vaultKeyStore('loss-keys') })
	// An edit saved to a server that can't be reached.
	const sync = new SyncTracker({ toaster })
	let rating = $state('')

	// A list kept in localStorage, as docs/guides/database-app.md has it.
	const kept = at === 'source' ? persistSource(new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }], ['a', 'b'].map((id) => ({ id, values: { name: id } }))), { key: 'loss-source' }) : null
</script>

<svelte:window onunhandledrejection={(e) => e.preventDefault()} />

{#if at === 'dialog' || at === 'drawer'}
	{@const Part = at === 'dialog' ? Dialog : Drawer}
	<Button onclick={() => (open = true)}>Open</Button>
	<Part.Root bind:open>
		<Part.Content class="flex flex-col gap-3 p-6">
			<Part.Title>Edit</Part.Title>
			<Textarea aria-label="Feedback" />
			<NumberField bind:value={size} label="Size" />
			<TimeField bind:value={seconds} label="Length" />
			<InlineEdit value={name} bind:editing={renaming} label="Name" oncommit={(text) => text && (name = text)} />
			<Button onclick={() => (renaming = true)}>Rename</Button>
		</Part.Content>
	</Part.Root>
	<p data-testid="given">{size} · {seconds} · {name}</p>
{:else if at === 'tags'}
	<Button onclick={() => (picker = !picker)}>Tags</Button>
	{#if picker}<TagPicker label="Tags" autofocus multiple options={made.map((label) => ({ id: label, label }))} oncreate={(label) => (made = [...made, label])} onclose={() => (picker = false)} />{/if}
	<p data-testid="given">{made.join()}</p>
{:else if at === 'composer'}
	<ChatComposer bind:value={message} onsubmit={send} />
	<p data-testid="given">{failed}</p>
{:else if at === 'later'}
	<Textarea aria-label="Note" />
	<Button onclick={() => openLater(panel, (words) => (shown = words), { toaster })}>Open panel</Button>
	<p data-testid="given">{shown}</p>
{:else if at === 'sync'}
	<input aria-label="Rating" bind:value={rating} onchange={() => sync.run({ label: 'Rating', save: () => Promise.reject(new Error('Down')) })} />
	<p data-testid="given">{sync.state}</p>
{:else if kept}
	{#each kept.source.rows as id (id)}
		<input aria-label={id} value={kept.source.cell(id, 'name').value} oninput={(e) => kept.source.write([{ row: id, field: 'name', value: e.currentTarget.value }])} />
	{/each}
{:else if at === 'markup'}
	<MarkupMode enabled app="Loss" find={null} />
	<h1>Heading</h1>
	<p>A paragraph to mark.</p>
	<p>Another one.</p>
{/if}
<Toaster {toaster} undoKey />
