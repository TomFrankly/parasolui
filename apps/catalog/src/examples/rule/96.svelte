<!--
  Rule 96: a card in a gallery and the page it opens. Don't: the card's picture opens the
  lightbox, so a double-click on it never reaches the card and its page never opens. Do: a
  double-click anywhere on the card, picture included, opens its page; there the header picture is
  the thing itself, and a double-click opens it large.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { lightbox } from '@parasolui/ui/lightbox'
	import { RecordCard } from '@parasolui/ui/record-card'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { art } from '@parasolui/views/sample/art'
	import Compare from '../../example/Compare.svelte'

	const PIC = art('Mocha', 480, 320)
	/** Which side's card has its page open. */
	let opened = $state({ dont: false, ok: false })
</script>

{#snippet side(key: 'dont' | 'ok')}
	{@const id = key === 'dont' ? 'rule96-dont' : 'rule96'}
	{#if opened[key]}
		<div class="page w-52 max-w-full" data-testid="{id}-page">
			<Button size="icon-sm" variant="ghost" aria-label="Back to the gallery" onclick={() => (opened[key] = false)} {@attach shellTooltip('Back to the gallery')}><ParasolIcon name="lucide:arrow-left" /></Button>
			<img class="hero" src={PIC} alt="Mocha" draggable="false" data-testid="{id}-hero" {@attach lightbox()} />
			<span class="font-medium">Mocha</span>
		</div>
	{:else}
		<div role="grid" aria-label="Mugs"><div role="row">
			<RecordCard title="Mocha" role="gridcell" tabindex={0} class="parasol-focus w-40" ondblclick={() => (opened[key] = true)} onkeydown={(e) => e.key === 'Enter' && (opened[key] = true)} data-testid="{id}-card">
				{#snippet cover()}
					<img class="pic" src={PIC} alt="" draggable="false" {@attach key === 'dont' ? lightbox() : undefined} />
				{/snippet}
				<span class="text-label text-muted-foreground">Stoneware</span>
			</RecordCard>
		</div></div>
	{/if}
{/snippet}

<Compare dontNote="The card’s image opens large: a double-click on it never reaches the card, so its page doesn’t open." okNote="A double-click on the card, image included, opens its page. There the header image is the thing itself: double-click it to open it large.">
	{#snippet dont()}{@render side('dont')}{/snippet}
	{#snippet ok()}{@render side('ok')}{/snippet}
</Compare>

<style>
	.pic {
		display: block;
		width: 100%;
		aspect-ratio: 3 / 2;
		object-fit: cover;
	}
	.page {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
	}
	.hero {
		width: 100%;
		aspect-ratio: 3 / 1;
		object-fit: cover;
		border-radius: var(--parasol-radius-8);
	}
</style>
