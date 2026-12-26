<!-- clickAway: a note's editor. While it is open, the first press outside only closes it (keeping the text); it doesn't also press “Count a click”. The next press is an ordinary one. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { clickAway } from '@parasolui/ui/pointer'
	import { Input } from '@parasolui/ui/input'
	import Code from '../../example/Code.svelte'

	let note = $state('Order more beans')
	let draft = $state('')
	let editing = $state(false)
	let clicks = $state(0)
	let closedBy = $state('')

	function edit() {
		draft = note
		closedBy = ''
		editing = true
	}
	function close(how: string) {
		note = draft.trim() || note
		editing = false
		closedBy = how
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2 rounded-md border border-border p-3 text-label">
		{#if editing}
			<div class="flex items-center gap-2" {@attach clickAway(() => close('a click away'))} {@attach (el) => el.querySelector('input')?.focus()}>
				<Input
					bind:value={draft}
					aria-label="Note"
					onkeydown={(e) => {
						if (e.key === 'Enter') close('Enter')
						if (e.key === 'Escape') ((draft = note), close('Escape'))
					}} />
			</div>
		{:else}
			<div class="flex items-center gap-2">
				<span class="min-w-0 flex-1 truncate">{note}</span>
				<Button size="sm" variant="outline" onclick={edit}>Edit</Button>
			</div>
		{/if}
		<div class="flex items-center gap-2">
			<Button size="sm" variant="secondary" onclick={() => clicks++}>Count a click</Button>
			<span class="text-muted-foreground tabular-nums">{clicks} {clicks === 1 ? 'click' : 'clicks'}</span>
		</div>
		<p class="m-0 text-muted-foreground" aria-live="polite">{closedBy ? `Closed by ${closedBy}.` : editing ? 'Editing.' : ''}</p>
	</div>
	<p class="m-0 text-label text-muted-foreground">Press Edit, change the note, then press “Count a click”: the editor closes and keeps the text, and the count stays. Press it again and it counts.</p>
	<Code
		code={`import { clickAway } from '@parasolui/ui/pointer'

<input class="parasol-field-text" {@attach clickAway(() => commit())} />
<div role="dialog" {@attach clickAway(() => (open = false))}>…</div>`} />
</div>
