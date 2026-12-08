<!-- ChatError: a failed turn says what went wrong in the app's words and offers Retry. -->
<script lang="ts">
	import { ChatError, ChatStatus } from '@parasolui/ui/chat'

	let retrying = $state(false)
</script>

{#if retrying}
	<ChatStatus label="Thinking" />
{:else}
	<ChatError
		message="Claude is busy right now. Try again in a moment."
		onretry={() => {
			retrying = true
			setTimeout(() => (retrying = false), 1500)
		}} />
{/if}
