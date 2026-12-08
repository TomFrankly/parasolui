<!--
  Rule 46 broken on purpose: two sections whose rows were sized where they were written (a 30px
  pitch beside a 27px one, centred against each other), and a search field beside a taller button.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SearchField } from '@parasolui/ui/desktop'
	import { Meter } from '@parasolui/ui/meter'

	let {
		about,
		stats,
	}: {
		about: { label: string; value: string }[]
		stats: { key: string; label: string; value: number }[]
	} = $props()
	let query = $state('')
</script>

<div class="wrap">
	<div class="controls">
		<div class="field"><SearchField bind:value={query} placeholder="Search by name" /></div>
		<Button variant="secondary" size="lg">Filter</Button>
	</div>
	<div class="sections">
		<section>
			<h3>About</h3>
			<dl class="about">
				{#each about as f (f.label)}
					<dt>{f.label}</dt>
					<dd>{f.value}</dd>
				{/each}
			</dl>
		</section>
		<section>
			<h3>Stats</h3>
			<dl class="stats">
				{#each stats as s (s.key)}
					<dt>{s.label}</dt>
					<dd><span>{s.value}</span><Meter value={s.value} max={100} label={s.label} /></dd>
				{/each}
			</dl>
		</section>
	</div>
</div>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.field {
		flex: 1;
		min-width: 0;
	}
	.sections {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: 1rem;
		align-items: center;
	}
	h3 {
		margin: 0 0 0.5rem;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	dl {
		display: grid;
		column-gap: 0.5rem;
		margin: 0;
	}
	dt {
		color: var(--muted-foreground);
	}
	dt,
	dd {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0;
		min-width: 0;
	}
	.about {
		grid-template-columns: max-content minmax(0, 1fr);
		row-gap: 6px;
	}
	.about dt,
	.about dd {
		height: 24px;
	}
	.stats {
		grid-template-columns: max-content minmax(0, 1fr);
		row-gap: 1px;
	}
	.stats dt,
	.stats dd {
		height: 26px;
	}
</style>
