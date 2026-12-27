/**
 * Paper mode's desk for the demo: the kit's own painting, Coastal Scene with Criccieth Castle
 * (README.md credits it), when no picture was picked. Nothing loads until Paper mode turns on: the
 * kit's setPaper loads it then, and PageShell draws the desk only in Paper mode.
 */
import { paperBackground } from '@parasolui/ui/paper'
import { setPaper, writingModes, writingSetting } from '@parasolui/ui/writing'
import { store } from './store.svelte'

// workaround: the kit exports no constant for a built-in background's id.
/** The kit's painting, by its id in the Paintings group. */
const DESK = 'painting-criccieth-castle'

/** The painting is the desk, unless a picture was picked. */
export function pickDesk() {
	if (writingSetting.paper.image === null && paperBackground(DESK)) writingSetting.paper.image = DESK
}

/** Paper mode on or off for a note, kept on the note: one can ship in Paper mode (the welcome note does). */
export async function paperMode(id: string, on: boolean): Promise<void> {
	if (on) pickDesk()
	await setPaper(id, on)
	// Turned back while the picture loaded: the later choice stands.
	if (writingModes.on(id, 'paper') === on) store.mark(id, { paper: on })
}
