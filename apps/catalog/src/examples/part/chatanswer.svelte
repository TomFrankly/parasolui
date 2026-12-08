<!--
  ChatAnswer: Markdown revealed at an even pace while it streams. Stream it sends the answer in
  uneven bursts, as a model does; the reveal smooths them, ends on whole words and holds back
  Markdown that can't render yet (an unclosed **bold**, a table row still arriving).
-->
<script
	lang="ts"
	module>
	export const also = ['part:streamreveal', 'flourish:stream-reveal']
</script>

<script lang="ts">
	import { ChatAnswer } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import { fakeStream, SAMPLE_ANSWER } from '../../fake-stream'

	let text = $state(SAMPLE_ANSWER)
	let streaming = $state(false)
	let run: { stop: () => void } | null = null
	let key = $state(0)

	function play() {
		run?.stop()
		key++
		text = ''
		streaming = true
		run = fakeStream(SAMPLE_ANSWER, (t) => (text = t), () => (streaming = false), { delay: 200 })
	}
</script>

<div class="flex max-w-xl flex-col gap-3">
	<div>
		<Button
			variant="secondary"
			size="sm"
			onclick={play}
			disabled={streaming}>Stream it</Button>
	</div>
	{#key key}
		<ChatAnswer
			markdown={text}
			{streaming} />
	{/key}
</div>
