<!--
  ChatMessage in a people chat: ChatPane with follow="end" keeps the newest message in view while
  you are at the end. Messages in a row from one person show the header once (continued). Send
  one and Ana answers after "Ana is typing". Roomy gives each message more room, as a support
  thread of long replies wants; Narrow shows the side padding the message takes in a thin column.
  Support thread puts the scrollbar's room on both sides and the avatar a control's inset (12px)
  from the hover box's edge, as a support desk's thread does.
-->
<script lang="ts">
	import { ChatComposer, ChatMessage, ChatPane, ChatStatus } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'

	type Msg = { id: number; author: string; time: string; text: string }
	const clock = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
	// Raw: a message added to a long deep `$state` list has Svelte check every one against all the others.
	let messages = $state.raw<Msg[]>([
		{ id: 1, author: 'Ana Reyes', time: '10:41', text: 'Pushed the new **chat composer**. Enter sends, Shift+Enter breaks the line.' },
		{ id: 2, author: 'Ana Reyes', time: '10:41', text: 'Can you try it in dark?' },
		{ id: 3, author: 'You', time: '10:44', text: 'On it. Looks right so far.' },
		{ id: 4, author: 'Ana Reyes', time: '10:46', text: 'Great. The diff is in `packages/ui/src/chat`.' },
	])
	let density = $state<'compact' | 'roomy'>('compact')
	let width = $state<'wide' | 'narrow'>('wide')
	let layout = $state<'chat' | 'thread'>('chat')
	const LAYOUTS = [
		{ value: 'chat' as const, label: 'Chat' },
		{ value: 'thread' as const, label: 'Support thread' },
	]
	const DENSITIES = [
		{ value: 'compact' as const, label: 'Compact' },
		{ value: 'roomy' as const, label: 'Roomy' },
	]
	const WIDTHS = [
		{ value: 'wide' as const, label: 'Wide' },
		{ value: 'narrow' as const, label: 'Narrow' },
	]
	let typing = $state(false)
	let asked = $state(0)
	const REPLIES = ['Nice, thanks!', 'Agreed. Ship it.', 'I’ll take a look after lunch.']

	function send(text: string) {
		messages = [...messages, { id: Date.now(), author: 'You', time: clock(), text }]
		asked++
		setTimeout(() => (typing = true), 500)
		setTimeout(() => {
			typing = false
			messages = [...messages, { id: Date.now(), author: 'Ana Reyes', time: clock(), text: REPLIES[messages.length % REPLIES.length] }]
		}, 2200)
	}
</script>

<div class="mb-3 flex flex-wrap gap-2">
	<SegmentedControl label="Density" bind:value={density} options={DENSITIES} />
	<SegmentedControl label="Width" bind:value={width} options={WIDTHS} />
	<SegmentedControl label="Layout" bind:value={layout} options={LAYOUTS} />
</div>
<div class="h-[26rem] overflow-hidden rounded-lg border border-border {width === 'narrow' ? 'max-w-sm' : 'max-w-xl'}">
	<ChatPane
		follow="end"
		scrollbarGutter={layout === 'thread' ? 'both' : 'end'}
		{asked}
		label="Messages with Ana">
		{#each messages as m, i (m.id)}
			<ChatMessage
				author={m.author}
				time={m.time}
				text={m.text}
				mine={m.author === 'You'}
				{density}
				padding={layout === 'thread' ? 'tight' : 'page'}
				continued={i > 0 && messages[i - 1].author === m.author}>
				{#snippet actions()}
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label="React"
						{@attach shellTooltip('React')}><ParasolIcon name="lucide:smile" /></Button>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label="Reply in thread"
						{@attach shellTooltip('Reply in thread')}><ParasolIcon name="lucide:message-square-more" /></Button>
				{/snippet}
			</ChatMessage>
		{/each}
		{#if typing}<div class="px-(--parasol-page-pad) pt-1"><ChatStatus
					label="Ana is typing"
					icon={null} /></div>{/if}
		{#snippet composer()}
			<ChatComposer
				placeholder="Message Ana…"
				label="Message Ana"
				onsubmit={send} />
		{/snippet}
	</ChatPane>
</div>
