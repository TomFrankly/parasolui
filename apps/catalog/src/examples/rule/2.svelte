<!-- Rule 2: the same lines in raw greys and in text roles, each measured against this theme's page. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import { checks } from '../../checks.svelte'
	import { theme } from '../../theme.svelte'
	import RawGreys from './2.dont.svelte'

	const ROLES = [
		{ path: 'text.foreground-strong', name: 'foreground-strong', say: 'A title' },
		{ path: 'text.foreground', name: 'foreground', say: 'Body text' },
		{ path: 'text.muted-foreground', name: 'muted-foreground', say: 'A secondary line' },
		{ path: 'text.subtle-foreground', name: 'subtle-foreground', say: 'A hint' },
	]
	/** The floors check's own finding for each role on the page, in the theme on screen. */
	const lines = $derived(ROLES.map((role) => ({ ...role, found: checks.now.find((f) => f.check === 'floors' && f.theme === theme.shown && f.token === role.path && f.on === 'surface.bg-0') })))
	const one = (n: number) => (Math.floor(n * 10) / 10).toFixed(1)
</script>

<Compare dontNote="Two raw grays and an opacity, measured on this theme’s page. Switch the catalog’s theme: the colors stay put, so the ratios swing." okNote="The same lines in text roles, with the ratio the build measured. Switch the theme: each role moves and stays over its floor.">
	{#snippet dont()}<RawGreys />{/snippet}
	{#snippet ok()}
		<div class="lines">
			{#each lines as line (line.path)}
				<div class="line">
					<span class="say" style:color="var(--{line.name})">{line.say}</span>
					{#if line.found?.got !== undefined}<span class="ratio">{one(line.found.got)} : 1, floor {line.found.min}</span>{/if}
				</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.lines {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-0-5) var(--parasol-space-2);
	}
	.say {
		font-size: var(--parasol-type-body);
	}
	.ratio {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
</style>
