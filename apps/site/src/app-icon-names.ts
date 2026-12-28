import { VIEW_ICONS } from '@parasolui/views/icons'
import { MENTION_ICONS } from '@parasolui/editor'

/**
 * The Lucide icons the landing page and its demos draw that the kit's base set doesn't have.
 * app-icons.test.ts writes data/lucide-extra.json from them, and fails on an icon name in the
 * page's code that neither this list nor the base set has.
 */
export const EXTRA = [
	...VIEW_ICONS,
	...MENTION_ICONS,
	'bookmark-check',
	'bookmark-x',
	'brain',
	'brush',
	'calendar-days',
	'flag',
	'folders',
	'gallery-vertical',
	'hourglass',
	'images',
	'inbox',
	'landmark',
	'panels-top-left',
	'receipt',
	'square-pen',
] as const
