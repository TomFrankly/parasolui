import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'
import extra from './data/lucide-extra.json'
import type { EXTRA } from './app-icon-names'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)
// A copy of just these: the whole Lucide set is 730 KB.
for (const [name, data] of Object.entries(extra.icons)) addIcon(`lucide:${name}`, { ...data, width: extra.width, height: extra.height })

export type AppIconName = keyof typeof icons | `lucide:${(typeof EXTRA)[number]}`

declare global {
	// The kit's IconName props take only these.
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames extends Record<AppIconName, true> {}
}
