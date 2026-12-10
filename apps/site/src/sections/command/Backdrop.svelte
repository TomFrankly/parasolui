<!--
  What the Command bar section's palette floats over: a notes app drawn in a few shapes (a sidebar
  of folders, a page of lines, a headings panel), in the theme's own surfaces, never a picture of
  one. It follows the panels the palette's View commands toggle, and Focus Mode hides everything
  but the page. Decoration only: hidden from assistive tech and not focusable.
-->
<script lang="ts">
	import { FOLDERS } from './data'

	let { sidebar, headings, focus, narrow }: { sidebar: boolean; headings: boolean; focus: boolean; narrow: boolean } = $props()
	const LINES = [92, 84, 96, 60, 0, 88, 94, 70, 0, 90, 82, 52]
</script>

<div class="cmd-app" aria-hidden="true" inert>
	{#if sidebar && !focus && !narrow}
		<div class="cmd-app-side w-52">
			<div class="cmd-app-bar" style:width="45%"></div>
			{#each FOLDERS as f, i (f.id)}
				<div class="cmd-app-folder" data-on={i === 4 || undefined}>
					<span class="cmd-app-dot"></span>
					<span class="cmd-app-word">{f.name}</span>
				</div>
			{/each}
		</div>
	{/if}
	<div class="cmd-app-page max-w-176">
		<div class="cmd-app-title font-bold">Weekend in Lisbon</div>
		{#each LINES as w, i (i)}
			{#if w}<div class="cmd-app-line" style:width="{w}%"></div>{:else}<div class="cmd-app-gap"></div>{/if}
		{/each}
	</div>
	{#if headings && !focus && !narrow}
		<div class="cmd-app-heads w-44">
			{#each [70, 55, 62, 48] as w, i (i)}<div class="cmd-app-bar" style:width="{w}%"></div>{/each}
		</div>
	{/if}
</div>

<style>
	.cmd-app {
		position: absolute;
		inset: 0;
		display: flex;
		background: var(--background);
		color: var(--muted-foreground);
		user-select: none;
	}
	.cmd-app-side {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		flex: none;
		padding: var(--parasol-space-5) var(--parasol-space-3);
		background: var(--muted);
		border-right: 1px solid var(--border-subtle);
	}
	.cmd-app-folder {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-space-7);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		&[data-on] {
			background: var(--parasol-tint-active);
			color: var(--foreground);
		}
	}
	.cmd-app-dot {
		flex: none;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border-radius: var(--parasol-radius-4);
		background: var(--border);
	}
	.cmd-app-word {
		overflow: hidden;
		white-space: nowrap;
	}
	.cmd-app-page {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2-5);
		flex: 1;
		min-width: 0;
		margin: 0 auto;
		padding: var(--parasol-space-10) var(--parasol-space-8);
	}
	.cmd-app-title {
		margin-bottom: var(--parasol-space-3);
		overflow: hidden;
		white-space: nowrap;
		color: var(--foreground-strong);
		font-size: var(--parasol-type-heading);
	}
	.cmd-app-line,
	.cmd-app-bar {
		flex: none;
		height: var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		background: var(--border-subtle);
	}
	.cmd-app-bar {
		margin: var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-2);
	}
	.cmd-app-gap {
		height: var(--parasol-space-2);
	}
	.cmd-app-heads {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		flex: none;
		padding: var(--parasol-space-10) var(--parasol-space-3);
		border-left: 1px solid var(--border-subtle);
	}
</style>
