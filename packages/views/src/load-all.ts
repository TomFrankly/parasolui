/**
 * Loads the code the views fetch on first use: every layout, a row's page's editor, the rich text
 * field and the date panel. From then on each draws at once, so a test can render and look
 * straight away, and an app that wants everything up front can ask for it.
 */
import { loadLayouts } from './layouts'
import { pageEditor } from './page/page-editor'
import { datePanel, richField } from './parts/CellEditor.svelte'

export const loadAll = () => Promise.all([loadLayouts(), pageEditor.load(), richField.load(), datePanel.load()])
