<!-- humanize, formatCount, formatOf: type a slug and two numbers, read what a list would show. -->
<script lang="ts">
	import { formatCount, formatOf, humanize } from '@parasolui/ui/humanize'
	import { Input } from '@parasolui/ui/input'

	let slug = $state('mr-mime')
	let at = $state(4)
	let total = $state(1351)
	const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md grid-cols-[auto_minmax(0,9rem)_1fr] items-center gap-x-3 gap-y-2 text-label">
		<code>humanize</code>
		<Input bind:value={slug} aria-label="A slug" placeholder="special_attack" />
		<span class="text-body font-medium">{humanize(slug) || '…'}</span>

		<code>formatCount</code>
		<Input type="number" bind:value={total} min={0} aria-label="A count" />
		<span class="text-body font-medium tabular-nums">{formatCount(num(total))}</span>

		<code>formatOf</code>
		<Input type="number" bind:value={at} min={1} aria-label="A position" />
		<span class="text-body font-medium tabular-nums">{formatOf(num(at), num(total))}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Type a slug with hyphens or underscores, such as <code>special_attack</code>, and change the numbers. The separators follow your browser’s language. Every list, tag and count goes through these, so they all read the same.</p>
</div>
