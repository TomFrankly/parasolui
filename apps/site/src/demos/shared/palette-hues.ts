/**
 * The demos' command palettes color each command's icon tile by its group (CommandPalette's `hues`):
 * going somewhere one hue, acting on a row or conversation another, changing
 * the view (sort, group, its own keys) a third, the app's own commands a fourth. The palette draws
 * the colors from the hue tokens (`--parasol-hue-<hue>-text` on `--parasol-hue-<hue>-tint`).
 *
 *   <CommandPalette {actions} hues={paletteHue} />
 */
import type { Hue } from '@parasolui/tokens/hues'

/** The palette group names the demos use, by kind. */
const KINDS: Record<string, Hue> = {
	// Going somewhere
	'Go to': 'blue',
	// The Database demo's saved views, under their database's name
	Artworks: 'blue',
	Artists: 'blue',
	// Acting on what's open or selected
	Rows: 'green',
	Conversation: 'green',
	Note: 'green',
	Notes: 'green',
	Folders: 'blue',
	Tags: 'blue',
	// Changing what the view shows
	Sort: 'violet',
	Group: 'violet',
	View: 'violet',
	List: 'violet',
	Tabs: 'violet',
	Writing: 'violet',
	// The app itself
	App: 'amber',
}

/** A palette group's hue; a group not listed keeps the plain icon. */
export function paletteHue(group: string): Hue | undefined {
	return KINDS[group]
}
