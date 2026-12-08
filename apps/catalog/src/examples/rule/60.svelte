<!--
  Rule 60: the same text roles in a faithful, a standard and a high contrast theme, each drawn in
  its own theme with the ratio and the floor the floors check measured on that theme's page.
-->
<script lang="ts">
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { checks } from '../../checks.svelte'

	const SETS: Record<'light' | 'dark', Theme[]> = {
		light: ['everforestLight', 'light', 'highContrastLight'],
		dark: ['everforestDark', 'dark', 'highContrastDark'],
	}
	const ROLES = [
		{ path: 'text.foreground-strong', name: 'foreground-strong', say: 'Strong' },
		{ path: 'text.foreground', name: 'foreground', say: 'Body' },
		{ path: 'text.muted-foreground', name: 'muted-foreground', say: 'Muted' },
		{ path: 'text.subtle-foreground', name: 'subtle-foreground', say: 'Subtle' },
		{ path: 'text.primary-text', name: 'primary-text', say: 'Link' },
	]
	let scheme = $state<'light' | 'dark'>('light')

	const levelOf = (t: Theme) => (themeInfo[t] as { contrast?: string }).contrast ?? 'standard'
	const scenes = $derived(
		SETS[scheme].map((t) => ({
			theme: t,
			label: themeInfo[t].label,
			level: levelOf(t),
			lines: ROLES.map((role) => ({ ...role, found: checks.now.find((f) => f.check === 'floors' && f.theme === t && f.token === role.path && f.on === 'surface.bg-0') })),
		})),
	)
	const one = (n: number) => (Math.floor(n * 10) / 10).toFixed(1)
</script>

<div class="top">
	<SegmentedControl
		bind:value={scheme}
		label="Scheme"
		options={[
			{ value: 'light', label: 'Light', icon: 'lucide:sun' },
			{ value: 'dark', label: 'Dark', icon: 'lucide:moon' },
		]}
	/>
</div>

<div class="scenes grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]">
	{#each scenes as scene (scene.theme)}
		<div class="scene {scene.theme === 'light' ? 'light-mode' : `ui-lab-${scene.theme}`}" style:color-scheme={scheme}>
			<p class="name font-medium">{scene.label}</p>
			<p class="level">{scene.level}</p>
			{#each scene.lines as line (line.path)}
				<div class="line">
					<span style:color="var(--{line.name})">{line.say}</span>
					{#if line.found?.got !== undefined}<span class="ratio">{one(line.found.got)} <span class="floor">≥ {line.found.min}</span></span>{/if}
				</div>
			{/each}
		</div>
	{/each}
</div>

<p class="caption leading-snug">Each number is that role’s contrast on its theme’s page, then the floor it must keep. Faithful lets the palette pull the ladder in, yet no role goes under 4.5. Standard spreads the ladder out. High raises every floor.</p>

<style>
	.top {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.scenes {
		display: grid;
		gap: var(--parasol-space-2);
	}
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		min-width: 0;
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		color: var(--foreground);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	p {
		margin: 0;
	}
	.name {
		font-size: var(--parasol-type-label);
		color: var(--foreground-strong);
	}
	.level {
		margin-bottom: var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.ratio {
		font-size: var(--parasol-type-caption);
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.floor {
		color: var(--muted-foreground);
	}
	.caption {
		margin-top: var(--parasol-space-3);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
