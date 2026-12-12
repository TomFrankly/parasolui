<!--
  The landing page's block editor: a plain writing surface. A title and the kit's PageEditor in a
  centered column that scrolls inside the box, opening on a short sample page. Nothing is saved;
  a reload starts over.

  The section draws the editor's frame (border, background, clipping) and, under it, a centered
  row with two of the kit's writing modes, off the page so they stay in reach. Full screen
  (page/expand.ts), the modes move up into Back's row, at its end, as icon toggles named by a
  tooltip; it's one state, so a mode stays on when the box goes back. For this box only:
  - Paper Mode: the column becomes a sheet of paper on a desk, the kit's painting (the
    `[data-parasol-paper]` / `[data-parasol-paper-sheet]` contract and PaperDesk, as PageShell draws
    it). The paper parts and the painting load the first time it's turned on.
  - Hemingway Mode: PageEditor's own, with Backspace and Delete off (write now, edit later).

  Both sit in one embedded DesktopShell (no sidebar, no background of its own), as the Database
  demo does: the shell draws the tooltips, and its menus open in the shell's own layer.
-->
<script lang="ts">
	import type { Component } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import { HEMINGWAY_DEFAULTS, HEMINGWAY_PAGE_ATTR } from '@parasolui/editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import { DesktopShell, shellTooltip } from '@parasolui/ui/desktop'
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { Label } from '@parasolui/ui/label'
	import { Button } from '@parasolui/ui/button'
	import { Toggle } from '@parasolui/ui/toggle'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'
	import type { PaperBackground } from '@parasolui/ui/paper'
	import { SAMPLE, TITLE } from './sample'

	// The visitor's changes are kept in this browser (localStorage), so the page is still theirs after a
	// reload; Reset page goes back to the sample.
	const DRAFT = 'parasolui-site:editor-draft'
	const draft = ((): { title?: string; doc?: unknown } | null => {
		try {
			return JSON.parse(localStorage.getItem(DRAFT) ?? 'null')
		} catch {
			return null
		}
	})()
	let draftDoc: unknown = draft?.doc ?? SAMPLE
	// What an editor starts from: the doc as last saved, read when it mounts. Not state, so typing
	// doesn't remake the editor (it keeps its own doc), and an editor made again (Reset page, a dev
	// server's hot update) starts from the latest words, never an older copy it would then save over them.
	const latestDoc = () => draftDoc
	let edited = $state(!!draft)
	/** Bumped by Reset page, which opens a fresh editor on the sample. */
	let fresh = $state(0)
	function saveDraft(doc?: unknown) {
		if (doc !== undefined) draftDoc = doc
		edited = true
		try {
			localStorage.setItem(DRAFT, JSON.stringify({ title, doc: draftDoc }))
		} catch {
			// Storage full or blocked: the changes just aren't kept.
		}
	}
	function resetPage() {
		try {
			localStorage.removeItem(DRAFT)
		} catch {
			// Nothing kept to remove.
		}
		draftDoc = SAMPLE
		title = TITLE
		edited = false
		fresh++
	}

	let titleEl = $state<HTMLTextAreaElement | null>(null)
	let title = $state(draft?.title ?? TITLE)

	// Enter, Down and Tab go from the title into the page; Up and Backspace come back (as in PageShell).
	const flow = setTitleFlow(new TitleFlow())
	$effect(() => {
		flow.field = titleEl
	})

	/** A click below the text puts the caret on a new last line, as on a page. */
	let editor = $state<PageEditor>()
	// A click on the room below the page, pressed there too: releasing a drag-select there (its click
	// lands on the column, the common parent) must leave the selection alone.
	let pressedBelow = false
	function pressBelow(e: PointerEvent) {
		pressedBelow = e.target === e.currentTarget
	}
	function clickBelow(e: MouseEvent) {
		if (pressedBelow && e.target === e.currentTarget) editor?.addLineAtEnd()
		pressedBelow = false
	}

	// Not the full-screen bar's: Escape there closes full screen, as it does from Back.
	const keep = (e: KeyboardEvent) => {
		if (!(e.target instanceof Element && e.target.closest('.ed-bar'))) e.stopPropagation()
	}

	// Hemingway Mode as the kit has it, with deleting off: the point of it on a page you're trying out.
	const HEMINGWAY = { ...HEMINGWAY_DEFAULTS, backspace: false }
	// The scroll holds the title and the page: Hemingway Mode's room above the text goes on it, above the title (as PageShell's).
	let hemingway = $state(false)

	// workaround: the kit exports no constant for a built-in background's id.
	/** The desk: the kit's painting, as the Notes demo's. */
	const DESK = 'painting-criccieth-castle'
	let paper = $state(false)
	/** The sheet's color, as the kit's Paper Color setting: White or Sepia (Bifocal's). */
	const TONES = [
		{ value: 'white', label: 'White' },
		{ value: 'sepia', label: 'Sepia' },
	] as const
	let tone = $state<'white' | 'sepia'>('white')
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

</script>

<!-- Keys typed here, in the page or its menus, are the section's own: the page around it never sees them. -->
<div class="ed-box" onkeydown={keep} onkeyup={keep} role="presentation">
	<!-- One shell round the frame and the row: it draws both's tooltips, and its menus stay in it. -->
	<DesktopShell fill="parent" embedded style="background: none">
		<div class="ed-stack">
			<!-- Full screen only (page.css): the modes in Back's row, at its end, before the page in Tab order. The kit's own icons for them (its Writing menu's). -->
			<div class="ed-bar" data-x-bar>
				<Toggle pressed={paper} onPressedChange={(on) => void setPaper(on)} aria-label="Paper Mode" data-testid="editor-bar-paper" {@attach shellTooltip('Paper Mode')}>
					<ParasolIcon name="lucide:file-text" />
				</Toggle>
				<Toggle bind:pressed={hemingway} aria-label="Hemingway Mode" data-testid="editor-bar-hemingway" {@attach shellTooltip('Hemingway Mode')}>
					<ParasolIcon name="lucide:feather" />
				</Toggle>
			</div>
			<!-- The frame: the editor's box on the page (its border, background and clipping are the section's). -->
			<div class="ed-frame">
				<div class="ed-page" class:paper={paperOn}>
					{#if paperOn && desk}
						<div class="ed-desk"><desk.Desk image={desk.image} /></div>
					{/if}
					<div class="ed-section text-foreground" {...{ [HEMINGWAY_PAGE_ATTR]: '' }} class:bg-background={!paperOn} data-parasol-paper={paperOn ? '' : undefined} data-testid="editor-section">
						<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
						<div class="ed-column" data-box-select-area data-parasol-paper-sheet={paperOn ? '' : undefined} data-parasol-paper-tone={paperOn ? tone : undefined} onpointerdown={pressBelow} onclick={clickBelow}>
							<textarea
								bind:this={titleEl}
								bind:value={title}
								class="ed-title font-semibold"
								rows="1"
								placeholder="Untitled"
								aria-label="Title"
								onkeydown={(e) => flow.keydown(e)}
								onpaste={(e) => flow.paste(e)}
								oninput={() => saveDraft()}
							></textarea>
							{#key fresh}
								<PageEditor bind:this={editor} initialDoc={latestDoc()} label="Sample page" hemingway={hemingway ? HEMINGWAY : null} onchange={(doc) => saveDraft(doc)} />
							{/key}
						</div>
					</div>
				</div>
			</div>
			<!-- The writing modes, under the frame: off the page, so they stay in reach whatever the page does. -->
			<div class="ed-modes">
				<Label class="ed-mode" {@attach shellTooltip('Write on a sheet of paper over a painting')}>
					<Checkbox checked={paper} onCheckedChange={(on) => void setPaper(on)} data-testid="editor-mode-paper" />
					Paper Mode
				</Label>
				{#if paper}
					<Select.Root type="single" value={tone} onValueChange={(v) => v && (tone = v as typeof tone)}>
						<Select.Trigger size="sm" aria-label="Paper Color" data-testid="editor-paper-tone" {@attach shellTooltip('Paper Color')}>{TONES.find((o) => o.value === tone)?.label}</Select.Trigger>
						<Select.Content>
							{#each TONES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
						</Select.Content>
					</Select.Root>
				{/if}
				<Label class="ed-mode" {@attach shellTooltip('No deleting: write now, edit later')}>
					<Checkbox bind:checked={hemingway} data-testid="editor-mode-hemingway" />
					Hemingway Mode
				</Label>
				{#if edited}
					<Button variant="ghost" size="sm" class="ed-reset" onclick={resetPage} data-testid="editor-reset" {@attach shellTooltip('Go back to the sample page; your changes are kept in this browser until then')}>Reset page</Button>
				{/if}
			</div>
		</div>
	</DesktopShell>
</div>

<style>
	/* The box is the frame and the row under it; the row's height is the page's --lp-editor-controls. */
	.ed-box {
		--ed-controls: var(--lp-editor-controls, calc(var(--parasol-space-12) + var(--parasol-space-2)));
		width: 100%;
		height: 100%;
	}
	.ed-stack {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
	}
	/* As the page's other boxes (.lp-media): a hairline, the theme's rounding, the page's shadow. */
	.ed-frame {
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
		overflow: hidden;
		border: 1px solid var(--lp-line, var(--parasol-edge-hair));
		border-radius: calc(var(--parasol-radius-12) + var(--lp-round, 0px));
		background: var(--lp-bg, var(--background));
		box-shadow: var(--lp-media-shadow, var(--lp-ring, none), var(--lp-drop, none));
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
		/* The scrollbar's room on both sides, as PageShell's scroll keeps it: the column and Paper mode's sheet stay centered. */
		scrollbar-gutter: stable both-edges;
		overscroll-behavior: none;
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
	/*
	 * Back's row, full screen: page.css gives it Back's height and room at its start. On the page it
	 * folds to nothing, and the modes' row under the frame folds as it opens: page/expand.ts eases
	 * both with the box, so the frame's size never jumps.
	 */
	.ed-bar {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: flex-end;
		gap: var(--parasol-space-1);
		height: 0;
		overflow: hidden;
		visibility: hidden;
		opacity: 0;
	}
	:global(.lp-media[data-expanded]) .ed-bar {
		overflow: visible;
		visibility: visible;
		opacity: 1;
	}
	.ed-modes {
		flex: none;
		height: var(--ed-controls);
		display: flex;
		align-items: flex-end;
		justify-content: center;
		gap: var(--parasol-space-4);
	}
	:global(.lp-media[data-expanded]) .ed-modes {
		height: 0;
		overflow: hidden;
		visibility: hidden;
		opacity: 0;
	}
	/* Reset page sits on the modes' line, in their text size. */
	.ed-modes :global(.ed-reset) {
		height: var(--parasol-space-10);
		color: var(--muted-foreground);
		font-size: inherit;
	}
	/* Each mode is one label round its checkbox, so the whole of it is the tap target: 44px tall on touch screens. */
	.ed-modes :global(.ed-mode) {
		min-height: var(--parasol-space-10);
		padding-inline: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-weight: inherit;
		cursor: pointer;
	}
	@media (pointer: coarse) {
		.ed-modes :global(.ed-mode) {
			min-height: calc(var(--parasol-space-10) + var(--parasol-space-1));
		}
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
