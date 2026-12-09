/**
 * A row's page's editor (ProseMirror and the rest of @parasolui/editor), in its own chunk. ViewHost
 * loads it once a view that opens its own pages is drawn, so the first page opened is drawn whole
 * from its first frame, and an app with no such view never loads it.
 */
import type PageEditor from '@parasolui/editor/PageEditor.svelte'
import { lazy } from '../parts/lazy.svelte'

export const pageEditor = lazy<typeof PageEditor>(() => import('@parasolui/editor/PageEditor.svelte').then((m) => m.default), "The page's editor")
