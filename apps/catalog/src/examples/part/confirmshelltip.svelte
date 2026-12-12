<!-- confirmShellTip: a copy's "Copied" on what was copied. Click the code to copy it, as in a docs page. -->
<script lang="ts">
	import { confirmShellTip } from '@parasolui/ui/desktop'

	const command = 'npm create parasol@latest'
	async function copy(event: MouseEvent) {
		const code = event.currentTarget as HTMLElement
		try {
			await navigator.clipboard.writeText(command)
			confirmShellTip(code, 'Copied')
		} catch {
			confirmShellTip(code, 'Couldn’t copy')
		}
	}
</script>

<p class="m-0 text-(length:--parasol-type-label)">
	Run
	<!-- button-ok: inline code that copies on click, as a docs page's does; the button keeps it in the Tab order -->
	<button type="button" class="parasol-focus cursor-pointer rounded-sm bg-muted px-1 font-mono text-[0.875em]" onclick={copy}>{command}</button>
	to start a project.
</p>
