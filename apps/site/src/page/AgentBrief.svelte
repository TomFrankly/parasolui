<!--
  The Agent page's "Describe your app" box: the kit's PageEditor, which hands back what's written
  as Markdown (`onchange`, '' when the page is empty) as it's typed. It opens on `initial`, the last
  description (Markdown). It sits in an embedded DesktopShell, as the Block editor section does: the
  shell draws the format bar's tooltips, and its menus open in the shell's own layer.
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import { fromMarkdown, schema, writeMarkdown } from '@parasolui/editor'
	import { DesktopShell } from '@parasolui/ui/desktop'

	let { initial, placeholder, label, onchange }: { initial: string; placeholder: string; label: string; onchange: (markdown: string) => void } = $props()

	// Read once: the editor follows its own typing from here.
	const initialDoc = untrack(() => (initial ? fromMarkdown(initial, schema).toJSON() : undefined))

	let editor = $state<PageEditor>()

	function changed(doc: unknown | null) {
		onchange(doc ? writeMarkdown(doc as Parameters<typeof writeMarkdown>[0]).trim() : '')
	}

	/**
	 * PageEditor hands its page back after a 400ms pause in the typing; the prompt follows each key
	 * instead. The input event comes before the editor has read the change, so it flushes a frame later.
	 */
	let queued = false
	function typed() {
		if (queued) return
		queued = true
		requestAnimationFrame(() => {
			queued = false
			editor?.flush()
		})
	}

	/** A click in the box's padding, below the text, puts the caret at the end, as a text box does. */
	function clickBox(e: MouseEvent) {
		if (e.target === e.currentTarget) editor?.focus()
	}

	const keep = (e: KeyboardEvent) => e.stopPropagation()
</script>

<!-- Keys typed here are the box's own: the page's shortcuts (⌘K) never see them. -->
<div class="brief" onkeydown={keep} onkeyup={keep} oninput={typed} role="presentation">
	<DesktopShell embedded class="brief-shell">
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="brief-page text-foreground" onclick={clickBox}>
			<PageEditor bind:this={editor} {initialDoc} {placeholder} {label} output="node" onchange={changed} />
		</div>
	</DesktopShell>
</div>

<style>
	.brief {
		display: contents;
	}
	/*
	 * The shell grows with the text and has no background. It reaches well past the box above and
	 * below, where it takes no pointer itself: the editor keeps its format bar and menus inside the
	 * shell, and a box a few lines tall has no room for them over or under the text (the `/` menu
	 * opens above the caret on a touch screen, clear of the on-screen keyboard).
	 */
	.brief :global(.brief-shell) {
		--brief-room: 320px;
		flex: 1 1 auto;
		height: auto;
		margin-block: calc(-1 * var(--brief-room));
		padding-block: var(--brief-room);
		overflow: visible;
		background: none;
		font-size: inherit;
		line-height: inherit;
		pointer-events: none;
	}
	.brief :global(.brief-shell .parasol-desktop-layer) {
		pointer-events: auto;
	}
	.brief-page {
		flex: 1 1 auto;
		/* The box's padding (page.css), and room at the left for the blocks' drag handles. */
		padding: var(--lp-field-y, var(--parasol-space-3)) var(--lp-field-x, var(--parasol-space-4));
		padding-left: calc(var(--lp-field-x, var(--parasol-space-4)) + var(--parasol-space-6));
		pointer-events: auto;
		cursor: text;
	}
</style>
