/**
 * The icons a demo's icon picker offers. They come from the site's own copy of Lucide (its own
 * chunk, loaded when the picker first shows), so searching doesn't depend on a third-party API.
 */
import { emoji, lucideIcons, recentIcons, setIconSources } from '@parasolui/ui/icon-value'

export const setDemoIcons = () =>
	setIconSources([
		recentIcons,
		lucideIcons(
			() => import('@iconify-json/lucide/icons.json'),
			() => import('@iconify-json/lucide/info.json'),
		),
		emoji(),
	])
