/**
 * The draft's edits as kept on this device, without the rest of the draft (draft.svelte.ts), which
 * reads the whole token list. The sidebar counts them at start; the draft loads when it's shown, or
 * before the window draws when there are edits to preview (main.ts).
 */
import { persisted } from '@parasolui/ui/persisted.svelte'

export type Edit = { path: string; file: string; value: string }

export const savedDraft = persisted<{ edits: Record<string, Edit> }>('parasol-catalog:draft', { edits: {} })
/** How many edits the draft has. */
export const draftCount = () => Object.keys(savedDraft.current.edits).length
