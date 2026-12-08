<!--
  ChatComposer: one line that grows to five. Enter sends, Shift+Enter breaks the line, Esc leaves
  the field. Paste an image, drop files on it, or use the plus button: images and PDFs show as
  tiles above the text, anything else is refused with a line saying why. The tools line under the
  field holds the plus button and a model menu and never wraps. While a reply runs, Send is Stop.
-->
<script lang="ts">
	import { ChatAttachment, ChatComposer } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	const MODELS = ['Claude Opus 5.5', 'Claude Sonnet 5.5', 'Claude Haiku 5.5']
	let model = $state(MODELS[1])
	type Pending = { id: number; name: string; url?: string }
	let files = $state<Pending[]>([])
	let running = $state(false)
	let sent = $state('')
	let timer: ReturnType<typeof setTimeout> | undefined

	function take(list: File[]) {
		const ok = list.filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf')
		const refused = list.filter((f) => !ok.includes(f))
		files = [...files, ...ok.map((f, i) => ({ id: Date.now() + i, name: f.name || 'Pasted image.png', url: f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined }))]
		sent = refused.length ? `Can’t attach ${refused.map((f) => f.name).join(', ')}: only images and PDFs.` : sent
	}

	function send(text: string) {
		sent = `Sent${files.length ? ` with ${files.length} file${files.length > 1 ? 's' : ''}` : ''}${text ? `: ${text}` : ''}`
		files = []
		running = true
		timer = setTimeout(() => (running = false), 3000)
	}
</script>

<div class="flex max-w-xl flex-col gap-3">
	<ChatComposer
		placeholder="Ask anything…"
		{running}
		onsubmit={send}
		onfiles={take}
		accept="image/*,application/pdf"
		hasAttachments={files.length > 0}
		onstop={() => {
			clearTimeout(timer)
			running = false
		}}>
		{#snippet attachments()}
			{#if files.length}
				{#each files as file (file.id)}
					<ChatAttachment
						variant="tile"
						name={file.name}
						thumbnail={file.url}
						onremove={() => (files = files.filter((f) => f !== file))} />
				{/each}
			{/if}
		{/snippet}
		{#snippet tools()}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="sm"
							class="min-w-0 justify-start font-normal"
							aria-label="Model: {model}">
							<ParasolIcon
								name="lucide:sparkles"
								class="size-3.5" />
							<span class="truncate">{model}</span>
							<ParasolIcon
								name="lucide:chevron-down"
								data-icon="inline-end"
								class="text-muted-foreground" />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					side="top"
					align="start">
					<DropdownMenu.RadioGroup bind:value={model}>
						{#each MODELS as m (m)}<DropdownMenu.RadioItem value={m}>{m}</DropdownMenu.RadioItem>{/each}
					</DropdownMenu.RadioGroup>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/snippet}
	</ChatComposer>
	<p
		class="m-0 text-label text-muted-foreground"
		aria-live="polite">{sent || 'Type and press Enter, or paste an image.'}</p>
</div>
