/**
 * The catalog's icons, registered with Iconify so ParasolIcon draws them offline (the kit's
 * `#app-icons`, pointed here by parasol({ icons }) in vite.config.ts). It takes the kit's whole
 * base set, since it shows every theme's icon; an app of your own would list just its own.
 */
import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'
import extra from './data/lucide-extra.json'
import type { EXTRA } from './app-icon-names'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)

// The Lucide icons the data views and the catalog's pages draw that the base set doesn't have
// (app-icon-names.ts), from a copy of just those: the whole Lucide set is 730 KB.
for (const [name, data] of Object.entries(extra.icons)) addIcon(`lucide:${name}`, { ...data, width: extra.width, height: extra.height })

export type CatalogIconName = keyof typeof icons | `lucide:${(typeof EXTRA)[number]}`

declare global {
	// The kit's IconName props take only these.
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames extends Record<CatalogIconName, true> {}
}
