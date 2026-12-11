<script lang="ts" module>
	export const also = ['part:setshadcnportaltarget']
</script>

<!--
  The kit's plumbing (parasolPortalTo, setShadcnPortalTarget, openMenu, kitRoom, modalRoom). Nothing here to press: what
  each one is for, and the two that can be read are read live on this page.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { openMenu, parasolPortalTo } from '@parasolui/ui/overlay'
	import Code from '../../example/Code.svelte'

	const PARTS = [
		{ name: 'parasolPortalTo', from: '@parasolui/ui/overlay', does: 'Where a popover, menu, tooltip or dialog is portaled to. Every kit portal calls it, so you never pass a target.' },
		{ name: 'setShadcnPortalTarget', from: '@parasolui/ui/overlay', does: 'Sends the portals of everything below a component to one element, such as an overlay that sits above the page.' },
		{ name: 'openMenu', from: '@parasolui/ui/overlay', does: 'The open kit menu in the document, if there is one. The kit uses it to hold back hover and tooltips behind a menu.' },
		{ name: 'kitRoom', from: '@parasolui/ui/overlay', does: 'Attaches the host’s floatingRoom (setKitHost) to floating content. Does nothing without a host.' },
		{ name: 'modalRoom', from: '@parasolui/ui/overlay', does: 'Makes everything outside a modal dialog or sheet inert while it is open.' },
	]

	// Called during init, as a kit portal does; the getter is read when the portal renders.
	const to = parasolPortalTo(() => undefined)
	const target = to()
	const where = target === undefined ? 'document.body (Bits UI’s default)' : typeof target === 'string' ? target : `<${target.tagName.toLowerCase()}>`

	let open = $state(false)
	let menuOpen = $state(false)
	$effect(() => {
		void open
		// After Bits UI has put the menu in the page (or taken it out).
		const frame = requestAnimationFrame(() => (menuOpen = !!openMenu()))
		return () => cancelAnimationFrame(frame)
	})
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-xl grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-label">
		{#each PARTS as part (part.name)}
			<span class="flex flex-col"><code>{part.name}</code><span class="text-caption text-subtle-foreground">{part.from}</span></span>
			<span class="text-muted-foreground">{part.does}</span>
		{/each}
	</div>
	<div class="grid max-w-xl grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-label">
		<code>parasolPortalTo(…)()</code>
		<span>{where}</span>
		<code>openMenu()</code>
		<span class="flex flex-wrap items-center gap-2">
			<StatusBadge tone={menuOpen ? 'info' : 'neutral'} label={menuOpen ? 'a menu element' : 'null'} dot={false} />
			<DropdownMenu.Root bind:open>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} size="xs" variant="outline">Open a kit menu</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start">
					<DropdownMenu.Item>Rename</DropdownMenu.Item>
					<DropdownMenu.Item>Duplicate</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">You won’t call these in an app: the kit’s own popovers, menus and dialogs do. They are listed so the names mean something when you meet them in the kit’s source. Open the menu to see <code>openMenu()</code> find it.</p>
	<Code
		code={`// Inside a kit portal component (dropdown-menu-portal.svelte and its siblings):
import { parasolPortalTo } from '@parasolui/ui/overlay'

let { to: toProp, ...restProps } = $props()
const resolveTo = parasolPortalTo(() => toProp)
const to = $derived(resolveTo())

<DropdownMenuPrimitive.Portal {to} {...restProps} />`}
	/>
</div>
