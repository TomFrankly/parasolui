<!-- The shortcut-key helpers: type a shortcut, see its caps, then press it to test matchesShortcut. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { Input } from '@parasolui/ui/input'
	import { chordKeys, isMacOs, keyCap, matchesShortcut, shortcutKeys } from '@parasolui/ui/shortcut-keys'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'

	const PRESETS = ['⌥R', 'Ctrl+Alt+D', '⌘↵', 'esc', 'shift+space']
	let combo = $state('⌥R')
	const caps = $derived(shortcutKeys(combo))
	const mac = isMacOs()

	let pressed = $state<{ text: string; hit: boolean } | null>(null)
	function onkeydown(event: KeyboardEvent) {
		if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(event.key)) return
		const hit = matchesShortcut(combo, event)
		const mods = [event.ctrlKey && '⌃', event.altKey && '⌥', event.shiftKey && '⇧', event.metaKey && '⌘'].filter(Boolean).join('')
		pressed = { text: mods + keyCap(event.key === ' ' ? 'space' : event.key), hit }
		event.preventDefault()
	}
	const show = (list: string[]) => `[${list.map((cap) => `'${cap}'`).join(', ')}]`
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Input class="w-40" bind:value={combo} aria-label="A shortcut" placeholder="⌥R or Alt+R" />
		{#each PRESETS as preset (preset)}
			<Button size="xs" variant={combo === preset ? 'secondary' : 'ghost'} onclick={() => (combo = preset)}>{preset}</Button>
		{/each}
	</div>
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-label">
		<code>shortcutKeys('{combo}')</code>
		<span class="flex flex-wrap items-center gap-2"><code>{show(caps)}</code><ShortcutKeys keys={combo} /></span>
		<code>keyCap('r'), keyCap('enter'), keyCap('escape')</code>
		<code>'{keyCap('r')}', '{keyCap('enter')}', '{keyCap('escape')}'</code>
		<code>chordKeys('p', isMacOs())</code>
		<span class="flex flex-wrap items-center gap-2"><code>{show(chordKeys('p', mac))}</code><span class="text-muted-foreground">isMacOs() is {mac}</span></span>
		<code>matchesShortcut('{combo}', event)</code>
		<span class="flex flex-wrap items-center gap-2">
			<Button size="xs" variant="outline" {onkeydown}>Focus me, then press it</Button>
			{#if pressed}<StatusBadge tone={pressed.hit ? 'ok' : 'neutral'} label="{pressed.text}: {pressed.hit}" dot={false} />{/if}
		</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Type a shortcut the Mac way (⌥R) or spelled out (Alt+R), or pick one. Then click the last button and press keys: it says true only for the same key with exactly the same modifiers.</p>
</div>
