/**
 * A row's page's editor (ProseMirror and the rest of @parasolui/editor), loaded when the first page
 * opens, so a view that never opens one doesn't carry it. ItemPage draws it once it's in; ViewHost
 * starts it as a row opens, and a row that grows into its page (open-morph) waits for it, briefly.
 */
import type PageEditor from '@parasolui/editor/PageEditor.svelte'
import { lazy } from '../parts/lazy.svelte'

export const pageEditor = lazy<typeof PageEditor>(() => import('@parasolui/editor/PageEditor.svelte').then((m) => m.default), "The page's editor")
