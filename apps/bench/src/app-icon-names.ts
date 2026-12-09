import { VIEW_ICONS } from '@parasolui/views/icons'
import { MENTION_ICONS } from '@parasolui/editor'

/** The Lucide icons the bench draws that the kit's base set doesn't have; app-icons.test.ts writes data/lucide-extra.json from them. */
export const EXTRA = [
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
