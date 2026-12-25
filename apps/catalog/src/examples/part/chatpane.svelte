<!--
  ChatPane: a whole LLM chat. A scripted model answers (bursty, like a real stream). Ask a starter
  or type: the question eases to the top, the answer streams in under it; Stop ends it, Ask again
  re-asks the newest one, and the second question fails once so Retry shows. The composer is
  `expandable` and `resizable`: Expand fills the pane (Escape collapses it), the handle on its top
  edge drags it taller, and sending brings it back to its default height.
-->
<script
	lang="ts"
	module>
	export const also = ['part:chatturn']
</script>

<script lang="ts">
	import {
		ChatActions,
		ChatAnswer,
		ChatBubble,
		ChatComposer,
		ChatError,
		ChatPane,
		ChatStarters,
		ChatStatus,
		ChatToolCall,
		ChatTurn,
	} from '@parasolui/ui/chat'
	import { EmptyState } from '@parasolui/ui/desktop'
	import { fakeStream, SAMPLE_ANSWER } from '../../fake-stream'

	type Turn = { id: number; question: string; answer: string; streaming: boolean; stopped?: boolean; failed?: string; tool?: boolean }

	// Raw, with each turn its own state: a turn added to a long deep `$state` list has Svelte check every one against all the others.
	let turns = $state.raw<Turn[]>([])
	let asked = $state(0)
	let run: { stop: () => void } | null = null
	let running = $state(false)
	let pane = $state<ReturnType<typeof ChatPane> | null>(null)
	let failedOnce = false

	function answer(turn: Turn) {
		running = true
		turn.answer = ''
		turn.streaming = true
		turn.stopped = false
		turn.failed = undefined
		if (turns.length === 2 && !failedOnce) {
			failedOnce = true
			setTimeout(() => {
				turn.streaming = false
				turn.failed = 'The connection dropped before the answer came.'
				running = false
			}, 700)
			return
		}
		run = fakeStream(
			SAMPLE_ANSWER,
			(text) => (turn.answer = text),
			() => {
				turn.streaming = false
				running = false
				run = null
			},
			{ delay: turn.tool ? 1400 : 600 },
		)
	}

	function ask(question: string) {
		const turn = $state<Turn>({ id: Date.now(), question, answer: '', streaming: true, tool: /docs|search/i.test(question) })
		turns = [...turns, turn]
		asked++
		answer(turn)
	}

	function stop() {
		const turn = turns[turns.length - 1]
		run?.stop()
		if (turn) turn.stopped = true
	}
</script>

<div class="h-[30rem] max-w-xl overflow-hidden rounded-lg border border-border">
	<ChatPane
		bind:this={pane}
		{asked}
		isEmpty={!turns.length}>
		{#snippet empty()}
			<EmptyState
				icon="lucide:sparkles"
				title="Ask about Svelte"
				align="start" />
			<ChatStarters
				items={[
					{ text: 'What are runes?', icon: 'lucide:sparkles' },
					{ text: 'Search the docs for $effect', icon: 'lucide:search' },
					{ text: 'Explain it like I’m new to this', icon: 'lucide:info' },
				]}
				onpick={ask} />
		{/snippet}
		{#each turns as turn, i (turn.id)}
			<ChatTurn id={String(turn.id)}>
				<ChatBubble>{turn.question}</ChatBubble>
				{#if turn.tool}
					<ChatToolCall
						name="Search docs"
						summary="“$effect”"
						status={turn.streaming && !turn.answer ? 'running' : 'done'}>
						<code class="text-label">3 pages: $effect, $derived, Lifecycle</code>
					</ChatToolCall>
				{/if}
				{#if turn.failed}
					<ChatError
						message={turn.failed}
						onretry={() => answer(turn)} />
				{:else if turn.streaming && !turn.answer}
					<ChatStatus label="Thinking" />
				{:else}
					<ChatAnswer
						markdown={turn.answer}
						streaming={turn.streaming}
						onreveal={() => pane?.update()} />
					{#if turn.stopped}<p class="m-0 text-label text-muted-foreground">Stopped</p>{/if}
					{#if !turn.streaming}
						<ChatActions
							copy={turn.answer}
							onagain={i === turns.length - 1 && !running ? () => answer(turn) : undefined} />
					{/if}
				{/if}
			</ChatTurn>
		{/each}
		{#snippet composer()}
			<ChatComposer
				placeholder="Ask about Svelte…"
				{running}
				expandable
				resizable
				onsubmit={ask}
				onstop={stop} />
		{/snippet}
	</ChatPane>
</div>
