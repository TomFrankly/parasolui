<!-- holdToConfirm: a Button and a menu row that run only after a 1s hold. -->
<script module lang="ts">
	export const also = ['flourish:hold-confirm']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	let deleted = $state<string[]>([])
	const note = (what: string) => (deleted = [`${what} at ${new Date().toLocaleTimeString()}`, ...deleted].slice(0, 3))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant="destructive" holdToConfirm onclick={() => note('Deleted the flow')}>
			<ParasolIcon name="lucide:trash-2" />Hold to delete
		</Button>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="outline">Flow<ParasolIcon name="lucide:chevron-down" data-icon="inline-end" /></Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start">
				<DropdownMenu.Item onSelect={() => note('Duplicated the flow')}>Duplicate</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" holdToConfirm onSelect={() => note('Deleted from the menu')}>Hold to delete</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
	<div class="flex min-h-16 flex-col gap-1 text-label">
		{#each deleted as line (line)}<span>{line}</span>{:else}<span class="text-muted-foreground">Nothing deleted yet.</span>{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press and hold for a second: the fill sweeps across, and at the end the action runs. Let go early and it drains away with nothing done.
		A plain click does nothing. From the keyboard, hold Enter or Space. A screen reader's click arms it ("Press again to confirm") and a
		second one runs it.
	</p>
</div>
