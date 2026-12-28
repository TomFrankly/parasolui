/**
 * What every demo's sidebar foot opens (SidebarFoot.svelte): Settings (DemoSettings.svelte) and the
 * Theme menu with its look Options, and the commands that open them from the palette and by their
 * keys. A demo makes one, passes it to both parts and registers `actions()` in its registry.
 *
 *   const chrome = new DemoChrome(SETTINGS_PAGES)
 *   actions.register(...chrome.actions(() => (paletteAt = 'theme.set')))
 */
import type { Action } from '@parasolui/ui/actions'
import { settingsActions, type SettingsPage } from '@parasolui/ui/desktop'
import { themeAction } from '@parasolui/ui/theme'
import type { ThemePickerPage } from '@parasolui/ui/theme-picker'
import { theme } from './appearance.svelte'

/** Every demo's sidebar starts this wide, so switching demos leaves the panes where they were. */
export const SIDEBAR = 220

/** Settings › Appearance: the theme and the look, the page every demo's Settings ends with. */
export const APPEARANCE_PAGE: SettingsPage = {
	id: 'appearance',
	label: 'Appearance',
	icon: 'lucide:palette',
	keywords: ['Theme', 'Dark mode', 'Light mode', 'System', 'Look', 'Layout', 'Floating', 'Inset', 'Islands', 'Backdrop', 'Glass'],
}

export class DemoChrome {
	/** Settings' pages: the demo's own, then Appearance. */
	readonly pages: SettingsPage[]
	settingsOpen = $state(false)
	settingsPage = $state<string | null>(null)
	themeOpen = $state(false)
	themePage = $state<ThemePickerPage>('themes')

	constructor(own: SettingsPage[] = []) {
		this.pages = [...own, APPEARANCE_PAGE]
	}

	/** Opens Settings, on a page when given; on its one page when it has only Appearance. */
	openSettings(page?: string) {
		if (page) this.settingsPage = page
		else if (this.pages.length === 1) this.settingsPage = this.pages[0].id
		this.settingsOpen = true
	}

	/** Closes Settings and opens the Theme menu on its look, beside the demo, so each change shows as it's made. */
	customizeLook() {
		this.settingsOpen = false
		this.themePage = 'look'
		this.themeOpen = true
	}

	/** The theme, Settings and each Settings page, for the demo's registry. `themes` opens the palette on the theme's page. */
	actions(themes: () => void): Action[] {
		return [
			themeAction(theme, themes),
			{ id: 'app.settings', label: 'Settings', group: 'App', icon: 'lucide:settings', keys: ['Mod+,'], inFields: true, run: () => this.openSettings() },
			...settingsActions(this.pages, (id) => this.openSettings(id)),
		]
	}
}
