<!-- WritingStatus: the status bar under a page, fed by PageEditor's `onwords` (wordCount). Type or select to change the counts; press the reading time for Reading speed. Drag the box's corner narrower: the target hides below 520px and the reading time below 430px, so it never wraps. -->
<script lang="ts" module>
	export const also = ['part:wordcount']
</script>

<script lang="ts">
	import { PageEditor, type WordCount } from '@parasolui/editor'
	import { WritingStatus, type LengthTarget } from '@parasolui/ui/writing'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.'),
			p('It is a way I have of driving off the spleen and regulating the circulation.'),
		],
	})
	let count = $state<WordCount>({ words: 0, selected: 0 })
	let wpm = $state(150)
	let kind = $state<'words' | 'time' | 'none'>('words')
	const target = $derived<LengthTarget | null>(kind === 'words' ? { words: 60 } : kind === 'time' ? { seconds: 30 } : null)
	let asked = $state(0)
</script>

<div class="flex flex-col gap-3">
	<div class="flex items-center gap-3">
		<SegmentedControl
			label="Target"
			bind:value={kind}
			options={[
				{ value: 'words', label: '60 words' },
				{ value: 'time', label: '0:30' },
				{ value: 'none', label: 'None' },
			]}
		/>
		<span class="text-label text-muted-foreground" data-testid="status-asked">Target pressed {asked}×</span>
	</div>
	<div class="flex w-[640px] max-w-full min-w-60 resize-x flex-col overflow-hidden rounded-lg border" data-testid="status-box">
		<div class="h-48 overflow-auto p-4">
			<PageEditor {doc} onchange={(d) => (doc = d)} onwords={(c) => (count = c)} />
		</div>
		<div class="border-t py-1">
			<WritingStatus words={count.words} selected={count.selected} bind:wpm {target} ontarget={() => asked++} speedNames={{ 80: 'Slow', 400: 'Skim' }} />
		</div>
	</div>
</div>
