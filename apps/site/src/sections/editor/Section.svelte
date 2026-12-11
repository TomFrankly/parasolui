<!--
  The landing page's block editor: a plain writing surface. A title and the kit's PageEditor in a
  centered column that scrolls inside the box, opening on a short sample page. Nothing is saved;
  a reload starts over.

  Two of the kit's writing modes sit in a small row over the title, for this box only:
  - Paper Mode: the column becomes a sheet of paper on a desk, the kit's painting (the
    `[data-parasol-paper]` / `[data-parasol-paper-sheet]` contract and PaperDesk, as PageShell draws
    it). The paper parts and the painting load the first time it's turned on.
  - Hemingway Mode: PageEditor's own, with Backspace and Delete off (write now, edit later).

  It sits in an embedded DesktopShell (no sidebar, the page's background), as the Database demo
  does: the shell draws the tooltips, and its menus open in the shell's own layer.
-->
<script lang="ts">
	import type { Component } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import { HEMINGWAY_DEFAULTS } from '@parasolui/editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import { DesktopShell, shellTooltip } from '@parasolui/ui/desktop'
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { Label } from '@parasolui/ui/label'
	import type { PaperBackground } from '@parasolui/ui/paper'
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

	// Hemingway Mode as the kit has it, with deleting off: the point of it on a page you're trying out.
	const HEMINGWAY = { ...HEMINGWAY_DEFAULTS, backspace: false }
	let hemingway = $state(false)

	// workaround: the kit exports no constant for a built-in background's id.
	/** The desk: the kit's painting, as the Notes demo's. */
	const DESK = 'painting-criccieth-castle'
	let paper = $state(false)
	/** PaperDesk and its painting, loaded the first time Paper Mode turns on. */
	let desk = $state<{ Desk: Component<{ image?: PaperBackground | null }>; image: PaperBackground | null }>()
	async function setPaper(on: boolean) {
		paper = on
		if (!on || desk) return
		const kit = await import('@parasolui/ui/paper')
		desk = { Desk: kit.PaperDesk, image: kit.paperBackground(DESK) ?? null }
	}
	/** The sheet shows once the desk under it is there, so the paper never sits on the page's background. */
	const paperOn = $derived(paper && !!desk)

	const uid = $props.id()
</script>

<!-- Keys typed here, in the page or its menus, are the section's own: the page around it never sees them. -->
<div class="ed-box" onkeydown={keep} onkeyup={keep} role="presentation">
	<DesktopShell fill="parent" embedded style="background: none">
		<div class="ed-page" class:paper={paperOn}>
			{#if paperOn && desk}
				<div class="ed-desk"><desk.Desk image={desk.image} /></div>
			{/if}
			<div class="ed-section text-foreground" class:bg-background={!paperOn} data-parasol-paper={paperOn ? '' : undefined} data-testid="editor-section">
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div class="ed-column" data-box-select-area data-parasol-paper-sheet={paperOn ? '' : undefined} data-parasol-paper-tone={paperOn ? 'white' : undefined} onclick={clickBelow}>
					<div class="ed-modes">
						<div class="ed-mode" {@attach shellTooltip('Write on a sheet of paper over a painting')}>
							<Checkbox id="{uid}-paper" checked={paper} onCheckedChange={(on) => void setPaper(on)} data-testid="editor-mode-paper" />
							<Label for="{uid}-paper">Paper Mode</Label>
						</div>
						<div class="ed-mode" {@attach shellTooltip('No deleting: write now, edit later')}>
							<Checkbox id="{uid}-hemingway" bind:checked={hemingway} data-testid="editor-mode-hemingway" />
							<Label for="{uid}-hemingway">Hemingway Mode</Label>
						</div>
					</div>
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
					<PageEditor bind:this={editor} initialDoc={SAMPLE} label="Sample page" hemingway={hemingway ? HEMINGWAY : null} onchange={() => {}} />
				</div>
			</div>
		</div>
	</DesktopShell>
</div>

<style>
	.ed-box {
		width: 100%;
		height: 100%;
	}
	.ed-page {
		position: relative;
		width: 100%;
		height: 100%;
	}
	/* The desk fills the box under the scroll (PaperDesk fills its positioned parent). */
	.ed-desk {
		position: absolute;
		inset: 0;
		overflow: hidden;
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
		padding: clamp(var(--parasol-space-5), 4cqi, var(--parasol-space-8)) var(--ed-pad) var(--parasol-space-12);
	}
	/* Paper Mode, as PageShell's: a thin edge of desk on a phone, more round the sheet in a wide box. */
	.paper {
		--ed-desk-gap: clamp(var(--parasol-space-2), 4cqi, var(--parasol-space-10));
		--ed-pad: clamp(var(--parasol-space-5), 6cqi, calc(var(--parasol-space-12) * 1.25));
	}
	.paper .ed-column {
		width: calc(100% - 2 * var(--ed-desk-gap));
		min-height: calc(100% - 2 * var(--ed-desk-gap));
		margin-block: var(--ed-desk-gap);
	}
	.ed-modes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1) var(--parasol-space-5);
		margin-bottom: var(--parasol-space-4);
	}
	.ed-mode {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.ed-mode :global(label) {
		color: var(--muted-foreground);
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
