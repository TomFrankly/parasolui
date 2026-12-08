<!-- ChatStarters: questions to start a new chat with. Pick one and the chat would ask it. -->
<script
	lang="ts"
	module>
	export const also = ['part:chatstarter']
</script>

<script lang="ts">
	import { ChatStarters } from '@parasolui/ui/chat'

	let picked = $state('')
</script>

<div class="flex max-w-sm flex-col gap-3">
	<ChatStarters
		items={[
			{ text: 'Summarize this page', icon: 'lucide:file-text' },
			{ text: 'What are the key claims?', icon: 'lucide:list' },
			{ text: 'Explain it like I’m new to this', icon: 'lucide:info' },
			{ text: 'What’s disputed or missing?', icon: 'lucide:circle-alert' },
		]}
		onpick={(text) => (picked = text)} />
	<p
		class="m-0 text-label text-muted-foreground"
		aria-live="polite">{picked ? `Would ask: ${picked}` : 'Pick a starter.'}</p>
</div>
