<!-- Rule 113: API key fields at the small control height with a thin badge beside them, and at the medium height with the badge matching. -->
<script lang="ts">
	import { Badge } from '@parasolui/ui/badge'
	import { Input } from '@parasolui/ui/input'
	import Compare from '../../example/Compare.svelte'

	const KEYS = ['OpenAI', 'Deepgram']
</script>

<Compare dontNote="The fields are the small control height, so the text crowds the border, and the badge is shorter than the fields beside it." okNote="The fields are the kit's medium height, and the badge beside each one matches it.">
	{#snippet dont()}
		<div class="form">
			{#each KEYS as name (name)}
				<div class="key">
					<span class="name">{name}</span>
					<div class="line thin">
						<!-- field-ok: the "Don't" side of rule 113's example -->
						<Input class="field" type="password" placeholder="API key" aria-label="{name} API key" />
						<Badge variant="outline">Not set</Badge>
					</div>
				</div>
			{/each}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="form">
			{#each KEYS as name (name)}
				<div class="key">
					<span class="name">{name}</span>
					<div class="line">
						<Input class="field" type="password" placeholder="API key" aria-label="{name} API key" />
						<Badge class="state" variant="outline">Not set</Badge>
					</div>
				</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		width: 100%;
		max-width: calc(var(--parasol-space-12) * 7);
	}
	.key {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.name {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.line :global(.field) {
		flex: 1 1 auto;
		min-width: 0;
	}
	/* field-ok: the "Don't" side of rule 113's example */
	.thin :global(.field) {
		height: var(--parasol-control-h-sm);
	}
	.line :global(.state) {
		height: var(--parasol-control-h-md);
		padding-inline: var(--parasol-space-3);
	}
</style>
