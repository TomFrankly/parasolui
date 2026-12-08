<!--
  createLook: customizations on top of whichever theme is on. These controls set the catalog's
  own look, so the whole window changes: try Floating with Glass and a Mesh backdrop, then switch
  theme. The sample under them opens a popover and a menu over colourful content, to see glass on it.
-->
<script module lang="ts">
	export const also = ['part:look-css']
</script>

<script lang="ts">
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import * as Popover from '@parasolui/ui/popover'
	import { look } from '../../look.svelte'
	import { theme } from '../../theme.svelte'

	const SAMPLE = ['pink', 'sky', 'lime', 'amber', 'violet', 'teal'] as const
</script>

<div class="look">
	<p class="note">These change the whole catalog, on every theme. They’re saved, like the theme. The same page is in Settings › Appearance (⌘,).</p>
	<AppearanceSettings {theme} {look} />

	<section class="sample" aria-label="Sample">
		<div class="tools">
			<Popover.Root>
				<Popover.Trigger>
					{#snippet child({ props })}
						<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:panel-top-open" />Popover</Button>
					{/snippet}
				</Popover.Trigger>
				<Popover.Content align="start">
					<Popover.Header>
						<Popover.Title>Over the content</Popover.Title>
						<Popover.Description>With Tint, Glass or Frost on menus, the colors under this show through, blurred.</Popover.Description>
					</Popover.Header>
				</Popover.Content>
			</Popover.Root>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:ellipsis" />Menu</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start">
					<DropdownMenu.Item><ParasolIcon name="lucide:pencil" />Rename</DropdownMenu.Item>
					<DropdownMenu.Item><ParasolIcon name="lucide:copy" />Duplicate</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive"><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
		<div class="swatches" aria-hidden="true">
			{#each SAMPLE as h (h)}
				<div class="swatch" style:background={`var(--parasol-hue-${h})`}></div>
			{/each}
		</div>
		<p class="lines">Open either one: it lands on these swatches, so you can see how much of them comes through the panel and whether its text still reads.</p>
	</section>
</div>

<style>
	.look {
		display: grid;
		gap: var(--parasol-space-2);
	}
	.note {
		margin: 0 0 var(--parasol-space-1);
		color: var(--muted-foreground);
	}
	.sample {
		display: grid;
		gap: var(--parasol-space-3);
		margin-top: var(--parasol-space-3);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-2);
	}
	.swatches {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--parasol-space-12), 1fr));
		gap: var(--parasol-space-2);
	}
	.swatch {
		block-size: var(--parasol-space-12);
		border-radius: var(--parasol-radius-8);
	}
	.lines {
		margin: 0;
		color: var(--muted-foreground);
	}
</style>
