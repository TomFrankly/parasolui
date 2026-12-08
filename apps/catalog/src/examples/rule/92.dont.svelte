<!--
  Rule 92 broken on purpose: a section label in tiny caps and a row count at 10px, the way a model
  makes something look secondary by shrinking it.
-->
<div class="pane">
	<div class="section">Collection</div>
	<div class="row">The Harvesters</div>
	<div class="row">The Card Players</div>
	<div class="foot">400 rows</div>
</div>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.section {
		font-size: 10px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted-foreground);
	}
	.row {
		font-size: var(--parasol-type-body);
	}
	.foot {
		align-self: flex-end;
		font-size: 0.625rem;
		color: var(--muted-foreground);
	}
</style>
