<!-- CopyButton: copies a fixed value, or one worked out on the click. oncopy reports how it went. -->
<script lang="ts">
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { Input } from '@parasolui/ui/input'

	const key = 'fly_live_8f3a91c2'
	let name = $state('Quarterly plan')
	let said = $state('')
	// CopyButton's `oncopy` is typed together with the native copy event, so the handler takes either.
	const done = (what: string) => (ok: unknown) => {
		said = ok === true ? `Copied ${what}. Paste it somewhere to check.` : 'Couldn’t copy.'
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-sm grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2">
		<span class="text-(length:--parasol-type-label) text-muted-foreground">API key</span>
		<code class="truncate text-(length:--parasol-type-label)">{key}</code>
		<CopyButton text={key} label="Copy the API key" oncopy={done('the key')} />
		<span class="text-(length:--parasol-type-label) text-muted-foreground">Link to</span>
		<Input bind:value={name} aria-label="Page name" />
		<CopyButton text={() => `https://example.com/p/${encodeURIComponent(name)}`} label="Copy the link" copiedLabel="Link copied" oncopy={done('the link')} />
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground" aria-live="polite">Press a copy button. The second one builds its link from the field when you press it. {said}</p>
</div>
