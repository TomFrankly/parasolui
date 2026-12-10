/**
 * Paper mode's desk for the demo: the kit's own painting, Coastal Scene with Criccieth Castle
 * (README.md credits it), when no picture was picked. Nothing loads until Paper mode turns on: the
 * kit's setPaper loads it then, and PageShell draws the desk only in Paper mode.
 */
import { paperBackground } from '@parasolui/ui/paper'
import { setPaper, writingSetting } from '@parasolui/ui/writing'

// workaround: the kit exports no constant for a built-in background's id.
/** The kit's painting, by its id in the Paintings group. */
const DESK = 'painting-criccieth-castle'

/** Paper mode on or off for a note: on, the painting is the desk unless a picture was picked. */
export function paperMode(id: string, on: boolean): Promise<void> {
	if (on && writingSetting.paper.image === null && paperBackground(DESK)) writingSetting.paper.image = DESK
	return setPaper(id, on)
}
