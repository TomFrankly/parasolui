<!-- ChatToolCall: what the model did, one quiet line each. Click one with details to open them. Run again restarts the running one. -->
<script
	lang="ts"
	module>
	export const also = ['part:chattoolstatus']
</script>

<script lang="ts">
	import { ChatMarkdown, ChatToolCall, type ChatToolStatus } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'

	let status = $state<ChatToolStatus>('running')
	let timer: ReturnType<typeof setTimeout> | undefined
	function run() {
		status = 'running'
		clearTimeout(timer)
		timer = setTimeout(() => (status = 'done'), 2000)
	}
	$effect(() => {
		run()
		return () => clearTimeout(timer)
	})
</script>

<div class="flex max-w-xl flex-col">
	<ChatToolCall
		name="Web search"
		icon="lucide:globe"
		summary="“svelte 5 snippets”"
		{status}>
		<ChatMarkdown text={'1. [Snippets • Svelte docs](https://svelte.dev/docs/svelte/snippet)\n2. [Svelte 5 migration guide](https://svelte.dev/docs/svelte/v5-migration-guide)'} />
	</ChatToolCall>
	<ChatToolCall
		name="Read file"
		icon="lucide:file-text"
		summary="src/routes/+page.svelte, 84 lines" />
	<ChatToolCall
		name="Run tests"
		summary="2 failed"
		status="failed">
		<pre class="m-0 text-label">FAIL  chat.test.ts › sends on Enter
FAIL  chat.test.ts › stops while running</pre>
	</ChatToolCall>
	<div><Button
			variant="secondary"
			size="sm"
			onclick={run}>Run again</Button></div>
</div>
