<!--
  The landing page's block editor: a plain writing surface. A title and the kit's PageEditor in a
  centered column that scrolls inside the box, opening on a short sample page. Nothing is saved;
  a reload starts over.

  It sits in an embedded DesktopShell (no sidebar, the page's background), as the Database demo
  does: the shell draws the tooltips, and the editor's menus (format bar, / menu, block menu, link
  field) go in the shell's own layer and stay inside the box.
-->
<script lang="ts">
	import PageEditor from '@parasolui/editor/page-editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import { DesktopShell } from '@parasolui/ui/desktop'
	import { SAMPLE, TITLE } from './sample'

	let titleEl = $state<HTMLTextAreaElement | null>(null)
	let title = $state(TITLE)

	// Enter, Down and Tab go from the title into the page; Up and Backspace come back (as in PageShell).
	const flow = setTitleFlow(new TitleFlow())
	$effect(() => {
		flow.field = titleEl
	})

	/** A click below the text puts the caret on a new last line, as on a page. */
	let editor = $state<PageEditor>()
	function clickBelow(e: MouseEvent) {
		if (e.target === e.currentTarget) editor?.addLineAtEnd()
	}

	const keep = (e: KeyboardEvent) => e.stopPropagation()
</script>

<!-- Keys typed here, in the page or its menus, are the section's own: the page around it never sees them. -->
<div class="ed-box" onkeydown={keep} onkeyup={keep} role="presentation">
	<DesktopShell fill="parent" embedded style="background: none">
		<div class="ed-section bg-background text-foreground" data-testid="editor-section">
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="ed-column" data-box-select-area onclick={clickBelow}>
				<textarea
					bind:this={titleEl}
					bind:value={title}
					class="ed-title font-semibold"
					rows="1"
					placeholder="Untitled"
					aria-label="Title"
					onkeydown={(e) => flow.keydown(e)}
					onpaste={(e) => flow.paste(e)}
				></textarea>
				<PageEditor bind:this={editor} initialDoc={SAMPLE} label="Sample page" onchange={() => {}} />
			</div>
		</div>
	</DesktopShell>
</div>

<style>
	.ed-box {
		width: 100%;
		height: 100%;
	}
	.ed-section {
		width: 100%;
		height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
		container-type: inline-size;
		/* The kit's body type, as a page's (PageShell's). */
		font-size: var(--parasol-type-body);
		line-height: var(--parasol-leading-body);
	}
	.ed-column {
		/* Room at the sides for the blocks' drag handles, growing with the box (cqi is its width). */
		--ed-pad: clamp(var(--parasol-space-7), 8cqi, calc(var(--parasol-space-12) * 1.5));
		box-sizing: border-box;
		/* The text is 672px at most: a comfortable line. */
		max-width: calc(var(--parasol-space-12) * 14 + 2 * var(--ed-pad));
		min-height: 100%;
		margin-inline: auto;
		padding: clamp(var(--parasol-space-6), 5cqi, var(--parasol-space-10)) var(--ed-pad) var(--parasol-space-12);
	}
	.ed-title {
		display: block;
		field-sizing: content;
		width: 100%;
		resize: none;
		overflow: hidden;
		overflow-wrap: anywhere;
		border: 0;
		padding: 0;
		margin: 0 0 var(--parasol-space-3);
		background: transparent;
		color: var(--foreground-strong);
		font-family: var(--parasol-editor-font);
		font-size: var(--parasol-type-page-h1);
		line-height: var(--parasol-leading-page-heading);
	}
	.ed-title::placeholder {
		color: var(--muted-foreground);
	}
</style>
