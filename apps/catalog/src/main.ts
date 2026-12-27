import { mount } from 'svelte'
import './app.css'
import { theme } from './theme.svelte'
import { setSourceHost, setSources, vaultKeyStore } from '@parasolui/sources'
import { cleveland } from '@parasolui/sources/cleveland'
import { commons } from '@parasolui/sources/commons'
import { gradients } from '@parasolui/ui/picture'
import { emoji, iconifySearch, lucideIcons, recentIcons, setIconSources, tablerIcons } from '@parasolui/ui/icon-value'
import { look } from './look.svelte'
import { draftCount } from './draft-saved'
import { artworkIcons, pixelArtIcons } from './museum-icons'

// `#/solo/<entry id>` draws one example alone (Solo.svelte), `#/perf` the views at size for timing
// (Perf.svelte), `#/editor-bench` the page editor on a long page (EditorBench.svelte); every other
// address is the catalog.
const solo = () => location.hash.startsWith('#/solo/') || location.hash.startsWith('#/perf') || location.hash.startsWith('#/editor-bench')
const started = solo()
addEventListener('hashchange', () => solo() !== started && location.reload())

theme.apply()
// The catalog's sources, for every part that searches: the kit's own gradients first, then the
// web's. Cleveland asks through the dev server's relay (scripts/relay.mjs); a source's key, once
// added in the picker, is kept in this browser's key vault.
setSourceHost({
	keys: vaultKeyStore(),
	relay: (req) => fetch('/__catalog/relay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), credentials: 'same-origin' }),
})
setSources([gradients, commons, cleveland])
// The icon picker's sources: Lucide from the catalog's own copy (its own chunk, loaded when the
// picker first shows it), Tabler and every Iconify set from Iconify's API, the kit's emoji, then the catalog's
// own artworks (thumbnails and pixel art, src/museum-icons.ts), set here so `isPixelArt` knows the pixel art.
setIconSources([recentIcons, lucideIcons(
		() => import('@iconify-json/lucide/icons.json'),
		() => import('@iconify-json/lucide/info.json'),
	), tablerIcons(), iconifySearch(), emoji(), artworkIcons, pixelArtIcons])
look.apply()
async function start() {
	// A draft of token edits is previewed over the whole window, so it's in place before the window
	// draws; without one, the draft loads when it's shown.
	if (draftCount()) await import('./draft.svelte')
	const { default: Root } = !started
		? await import('./App.svelte')
		: location.hash.startsWith('#/editor-bench')
			? await import('./EditorBench.svelte')
			: location.hash.startsWith('#/perf') ? await import('./Perf.svelte') : await import('./Solo.svelte')
	mount(Root, { target: document.getElementById('app')! })
}
// Never awaited here: in a build, those chunks import from this file's own, which isn't finished while
// it waits at its top level. Each would wait for the other, and nothing would draw.
void start()
