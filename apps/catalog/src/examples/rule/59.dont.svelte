<!-- Rule 59 broken on purpose: raw px and rem, a font-weight and line-height of its own, an outline, a <button> with its own :hover. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
</script>

<div class="card">
	<p class="title">Sync is paused</p>
	<p class="text">Changes stay on this computer until you sync.</p>
	<div class="actions">
		<button type="button" class="go">Sync now</button>
		<Button size="sm" variant="secondary">Later</Button>
	</div>
</div>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 11px 15px 13px;
		border-radius: 7px;
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	p {
		margin: 0;
	}
	.title {
		font-size: 0.95rem;
		font-weight: 650;
		line-height: 1.15;
		color: var(--foreground-strong);
	}
	.text {
		font-size: 13.5px;
		line-height: 1.7;
		color: var(--muted-foreground);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 9px;
		margin-top: 7px;
	}
	.go {
		height: 34px;
		padding: 0 14px;
		border-radius: 5px;
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: 15px;
		font-weight: 700;
		cursor: pointer;
	}
	.go:hover {
		background: color-mix(in oklab, var(--primary) 70%, var(--foreground));
	}
	.go:focus-visible {
		outline: 3px solid var(--primary);
		outline-offset: 3px;
	}
</style>
