<!--
  Where a message is written: a monochrome text field (rule 8)
  that grows from one line to `maxLines`, then scrolls, with Send at its end, which turns into Stop
  while an answer is being written. Enter sends, Shift+Enter breaks the line, ⌘/Ctrl+Enter sends
  too, Esc leaves the field; typing with an input method (IME) never sends mid-word.

  `attachments` draws above the text (ChatAttachment tiles or chips); `tools` is the one line under
  the field (a model menu, a context menu, New chat), which never wraps: its children truncate.

  Files: with `onfiles`, files pasted into the field or dropped on the composer are handed to it,
  and a plus button at the start of the tools line opens the file picker (`pickFiles()` too). The
  app decides what it takes (a model may read pictures but not PDFs) and says why it refused the
  rest; `accept` narrows the picker to what it takes. `hasAttachments` lets Send go with no text.

    <ChatComposer bind:value placeholder="Ask anything…" running={!!run} onsubmit={ask} onstop={stop}>
      {#snippet tools()}<ModelMenu />{/snippet}
    </ChatComposer>
-->
<script lang="ts">
	import { tick, type Snippet } from 'svelte'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'

	let {
		value = $bindable(''),
		placeholder = 'Message…',
		label = 'Message',
		running = false,
		disabled = false,
		maxLines = 5,
		sendLabel = 'Send',
		stopLabel = 'Stop',
		onsubmit,
		onstop,
		class: cls = '',
		attachments,
		tools,
		onfiles,
		accept,
		attachLabel = 'Add files',
		hasAttachments = false,
	}: {
		value?: string
		placeholder?: string
		/** The field's accessible name. */
		label?: string
		/** An answer is being written: Send becomes Stop, and Enter doesn't send. */
		running?: boolean
		disabled?: boolean
		maxLines?: number
		sendLabel?: string
		stopLabel?: string
		/** The text to send (trimmed, never empty). The field clears after it returns. */
		onsubmit: (text: string) => void
		onstop?: () => void
		class?: string
		attachments?: Snippet
		tools?: Snippet
		/** Files pasted, dropped or picked. Without it the composer takes no files. */
		onfiles?: (files: File[]) => void
		/** The picker's file types (an `<input type="file">` accept list: "image/*,.pdf"). */
		accept?: string
		/** The plus button's name and tooltip. */
		attachLabel?: string
		/** Files wait above the text: Send works with no text (onsubmit gets ""). */
		hasAttachments?: boolean
	} = $props()

	let field = $state<HTMLTextAreaElement | null>(null)
	let picker = $state<HTMLInputElement | null>(null)
	const empty = $derived(!value.trim() && !hasAttachments)
	// Send is the composer's one action: a primary button. It keeps the icon button's rounded rectangle
	// (the theme's radius) rather than the action pill, which on a square button is a circle; Stop
	// takes the same fill and shape, so the button doesn't change between the two.
	const SEND_SHAPE = 'shrink-0 rounded-[min(var(--radius-md),12px)] [--parasol-pill-r:min(var(--radius-md),12px)]'

	/** Sends what's written (the Send button calls this too). */
	export function submit() {
		const text = value.trim()
		if ((!text && !hasAttachments) || running || disabled) return
		onsubmit(text)
		value = ''
	}

	/** Opens the file picker (the plus button does this). */
	export function pickFiles() {
		if (onfiles && !disabled) picker?.click()
	}

	function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement
		const files = [...(input.files ?? [])]
		input.value = ''
		if (files.length) onfiles?.(files)
		field?.focus()
	}

	// Dropping files: the field shows where they'll go while they're dragged over the composer.
	// Counting enters and leaves keeps it lit while the pointer crosses the composer's own parts.
	let dragDepth = $state(0)
	const carriesFiles = (e: DragEvent) => !!onfiles && !disabled && !!e.dataTransfer?.types.includes('Files')
	function ondragenter(e: DragEvent) {
		if (!carriesFiles(e)) return
		e.preventDefault()
		dragDepth++
	}
	function ondragover(e: DragEvent) {
		if (!carriesFiles(e)) return
		e.preventDefault()
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
	}
	function ondragleave(e: DragEvent) {
		if (!carriesFiles(e)) return
		dragDepth = Math.max(0, dragDepth - 1)
	}
	function ondrop(e: DragEvent) {
		if (!carriesFiles(e)) return
		e.preventDefault()
		dragDepth = 0
		const files = [...(e.dataTransfer?.files ?? [])]
		if (files.length) onfiles?.(files)
		field?.focus()
	}

	export function focus() {
		field?.focus()
	}

	/** Puts `text` in the field without sending it, the caret at its end. */
	export async function setText(text: string) {
		value = text
		await tick()
		field?.focus()
		field?.setSelectionRange(text.length, text.length)
	}

	// One line that grows to maxLines, then scrolls. The scrollbar shows only once the text runs
	// past maxLines (rule 108): before that the field is as tall as its text and has nothing to scroll.
	let full = $state(false)
	/** The composer holds focus (clicked or tabbed into): it lifts, so you can tell where you're typing. */
	let active = $state(false)
	$effect(() => {
		void value
		const el = field
		if (!el) return
		el.style.height = 'auto'
		const style = getComputedStyle(el)
		const line = parseFloat(style.lineHeight) || 20
		const pad = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
		const most = line * maxLines + pad
		// A pixel of slack: line heights are fractional, and a rounding error is not overflow.
		full = el.scrollHeight > most + 1
		el.style.height = `${full ? most : el.scrollHeight}px`
	})

	/**
	 * Pasted text loses the line breaks at its end: a triple-clicked message or line copies with
	 * its paragraph break, which would leave an empty line under what was pasted.
	 */
	function onpaste(event: ClipboardEvent) {
		// Pasted files (a screenshot, a file copied in Finder) go to the app, not into the text.
		const files = [...(event.clipboardData?.files ?? [])]
		if (onfiles && files.length) {
			event.preventDefault()
			onfiles(files)
			return
		}
		const text = event.clipboardData?.getData('text/plain')
		if (!text || !/\n\s*$/.test(text)) return
		event.preventDefault()
		const trimmed = text.replace(/\s+$/, '')
		// insertText keeps the field's own undo; setRangeText where it isn't supported.
		if (!document.execCommand?.('insertText', false, trimmed)) {
			const el = event.currentTarget as HTMLTextAreaElement
			el.setRangeText(trimmed, el.selectionStart, el.selectionEnd, 'end')
			value = el.value
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing || event.keyCode === 229) return
		if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
			event.preventDefault()
			submit()
		} else if (event.key === 'Escape') {
			event.preventDefault()
			field?.blur()
		}
	}
</script>

<div
	class="chat-composer {cls}"
	data-chat-composer=""
	role="group"
	{ondragenter}
	{ondragover}
	{ondragleave}
	{ondrop}>
	<!-- focus-ok: the field box shows focus with the input border and halo (rule 8) -->
	<div
		class="chat-field"
		data-active={active || undefined}
		data-disabled={disabled || undefined}
		data-dropping={dragDepth > 0 || undefined}
		onfocusin={() => (active = true)}
		onfocusout={(e) => (active = (e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))}>
		{#if attachments}
			<div class="chat-field-files">{@render attachments()}</div>
		{/if}
		<div class="chat-field-row">
			<textarea
				bind:this={field}
				bind:value
				class="chat-field-text"
				rows="1"
				{placeholder}
				{disabled}
				aria-label={label}
				data-chat-input=""
				data-full={full || undefined}
				{onkeydown}
				{onpaste}></textarea>
			{#if running}
				<Button
					size="icon-sm"
					class={SEND_SHAPE}
					aria-label={stopLabel}
					data-chat-stop=""
					{@attach shellTooltip(stopLabel)}
					onclick={() => onstop?.()}>
					<ParasolIcon
						name="lucide:square"
						class="size-3" />
				</Button>
			{:else}
				<Button
					size="icon-sm"
					class={SEND_SHAPE}
					aria-label={sendLabel}
					disabled={empty || disabled}
					data-chat-send=""
					{@attach shellTooltip({ text: sendLabel, keys: '↵' })}
					onclick={submit}>
					<ParasolIcon name="lucide:arrow-up" />
				</Button>
			{/if}
		</div>
	</div>
	{#if tools || onfiles}
		<div
			class="chat-tools"
			data-chat-tools="">
			{#if onfiles}
				<Button
					variant="ghost"
					size="icon-sm"
					class="shrink-0 text-muted-foreground"
					aria-label={attachLabel}
					data-chat-attach=""
					{disabled}
					{@attach shellTooltip(attachLabel)}
					onclick={pickFiles}>
					<ParasolIcon name="lucide:plus" />
				</Button>
				<input
					bind:this={picker}
					type="file"
					multiple
					{accept}
					hidden
					data-chat-file-input=""
					onchange={picked} />
			{/if}
			{@render tools?.()}
		</div>
	{/if}
</div>

<style>
	.chat-field {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-gap);
		min-height: 2.75rem;
		padding: calc(var(--spacing) * 2 - 1px) 6px calc(var(--spacing) * 2 - 1px) 12px;
		border: 1px solid var(--input);
		border-radius: var(--radius-lg);
		/* Opaque (it floats over the log's foot), in the page colour: on the page it matches, and on a
		   sunk or tinted area (a dark app's main surface, --color-parasol-view-bg) it reads one step up. */
		background: var(--color-parasol-bg-0, var(--background));
		transition:
			border-color var(--parasol-duration-fast) var(--parasol-ease-standard),
			box-shadow var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-field:hover {
		border-color: var(--input-hover);
	}
	/* Active: a stronger border and a soft shadow under it, after a click too.
	   It isn't a focus ring: the ring (the halo below) still follows the keyboard only (rule 24). */
	.chat-field[data-active] {
		border-color: color-mix(in srgb, var(--input-focus) 55%, var(--input-hover));
		box-shadow: var(--parasol-shadow-part-float-bar);
	}
	/* The field's focus border and halo follow the keyboard, not the caret (rule 24): after a click the caret is the mark. */
	:global(:root[data-focus-source='keyboard']) .chat-field:focus-within {
		border-color: var(--input-focus);
		box-shadow: 0 0 0 var(--parasol-focus-ring-field-width) var(--parasol-focus-field-ring), var(--parasol-shadow-part-float-bar);
	}
	/* Files dragged over the composer: the field shows where they'll land. */
	.chat-field[data-dropping] {
		border-color: var(--input-focus);
		background: color-mix(in srgb, var(--input-focus) 6%, var(--color-parasol-bg-0, var(--background)));
	}
	.chat-field[data-disabled] {
		opacity: 0.5;
	}
	/* Room above for a tile's remove button, which sits half outside its corner. */
	.chat-field-files {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 4px;
	}
	/* An attachments snippet with nothing in it right now takes no room. */
	.chat-field-files:empty {
		display: none;
	}
	.chat-field-row {
		display: flex;
		align-items: flex-end;
		gap: 4px;
	}
	.chat-field-text {
		flex: 1;
		min-width: 0;
		padding: 4px 0;
		border: 0;
		background: transparent;
		resize: none;
		font: inherit;
		font-size: var(--parasol-type-body);
		line-height: 1.45;
		color: var(--foreground-strong);
		outline: none; /* focus-ok: the field box shows focus (rule 8) */
		overflow-y: hidden;
		overflow-wrap: anywhere;
	}
	/* Past maxLines: now there is something to scroll (rule 108). */
	.chat-field-text[data-full] {
		overflow-y: auto;
	}
	.chat-field-text::placeholder {
		color: var(--muted-foreground);
		text-overflow: ellipsis;
	}
	.chat-tools {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: 2px;
		min-width: 0;
		margin-top: 4px;
		container-type: inline-size;
	}
</style>
