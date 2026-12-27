import type { SettingsPage } from '@parasolui/ui/desktop'

/** Settings' pages: the dialog's list, and the command bar's "Appearance settings" (settingsActions in App.svelte). */
export const SETTINGS_PAGES: SettingsPage[] = [{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette', keywords: ['Theme', 'Dark mode', 'Light mode', 'Look', 'Layout'] }]
