<!-- ChatBubble: a question on the end side, monochrome in every theme; side="start" for the other person. Line breaks stay as typed. The `actions` snippet shows under it on hover: Copy and Rewind. -->
<script lang="ts">
	import { ChatActions, ChatBubble } from '@parasolui/ui/chat'

	let said = $state('')
</script>

<div class="flex max-w-md flex-col">
	<ChatBubble>What changed in Svelte 5?</ChatBubble>
	<ChatBubble side="start">Runes, snippets and a new event syntax.</ChatBubble>
	<ChatBubble>And the line breaks?
Kept as typed.
		{#snippet actions()}
			<ChatActions
				align="end"
				copy={'And the line breaks?\nKept as typed.'}
				onrewind={() => (said = 'Rewound: the question is back in the composer.')} />
		{/snippet}
	</ChatBubble>
	<p
		class="m-0 text-label text-muted-foreground"
		aria-live="polite">{said || 'Rest on the last bubble for Copy and Rewind.'}</p>
</div>
