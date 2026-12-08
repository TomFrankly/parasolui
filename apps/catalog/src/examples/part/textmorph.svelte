<!-- TextMorph: a button label that morphs letter by letter when it changes. -->
<script module lang="ts">
	export const also = ['flourish:text-morph']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { TextMorph } from '@parasolui/ui/text-morph'

	let following = $state(false)
	let saved = $state(false)
	const WORDS = ['Capture', 'Captured', 'Capturing', 'Recapture']
	let word = $state(0)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant={following ? 'secondary' : 'default'} onclick={() => (following = !following)}><TextMorph text={following ? 'Following' : 'Follow'} /></Button>
		<Button size="sm" variant="secondary" onclick={() => (saved = !saved)}><TextMorph text={saved ? 'Saved' : 'Save'} /></Button>
		<Button size="sm" variant="ghost" onclick={() => (word = (word + 1) % WORDS.length)}><TextMorph text={WORDS[word]!} /></Button>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press a button. The letters both words share slide to their new places; the rest fade out or in. The button's width changes at once.
	</p>
</div>
