<!-- Drawer: a slide-up card for phones. Drag its handle down to close it, up to expand it. -->
<script module lang="ts">
	export const also = ['part:drawer-css']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as Drawer from '@parasolui/ui/drawer'

	const SONGS = [
		'Blue in Green', 'So What', 'Naima', 'Round Midnight', 'Take Five', 'My Favorite Things',
		'Autumn Leaves', 'Footprints', 'Moanin’', 'Cantaloupe Island', 'Song for My Father',
		'Maiden Voyage', 'Freddie Freeloader', 'All Blues', 'Giant Steps', 'In a Sentimental Mood',
		'Body and Soul', 'Summertime', 'Watermelon Man', 'Speak No Evil', 'Blue Train',
		'Stolen Moments', 'Peace', 'Ruby, My Dear', 'Lonely Woman', 'Infant Eyes',
	]
	let open = $state(false)
	let expanded = $state(false)
	let picked = $state('Nothing picked yet.')

	function pick(song: string) {
		picked = `Playing “${song}”.`
		open = false
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" onclick={() => (open = true)}>Open the drawer</Button>
	</div>
	<p class="readout">{picked}</p>
	<p class="caption">Drag the handle or the header down to close it, or up to expand it. Esc, Done or a click on the scrim closes it too.</p>
</div>

<Drawer.Root bind:open>
	<Drawer.Content bind:expanded showCloseButton={false}>
		<Drawer.Header>
			<Drawer.Title>Up next</Drawer.Title>
			<Drawer.Description>{SONGS.length} songs</Drawer.Description>
		</Drawer.Header>
		<Drawer.Body>
			<ul class="songs">
				{#each SONGS as song (song)}
					<li><Button variant="ghost" class="w-full justify-start" onclick={() => pick(song)}>{song}</Button></li>
				{/each}
			</ul>
		</Drawer.Body>
		<Drawer.Footer>
			<Button variant="ghost" onclick={() => (expanded = !expanded)}>{expanded ? 'Collapse' : 'Expand'}</Button>
			<Drawer.Close>
				{#snippet child({ props })}<Button {...props}>Done</Button>{/snippet}
			</Drawer.Close>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>

<style>
	.readout {
		margin: 0;
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.songs {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
