/**
 * This app's icons, registered with Iconify so ParasolIcon draws them offline (the kit's
 * `#app-icons`, pointed here by parasol({ icons }) in vite.config.ts): the kit's base set, plus the
 * Lucide icons the collections, the shell, the data views and page mentions draw.
 */
import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'
import { icons as lucide } from '@iconify-json/lucide'
import { VIEW_ICONS } from '@parasolui/views/icons'
import { MENTION_ICONS } from '@parasolui/editor'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)

/** The collections' icons (src/lib/schema.ts), the shell's, and the views' and mentions'. */
const EXTRA = [
	...VIEW_ICONS,
	...MENTION_ICONS,
	'command',
	'panel-left',
	'monitor',
	'database',
	'frame',
	'book-open',
	'activity',
	'youtube',
	'tv',
	'list-video',
	'list-ordered',
	'film',
	'feather',
	'brush',
	'users',
	'id-card',
	'map-pin',
	'palette',
	'tag',
	'hourglass',
	'triangle-alert',
] as const
for (const name of EXTRA) {
	// A renamed icon is an alias of its new name's data (`triangle-alert`).
	const data = lucide.icons[name] ?? lucide.icons[lucide.aliases?.[name]?.parent ?? '']
	if (data) addIcon(`lucide:${name}`, { ...data, width: lucide.width ?? 24, height: lucide.height ?? 24 })
}

export type AppIconName = keyof typeof icons | `lucide:${(typeof EXTRA)[number]}`

declare global {
	// The kit's IconName props take only these.
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames extends Record<AppIconName, true> {}
}
