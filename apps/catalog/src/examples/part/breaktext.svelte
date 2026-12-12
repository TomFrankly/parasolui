<!-- BreakText: long file names, a slug and an address in a narrow box, as plain text (cut off and pushing the box wider) and through BreakText (wrapping at their separators). -->
<script lang="ts">
	import { BreakText } from '@parasolui/ui/value'

	const samples = ['csm_01_Zamora_offices_Glass_box.jpg', 'someVeryLongIdentifierNameFromAnApi', 'https://are.na/block/123456?source=channel&view=grid', 'Ordinary prose stays whole and wraps between its words as it always has.']
</script>

<div class="grid max-w-xl grid-cols-2 gap-4 text-label">
	<div class="flex min-w-0 flex-col gap-1.5">
		<span class="text-muted-foreground">Plain text</span>
		{#each samples as s (s)}<div class="w-full max-w-48 overflow-hidden rounded-md border border-border p-2">{s}</div>{/each}
	</div>
	<div class="flex min-w-0 flex-col gap-1.5" data-testid="breaktext-wrapped">
		<span class="text-muted-foreground">BreakText</span>
		{#each samples as s (s)}<div class="w-full max-w-48 rounded-md border border-border p-2"><BreakText text={s} /></div>{/each}
	</div>
</div>
