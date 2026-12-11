/**
 * The bench's Settings: which writing modes its row pages show, and rebound shortcuts, kept in this
 * browser. The dialog itself (Settings.svelte) loads the first time it's opened or pointed at, so
 * the first load doesn't carry it.
 */
import { persisted } from '@parasolui/ui/persisted'
import type { KeyOverrides } from '@parasolui/ui/actions'
import type { SettingsPage } from '@parasolui/ui/desktop'
import { lazy } from '@parasolui/views'

export type WritingModes = { paper: boolean; hemingway: boolean; focus: boolean }

const plain = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)

/** Paper, Hemingway and Focus Mode on every row's page. Off until turned on in Settings › Writing. */
export const modes = persisted<WritingModes>('parasol-bench:writing-modes', { paper: false, hemingway: false, focus: false }, plain)

/** Shortcuts rebound in Settings › Keyboard shortcuts: only what was changed. */
export const shortcuts = persisted<KeyOverrides>('parasol-bench:shortcuts', {}, { store: 'changes', sync: true })

export const SETTINGS_PAGES: SettingsPage[] = [
	{ id: 'writing', label: 'Writing', icon: 'lucide:pen-line', keywords: ['Paper Mode', 'Hemingway Mode', 'Focus Mode', 'Paper', 'Hemingway', 'Focus', 'Pages'] },
	{ id: 'shortcuts', label: 'Keyboard shortcuts', icon: 'lucide:keyboard', keywords: ['Shortcuts', 'Keys', 'Hotkeys', 'Rebind', 'Record', 'Conflicts', 'Mac', 'Windows', 'Reset'] },
]

/** The kit's writing code (Hemingway's options, Focus's exit button), fetched once a mode that needs it is on. */
export const writingKit = lazy(() => import('@parasolui/ui/writing'), 'Writing modes')

/** The Settings dialog's code, fetched on first open or when its sidebar row is pointed at. */
export const settingsCode = lazy(() => import('./Settings.svelte'), 'Settings', { pick: (m) => m.default })
