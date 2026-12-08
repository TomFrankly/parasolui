<script lang="ts">
	import { Input } from '@parasolui/ui/input'
	import { Label } from '@parasolui/ui/label'

	const uid = $props.id()
	let name = $state('Mocha')
	let email = $state('')
	const emailOk = $derived(email === '' || /^\S+@\S+\.\S+$/.test(email))
</script>

<div class="flex max-w-sm flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-name">Name</Label>
		<Input id="{uid}-name" bind:value={name} placeholder="What should we call you?" />
	</div>
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-email">Email</Label>
		<Input id="{uid}-email" type="email" bind:value={email} placeholder="you@example.com" aria-invalid={!emailOk} />
	</div>
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-plan">Plan</Label>
		<Input id="{uid}-plan" value="Free" disabled />
	</div>
	<p class="text-label text-muted-foreground">
		Name: {name || 'empty'}. Email: {email === '' ? 'empty' : emailOk ? email : 'not an email address yet'}. Type in the first two fields; the third is disabled.
	</p>
</div>
