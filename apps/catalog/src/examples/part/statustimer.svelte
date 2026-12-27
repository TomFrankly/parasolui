<!-- StatusTimer and the writing timer's store: the timer at the end of WritingStatus. Press 25:00 to set the length on the dial (drag the hand, or arrows on it), Start, then Pause, Resume or Stop. Each session that ends goes into the log below, as an app would store it on the document. "Reload" goes away and comes back mid-session, so the timer asks to pick it up. A session is this browser tab's (perTab): the catalog open in another tab starts its own, with the same length and Play sounds. The demo's sounds are two short tones made here (the end one starts 1 second before zero); the kit ships none. -->
<script lang="ts" module>
	export const also = ['part:createwritingtimer', 'part:timerprompt', 'part:sessiontext']
</script>

<script lang="ts">
	import { onDestroy } from 'svelte'
	import { Button } from '@parasolui/ui/button'
	import { WritingStatus, createWritingTimer, sessionText, sessionsSummary, type TimerSession, type TimerOptions } from '@parasolui/ui/writing'

	/** A short sine tone as a WAV data URL, so the demo has sounds without shipping files. */
	function tone(freqs: number[], seconds: number): string {
		const rate = 22050
		const n = Math.floor(rate * seconds)
		const buf = new DataView(new ArrayBuffer(44 + n * 2))
		const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)))
		str(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ')
		buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true)
		buf.setUint32(24, rate, true); buf.setUint32(28, rate * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true)
		str(36, 'data'); buf.setUint32(40, n * 2, true)
		for (let i = 0; i < n; i++) {
			const t = i / rate
			const f = freqs[Math.min(freqs.length - 1, Math.floor((t / seconds) * freqs.length))]
			const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-3 * ((t * freqs.length) % seconds)) * 0.3
			buf.setInt16(44 + i * 2, v * 32767, true)
		}
		let bin = ''
		new Uint8Array(buf.buffer).forEach((b) => (bin += String.fromCharCode(b)))
		return `data:audio/wav;base64,${btoa(bin)}`
	}

	let log = $state<TimerSession[]>([])
	const options: TimerOptions = {
		storageKey: 'catalog:writing-timer',
		perTab: true,
		sounds: { start: tone([660, 880], 0.5), end: tone([880, 660, 990], 1), endLead: 1 },
		onfinish: (s) => (log = [s, ...log]),
	}
	let timer = $state(createWritingTimer(options))
	onDestroy(() => timer.destroy())

	// What a reload does: the page goes away (pagehide) and a new timer reads what was kept.
	function reload() {
		window.dispatchEvent(new Event('pagehide'))
		timer.destroy()
		timer = createWritingTimer(options)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex w-[640px] max-w-full min-w-60 resize-x flex-col overflow-hidden rounded-lg border" data-testid="timer-box">
		<div class="h-20 p-4 text-muted-foreground">The page's text would be here.</div>
		<div class="border-t py-1">
			<WritingStatus words={1234} {timer} />
		</div>
	</div>
	<div class="flex items-center gap-2">
		<Button size="sm" variant="outline" onclick={reload} disabled={timer.state === 'idle'} data-testid="timer-reload">Reload</Button>
		<span class="text-label text-muted-foreground">{sessionsSummary(log)}</span>
	</div>
	{#if log.length}
		<ul class="flex flex-col gap-1 text-label" data-testid="timer-log">
			{#each log as s (s.endedAt)}
				<li class="flex items-center gap-2">
					<span>{sessionText(s)}</span>
					<span class="rounded-sm border px-1.5 text-caption text-muted-foreground">{s.completed ? 'Done' : 'Stopped'}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>
