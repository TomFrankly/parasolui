<!-- The kit's parts that hold typing or a person's work, one per `?at=`, with what the app has been given shown as text. -->
<script lang="ts">
	import { MarkupMode } from '@parasolui/markup'
	import { vaultKeyStore } from '@parasolui/sources'
	import { Button } from '@parasolui/ui/button'
	import { ChatComposer } from '@parasolui/ui/chat'
	import { DesktopShell, SettingRow, SettingsDialog } from '@parasolui/ui/desktop'
	import * as Dialog from '@parasolui/ui/dialog'
	import * as Drawer from '@parasolui/ui/drawer'
	import { Input } from '@parasolui/ui/input'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { lazy, openLater } from '@parasolui/ui/lazy'
	import { NumberField } from '@parasolui/ui/number-field'
	import { offline } from '@parasolui/ui/offline'
	import { TagPicker } from '@parasolui/ui/tag-picker'
	import { Textarea } from '@parasolui/ui/textarea'
	import { TimeField } from '@parasolui/ui/time-field'
	import { createToaster, Toaster } from '@parasolui/ui/toast'
	import { askBeforeLeaving } from '@parasolui/ui/unsaved'
	import { onMount } from 'svelte'

	const at = new URLSearchParams(location.search).get('at')
	const toaster = createToaster()

	let open = $state(false)
	let feedback = $state('')
	let size = $state(10)
	let seconds = $state(60)
	let name = $state('Old name')
	let renaming = $state(false)
	let made = $state<string[]>([])
	let picker = $state(false)
	let details = $state(false)

	// A page that holds what was typed until it's saved, under its dialogs.
	let note = $state('')
	if (at === 'page') onMount(() => askBeforeLeaving(() => note !== ''))

	// A composer whose send fails after a moment, and one that turns it down.
	let message = $state('')
	let failed = $state('')
	const refuse = new URLSearchParams(location.search).has('refuse')
	async function send() {
		if (refuse) {
			// Not signed in, say: the app doesn't take it.
			failed = 'Sign in to send'
			return false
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
</script>

<svelte:window onunhandledrejection={(e) => e.preventDefault()} />

{#if at === 'dialog' || at === 'drawer'}
	{@const Part = at === 'dialog' ? Dialog : Drawer}
	<Button onclick={() => (open = true)}>Open</Button>
	<Part.Root bind:open unsaved={feedback !== ''}>
		<Part.Content class="flex flex-col gap-3 p-6">
			<Part.Title>Edit</Part.Title>
			<Textarea aria-label="Feedback" bind:value={feedback} />
			<Button onclick={() => ((open = false), (feedback = ''))}>Send</Button>
			<NumberField bind:value={size} label="Size" />
			<TimeField bind:value={seconds} label="Length" />
			<InlineEdit value={name} bind:editing={renaming} label="Name" oncommit={(text) => text && (name = text)} />
			<Button onclick={() => (renaming = true)}>Rename</Button>
		</Part.Content>
	</Part.Root>
	<p data-testid="given">{size} · {seconds} · {name}</p>
{:else if at === 'settings'}
	<Button onclick={() => (open = true)}>Open</Button>
	<SettingsDialog bind:open pages={[{ id: 'general', label: 'General' }, { id: 'about', label: 'About' }]}>
		{#snippet content(p)}
			{#if p.id === 'general'}
				<SettingRow label="Workspace name"><Input aria-label="Workspace name" value={name} onchange={(e) => (name = e.currentTarget.value)} /></SettingRow>
				<SettingRow label="Size"><NumberField bind:value={size} label="Size" /></SettingRow>
				<SettingRow label="Signature"><Input aria-label="Signature" bind:value={feedback} /></SettingRow>
			{/if}
		{/snippet}
	</SettingsDialog>
	<p data-testid="given">{size} · {name} · {feedback}</p>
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
{:else if at === 'page'}
	<DesktopShell fill="window">
		<Textarea aria-label="Note" bind:value={note} />
		<Button onclick={() => (details = true)}>Details</Button>
		<Button onclick={() => (open = true)}>Open</Button>
	</DesktopShell>
	<Dialog.Root bind:open unsaved={feedback !== ''}>
		<Dialog.Content class="flex flex-col gap-3 p-6">
			<Dialog.Title>Edit</Dialog.Title>
			<Textarea aria-label="Feedback" bind:value={feedback} />
			<Button onclick={() => (details = true)}>Details</Button>
		</Dialog.Content>
	</Dialog.Root>
	<Dialog.Root bind:open={details}>
		<Dialog.Content class="p-6"><Dialog.Title>About this page</Dialog.Title></Dialog.Content>
	</Dialog.Root>
{:else if at === 'markup'}
	<MarkupMode enabled app="Loss" find={null} />
	<h1>Heading</h1>
	<p>A paragraph to mark.</p>
	<p>Another one.</p>
{/if}
<Toaster {toaster} undoKey />
