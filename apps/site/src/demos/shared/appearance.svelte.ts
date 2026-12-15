/**
 * The demos' theme and look, for each demo's Theme menu (and Settings › Appearance).
 *
 * - The theme is the site's one theme state (notes/theme.svelte.ts): it goes on <html>, so the
 *   landing page around a demo follows a pick made in it, and it's remembered.
 * - The look (layout, tones, backdrop, panels, grain) is one for every demo, so it stays as the
 *   visitor switches between them, and it's remembered under its own key (only what differs from
 *   the kit's default look). It goes on the demo's own box (`lookRoot`, a look root), never on
 *   <html>: the landing page keeps its own.
 *
 * Only one demo is on screen at a time (DemoFrame), so the look has one box to paint.
 */
import { applyLook, LookState } from '@parasolui/ui/look'
import { theme } from '../notes/theme.svelte'

export { theme }

/** The box the look goes on: the demo on screen. */
const at = $state<{ root: HTMLElement | null }>({ root: null })

/** The kit's look state, put on the demo's box instead of <html>. */
class DemoLook extends LookState {
	override apply() {
		if (at.root) applyLook(this.shown, at.root, this.theme)
	}
}

export const look = new DemoLook({ key: 'parasolui-site:demo-look', store: 'changes', theme })

// The look follows its box: the state's own effect paints it as the settings change; this paints a
// newly mounted demo.
$effect.root(() => {
	$effect(() => {
		if (at.root) look.apply()
	})
})

/** An attachment for a demo's root element: the look goes on it while it's mounted. */
export function lookRoot(node: HTMLElement): () => void {
	at.root = node
	return () => {
		if (at.root === node) at.root = null
	}
}
