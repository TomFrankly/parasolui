<!-- Rule 43: two search fields over the same list of mail; only one says what it searches. -->
<script lang="ts">
	import { SearchField } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	let a = $state('')
	let b = $state('')
</script>

<Compare dontNote="The magnifier already says “search”. The word adds nothing: is it senders, subjects, the whole message?" okNote="The placeholder is the one place to say what is searched and which fields match.">
	{#snippet dont()}<SearchField bind:value={a} placeholder="Search" />{/snippet}
	{#snippet ok()}<SearchField bind:value={b} placeholder="Search mail by sender or subject" />{/snippet}
</Compare>
