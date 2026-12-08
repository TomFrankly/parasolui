<!-- ChatAttachment: a file with a message, as a chip or a tile. In the composer it has Remove (a tile's shows on its corner on hover); in a sent message it has none. A busy one is still uploading. A tile with an excerpt is a piece of quoted text. -->
<script lang="ts">
	import { ChatAttachment } from '@parasolui/ui/chat'

	// A small made-up screenshot: a window with a title bar and three lines of text.
	// palette-data: the picture's own colors (a stand-in screenshot, not interface colors)
	const SHOT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><rect width="160" height="120" fill="#f4f4f5"/><rect x="10" y="10" width="140" height="100" rx="6" fill="#fff" stroke="#d4d4d8"/><rect x="20" y="22" width="80" height="8" rx="2" fill="#3f3f46"/><rect x="20" y="40" width="120" height="5" rx="2" fill="#a1a1aa"/><rect x="20" y="52" width="100" height="5" rx="2" fill="#a1a1aa"/><rect x="20" y="64" width="110" height="5" rx="2" fill="#a1a1aa"/></svg>')}`

	let files = $state([
		{ name: 'Quarterly report with a very long file name.pdf', size: 482113 },
		{ name: 'screenshot.png', size: 1_830_221 },
		{ name: 'notes.md', size: 2_048 },
	])
</script>

<div class="flex max-w-xl flex-col gap-3">
	<div class="flex flex-wrap gap-1">
		{#each files as file (file.name)}
			<ChatAttachment
				name={file.name}
				size={file.size}
				onremove={() => (files = files.filter((f) => f !== file))} />
		{/each}
	</div>
	<div class="flex flex-wrap gap-1">
		<ChatAttachment
			name="sent-diagram.svg"
			size={12_400} />
	</div>
	<div class="flex flex-wrap gap-2 pt-1.5">
		<ChatAttachment
			variant="tile"
			name="screenshot.png"
			thumbnail={SHOT}
			onremove={() => {}} />
		<ChatAttachment
			variant="tile"
			name="Quarterly report.pdf"
			onremove={() => {}} />
		<ChatAttachment
			variant="tile"
			name="From Sam"
			excerpt="It stopped syncing after I moved the tasks database into the archive."
			onremove={() => {}} />
		<ChatAttachment
			variant="tile"
			name="uploading.png"
			thumbnail={SHOT}
			busy />
	</div>
</div>
