<!--
  installFocusFit, read not installed: DesktopShell already installed it for the catalog (a
  second call does nothing). The example shows the two attributes it keeps: data-focus-source
  on <html>, and data-focus-fit on a focused control whose ring a clipping box would cut.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { FOCUS_FIT_ATTR, FOCUS_SOURCE_ATTR, installFocusFit } from '@parasolui/ui/a11y'
	import { Input } from '@parasolui/ui/input'
	import type { Attachment } from 'svelte/attachments'
	import Code from '../../example/Code.svelte'

	let source = $state(document.documentElement.getAttribute(FOCUS_SOURCE_ATTR))
	$effect(() => {
		const root = document.documentElement
		const observer = new MutationObserver(() => (source = root.getAttribute(FOCUS_SOURCE_ATTR)))
		observer.observe(root, { attributes: true, attributeFilter: [FOCUS_SOURCE_ATTR] })
		return () => observer.disconnect()
	})

	/** Which of the scene's buttons carries data-focus-fit right now. */
	let fitted = $state<string | null>(null)
	const watchFit: Attachment<HTMLElement> = (node) => {
		const read = () => (fitted = node.querySelector<HTMLElement>(`[${FOCUS_FIT_ATTR}]`)?.dataset.name ?? null)
		const observer = new MutationObserver(read)
		observer.observe(node, { attributes: true, attributeFilter: [FOCUS_FIT_ATTR], subtree: true })
		return () => observer.disconnect()
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-wrap items-start gap-3" {@attach watchFit}>
		<Input class="w-36" aria-label="A text field" placeholder="A text field" />
		<div class="flex flex-col gap-1">
			<div class="flex overflow-hidden rounded-md bg-background"><Button data-name="Flush" size="sm" variant="secondary">Flush</Button></div>
			<span class="text-caption text-muted-foreground">Clipped, no padding</span>
		</div>
		<div class="flex flex-col gap-1">
			<div class="flex overflow-hidden rounded-md bg-background p-1.5"><Button data-name="Padded" size="sm" variant="secondary">Padded</Button></div>
			<span class="text-caption text-muted-foreground">Clipped, with room</span>
		</div>
	</div>
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 text-label">
		<code>&lt;html {FOCUS_SOURCE_ATTR}&gt;</code>
		<span><StatusBadge tone={source === 'keyboard' ? 'info' : 'neutral'} label={source ?? 'not set'} dot={false} /></span>
		<code>{FOCUS_FIT_ATTR}</code>
		<span>{fitted ? `On the ${fitted} button: its ring is drawn inside` : 'On nothing'}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Click the text field: the source is pointer. Now press Tab: the source is keyboard, which is what lets a bare text field show its ring after a Tab and not after a click. The Flush button touches a box that clips, so its ring is drawn inside it; the Padded one has room and keeps its ring outside. The catalog’s DesktopShell installed this; the example only reads it.</p>
	<Code
		code={`// Only in a page with no DesktopShell (it installs this itself):
import { installFocusFit } from '@parasolui/ui/a11y'

const uninstall = installFocusFit() // this document; safe to call twice`}
	/>
</div>
