/**
 * The landing page's icons, registered with Iconify so ParasolIcon draws them with the page
 * (the kit's `#app-icons`, pointed here by parasol({ icons }) in vite.config.ts). Without them
 * every icon is fetched from Iconify's API the first time it's drawn, and shows late.
 */
import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'
import extra from './data/lucide-extra.json'
import type { EXTRA } from './app-icon-names'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)
// A copy of just these: the whole Lucide set is 730 KB.
for (const [name, data] of Object.entries(extra.icons)) addIcon(`lucide:${name}`, { ...data, width: extra.width, height: extra.height })

export type SiteIconName = keyof typeof icons | `lucide:${(typeof EXTRA)[number]}`
