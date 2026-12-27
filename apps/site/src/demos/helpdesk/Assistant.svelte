<!--
  The Assistant tab of a conversation's side pane: a chat with the assistant about this ticket,
  built from the kit's chat parts as the Chat demo is. Under the input: the model switcher, the
  Context menu (what it may read: this ticket, the customer's history, past tickets, help docs) and
  the context ring. Replies are scripted from the conversation's own data (assist.svelte.ts);
  "Use as reply" puts an answer in the reply box.
-->
<script lang="ts">
	import { onDestroy } from 'svelte'
	import { ChatActions, ChatAnswer, ChatBubble, ChatComposer, ChatMarkdown, ChatPane, ChatStarters, ChatStatus, ChatToolCall, ChatTurn } from '@parasolui/ui/chat'
	import { EmptyState } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon, type IconName } from '@parasolui/ui/icon'
	import { motionReduced } from '@parasolui/ui/motion'
	import AssistantTools from '../shared/AssistantTools.svelte'
	import { modelOf, play } from '../shared/assistant'
	import { CONTEXT, STARTERS, assistant, replyFor, tokensFor, type AssistTurn } from './assist.svelte'

	let { id, customer, onreply }: { id: string; customer: string; onreply: (text: string) => void } = $props()

	const turns = $derived(assistant.chats[id] ?? [])
	let pane = $state<ReturnType<typeof ChatPane> | null>(null)
	let asked = $state(0)
	// Replies being written, by conversation: one keeps writing while another is open.
	let runs = $state.raw<Record<string, AbortController>>({})
	const running = $derived(!!runs[id])

	async function reply(at: string, turn: AssistTurn) {
		const control = new AbortController()
		runs = { ...runs, [at]: control }
		turn.answer = ''
		turn.tools = []
		turn.state = 'waiting'
		try {
			for await (const chunk of play(replyFor(at, turn.question), { fast: motionReduced(), signal: control.signal })) {
				if (chunk.type === 'text') {
					turn.state = 'writing'
					turn.answer += chunk.text
				} else {
					const { type: _, ...step } = chunk
					const i = turn.tools.findIndex((s) => s.id === step.id)
					if (i < 0) turn.tools.push(step)
					else turn.tools[i] = step
				}
			}
		} finally {
			turn.state = control.signal.aborted ? 'stopped' : 'done'
			const { [at]: _, ...rest } = runs
			runs = rest
		}
	}

	function send(question: string) {
		if (running) return
		// Made first and then read back: what an assignment returns isn't the kept (reactive) list, so the first question wouldn't show.
		assistant.chats[id] ??= []
		const list = assistant.chats[id]
		list.push({ id: `${id}-a${list.length}-${Date.now()}`, question, answer: '', tools: [], state: 'waiting' })
		asked++
		void reply(id, list[list.length - 1])
	}
	const stop = () => runs[id]?.abort()
	function again(turn: AssistTurn) {
		if (!running) void reply(id, turn)
	}

	onDestroy(() => {
		for (const control of Object.values(runs)) control.abort()
	})
</script>

{#key id}
	<ChatPane bind:this={pane} class="hd-assist" scrollbarGutter="both" {asked} isEmpty={!turns.length} label="Assistant chat about this ticket">
		{#snippet empty()}
			<EmptyState icon="lucide:sparkles" title="Ask about this ticket" description="{modelOf(assistant.model).name} reads what the Context menu lets it: {customer}’s thread, purchases, past tickets and the help docs. Replies here are scripted." align="start" />
			<ChatStarters items={STARTERS} onpick={send} />
		{/snippet}
		{#each turns as turn, i (turn.id)}
			{@const live = turn.state === 'waiting' || turn.state === 'writing'}
			<ChatTurn id={turn.id}>
				<ChatBubble>{turn.question}</ChatBubble>
				{#each turn.tools as step (step.id)}
					{#if step.detail}
						<ChatToolCall name={step.name} summary={step.summary} status={step.status} icon={step.icon as IconName | undefined}>
							<ChatMarkdown text={step.detail} />
						</ChatToolCall>
					{:else}
						<ChatToolCall name={step.name} summary={step.summary} status={step.status} icon={step.icon as IconName | undefined} />
					{/if}
				{/each}
				{#if turn.state === 'waiting' && !turn.tools.some((s) => s.status === 'running')}
					<ChatStatus label="Thinking" />
				{/if}
				{#if turn.answer}
					<ChatAnswer markdown={turn.answer} streaming={live} onreveal={() => pane?.update()} />
				{/if}
				{#if turn.state === 'stopped'}
					<p class="text-label text-muted-foreground m-0">Stopped</p>
				{/if}
				{#if !live && turn.answer}
					<ChatActions copy={turn.answer} onagain={i === turns.length - 1 && !running ? () => again(turn) : undefined} againLabel="Regenerate">
						<Button variant="ghost" size="sm" onclick={() => onreply(turn.answer)} data-testid="assistant-use"><ParasolIcon name="lucide:corner-down-left" />Use as reply</Button>
					</ChatActions>
				{/if}
			</ChatTurn>
		{/each}
		{#snippet composer()}
			<ChatComposer placeholder="Ask about this ticket" {running} onsubmit={send} onstop={stop}>
				{#snippet tools()}
					<AssistantTools bind:model={assistant.model} bind:on={assistant.on} sources={CONTEXT} menu="Context" icon="lucide:layers" heading="Context for this chat" tip="What the assistant can read" used={tokensFor(id)} />
				{/snippet}
			</ChatComposer>
		{/snippet}
	</ChatPane>
{/key}

<style>
	/* The turns' text sits on the pane bar's gutter; the composer's box hangs 8px past it, as the reply box's does. */
	:global(.hd-assist .chat-log > *) {
		padding-inline: var(--parasol-space-2);
	}
</style>
