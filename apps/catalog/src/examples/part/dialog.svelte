<!-- The surface Dialog as a form, a solid one holding a list, and Dialog.Danger at both of its levels, and one that asks before it drops what was typed. -->
<script module lang="ts">
	export const also = ['part:surface-css']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as Dialog from '@parasolui/ui/dialog'
	import { Input } from '@parasolui/ui/input'
	import { Textarea } from '@parasolui/ui/textarea'

	let name = $state('Reading list')
	let draft = $state('')
	let renaming = $state(false)
	let clearing = $state(false)
	let deleting = $state(false)
	let logging = $state(false)
	let writing = $state(false)
	let feedback = $state('')
	const runs = [
		['Save to Reading list', 'Today 9:41'],
		['Clip highlights', 'Yesterday'],
		['Send to Inbox', 'Monday'],
	]
	let last = $state('Nothing yet.')

	function rename() {
		draft = name
		renaming = true
	}
	function save() {
		if (!draft.trim()) return
		name = draft.trim()
		renaming = false
		last = `Renamed to “${name}”.`
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant="secondary" onclick={rename}>Rename flow</Button>
		<Button size="sm" variant="secondary" onclick={() => (clearing = true)}>Clear history</Button>
		<Button size="sm" variant="secondary" onclick={() => (deleting = true)}>Delete workspace</Button>
		<Button size="sm" variant="secondary" onclick={() => (logging = true)}>Run log</Button>
		<Button size="sm" variant="secondary" onclick={() => ((feedback = ''), (writing = true))}>Give feedback</Button>
	</div>
	<p class="readout">{last}</p>
	<p class="caption">
		The form opens in its field, and ↵ saves. “Clear history” can’t be undone, so it opens on Cancel and only ⌘↵ confirms.
		“Delete workspace” arms once you type the name. “Run log” is <code>solid</code>: it stays a solid card when the
		look’s panels are Glass or Frost, as a dialog holding a table should. Esc or a click on the scrim closes any of them;
		“Give feedback” asks first once you’ve typed something (<code>unsaved</code>).
	</p>
</div>

<Dialog.Root bind:open={renaming}>
	<Dialog.Content look="surface" size="sm">
		<Dialog.Header>
			<Dialog.Title>Rename flow</Dialog.Title>
			<Dialog.Description>The new name shows in the popup.</Dialog.Description>
		</Dialog.Header>
		<Dialog.Body>
			<label class="field">
				<span>Name</span>
				<Input bind:value={draft} placeholder="Flow name" />
			</label>
		</Dialog.Body>
		<Dialog.Footer>
			<Dialog.Cancel>Cancel</Dialog.Cancel>
			<Dialog.Action disabled={!draft.trim()} onclick={save}>Save</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={writing} unsaved={feedback.trim() !== ''}>
	<Dialog.Content look="surface" size="md">
		<Dialog.Header>
			<Dialog.Title>Give feedback</Dialog.Title>
			<Dialog.Description>What’s working, and what isn’t?</Dialog.Description>
		</Dialog.Header>
		<Dialog.Body>
			<Textarea bind:value={feedback} rows={5} aria-label="Feedback" />
		</Dialog.Body>
		<Dialog.Footer>
			<Dialog.Cancel>Cancel</Dialog.Cancel>
			<Dialog.Action disabled={!feedback.trim()} onclick={() => ((writing = false), (last = 'Feedback sent.'))}>Send</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={logging}>
	<Dialog.Content look="surface" size="md" solid>
		<Dialog.Header>
			<Dialog.Title>Run log</Dialog.Title>
			<Dialog.Description>{runs.length} runs</Dialog.Description>
		</Dialog.Header>
		<Dialog.Body>
			<ul class="log">
				{#each runs as [flow, when] (flow)}
					<li><span>{flow}</span><span class="caption">{when}</span></li>
				{/each}
			</ul>
		</Dialog.Body>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Danger
	bind:open={clearing}
	level="confirm"
	title="Clear the history of “{name}”?"
	description="Its 986 captures leave the history. This can’t be undone."
	actionLabel="Clear history"
	onconfirm={() => (last = 'History cleared.')}
/>

<Dialog.Danger
	bind:open={deleting}
	level="type"
	title="Delete Tom’s Library?"
	description="This deletes the workspace for everyone in it."
	consequences={[
		{ icon: 'lucide:workflow', count: 38, label: 'flows' },
		{ icon: 'lucide:history', count: '12,480', label: 'captures in history' },
	]}
	keeps="Your Notion pages stay in Notion."
	name="Tom’s Library"
	actionLabel="Delete workspace"
	onconfirm={() => (last = 'Workspace deleted.')}
/>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		& > span {
			font-size: var(--parasol-type-label);
			color: var(--muted-foreground);
		}
	}
	.log {
		margin: 0;
		padding: 0;
		list-style: none;
		& li {
			display: flex;
			justify-content: space-between;
			padding: var(--parasol-space-1-5) 0;
			border-bottom: 1px solid var(--border-subtle);
		}
	}
	.readout {
		margin: 0;
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
