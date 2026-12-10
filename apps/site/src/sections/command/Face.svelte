<!--
  The Command bar section's palette before anyone uses it: a drawn copy of the kit CommandPalette's
  first screen (the same rows, tiles, keys and footer, from the same registry), so the section can
  show the palette open without opening a modal dialog on the page. The kit's palette, once open,
  takes focus, traps Tab and answers Escape anywhere on the page; this copy does none of that.
  A press on it (or a key while it has focus) hands over to the real palette (`onengage`), which
  is drawn in the same place with the same look, so nothing moves.

  The box (`.parasol-palette[data-contained]`) is the kit palette's own class, so the theme's looks
  (glass, edges) style both alike; what's inside copies CommandPalette.svelte's sizes.
-->
<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ShortcutKeys, isMacOs } from '@parasolui/ui/shortcut-keys'
	import { bindingKeys, labelOf, type ActionRegistry } from '@parasolui/ui/actions'
	import { listFade } from '@parasolui/ui/list'
	import type { Hue } from '@parasolui/tokens/hues'

	let {
		actions,
		hues,
		placeholder,
		face = $bindable(null),
		onengage,
	}: {
		actions: ActionRegistry
		hues: (group: string) => Hue | undefined
		placeholder: string
		/** The focusable copy, so the section can focus it. */
		face?: HTMLElement | null
		/** Hands over to the real palette: on the page of the row pressed, or with a key typed. */
		onengage: (how: { at?: string; run?: string; query?: string }) => void
	} = $props()

	const mac = isMacOs()
	const groups = $derived.by(() => {
		const out: { name: string; rows: { id: string; label: string; icon?: string; hue?: Hue; keys?: string[]; opens: boolean }[] }[] = []
		for (const a of actions.list()) {
			if (a.hidden || !actions.isEnabled(a)) continue
			const name = a.group ?? ''
			let g = out.find((x) => x.name === name)
			if (!g) out.push((g = { name, rows: [] }))
			g.rows.push({ id: a.id, label: labelOf(a), icon: a.icon, hue: a.hue ?? hues(name), keys: a.keys, opens: !!(a.page || a.search) })
		}
		return out
	})

	function down(e: PointerEvent) {
		if (e.button !== 0) return
		// The press is the hand-over: no native focus or text selection on the copy, which goes away.
		e.preventDefault()
		face?.focus({ preventScroll: true })
		const id = (e.target as Element).closest<HTMLElement>('[data-face-id]')?.dataset.faceId
		const a = id ? actions.get(id) : undefined
		if (!a) return onengage({})
		onengage(a.page || a.search ? { at: a.id } : { run: a.id })
	}
	function key(e: KeyboardEvent) {
		if (e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey) return
		if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault()
			return onengage({})
		}
		if (e.key.length === 1) {
			e.preventDefault()
			onengage({ query: e.key })
		}
	}
</script>

<div class="parasol-palette-scrim cmd-face-scrim" data-contained aria-hidden="true"></div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	bind:this={face}
	class="parasol-palette parasol-focus cmd-face"
	data-contained
	role="button"
	tabindex="0"
	aria-label="Command bar: press Enter or start typing to try it"
	onpointerdown={down}
	onkeydown={key}
>
	<div class="cmd-face-field" aria-hidden="true">
		<ParasolIcon name="lucide:search" class="cmd-face-glass" />
		<span class="cmd-face-placeholder">{placeholder}</span>
	</div>
	<div class="cmd-face-list" aria-hidden="true" {@attach listFade()}>
		{#each groups as g, gi (g.name)}
			<div class="cmd-face-group font-medium">{g.name}</div>
			{#each g.rows as r, ri (r.id)}
				<div class="cmd-face-row" data-face-id={r.id} data-active={(gi === 0 && ri === 0) || undefined}>
					<span class="cmd-face-hue" data-hue={r.hue} style:--hue-tint={r.hue && `var(--parasol-hue-${r.hue}-tint)`} style:--hue-text={r.hue && `var(--parasol-hue-${r.hue}-text)`}>
						{#if r.icon}<ParasolIcon name={r.icon} class="cmd-face-icon" />{/if}
					</span>
					<span class="cmd-face-label">{r.label}</span>
					<span class="cmd-face-push"></span>
					{#if r.keys?.[0]}<span class="cmd-face-keys"><ShortcutKeys keys={bindingKeys(r.keys[0], mac)} /></span>{/if}
					{#if r.opens}<ParasolIcon name="lucide:chevron-right" class="cmd-face-icon" />{/if}
				</div>
			{/each}
		{/each}
	</div>
	<div class="cmd-face-foot" aria-hidden="true">
		<span><ShortcutKeys keys={['↑', '↓']} />Select</span>
		<span><ShortcutKeys keys={['↵']} />{groups[0]?.rows[0]?.opens ? 'Open' : 'Run'}</span>
		<span class="cmd-face-foot-end"><ShortcutKeys keys={['esc']} />Close</span>
	</div>
</div>

<style>
	/* Pressable, not a text field: the arrow pointer the real palette's rows show. */
	.cmd-face {
		cursor: default;
	}
	/* CommandPalette.svelte's sizes, so the hand-over doesn't move a pixel. */
	.cmd-face-field {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2-5);
		flex: none;
		height: calc(var(--parasol-space-10) + var(--parasol-space-1));
		padding: 0 var(--parasol-space-3-5);
		border-bottom: 1px solid var(--border-subtle);
		& :global(.cmd-face-glass) {
			flex: none;
			width: var(--parasol-space-4);
			height: var(--parasol-space-4);
			color: var(--subtle-foreground);
		}
	}
	.cmd-face-placeholder {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-title);
	}
	.cmd-face-list {
		flex: 1 1 auto;
		min-height: 0;
		overflow: hidden;
		padding: var(--parasol-space-1-5);
	}
	.cmd-face-group {
		padding: var(--parasol-space-2) var(--parasol-space-2) var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
	.cmd-face-row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2-5);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		&[data-active] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		& :global(.cmd-face-icon) {
			flex: none;
			width: var(--parasol-space-4);
			height: var(--parasol-space-4);
			color: var(--muted-foreground);
		}
	}
	.cmd-face-label {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.cmd-face-push {
		flex: 1;
	}
	.cmd-face-hue {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--parasol-space-6);
		height: var(--parasol-space-6);
		border-radius: var(--parasol-radius-6);
		&[data-hue] {
			background: var(--hue-tint);
			& :global(.cmd-face-icon) {
				width: var(--parasol-space-3-5);
				height: var(--parasol-space-3-5);
				color: var(--hue-text);
			}
		}
	}
	.cmd-face-keys {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
	}
	.cmd-face-foot {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3-5);
		flex: none;
		height: var(--parasol-space-9);
		padding: 0 var(--parasol-space-3-5);
		border-top: 1px solid var(--border-subtle);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		white-space: nowrap;
		overflow: hidden;
		& span {
			display: inline-flex;
			align-items: center;
			gap: var(--parasol-space-1-5);
		}
	}
	.cmd-face-foot-end {
		margin-left: auto;
	}
</style>
