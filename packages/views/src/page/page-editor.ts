/**
 * A row's page's editor (ProseMirror and the rest of @parasolui/editor), in its own chunk. ViewHost
 * starts loading it once a view that opens its own pages is drawn, rather than at the first page,
 * and an app with no such view never loads it. A page opened before it's in gets its text late.
 */
import type PageEditor from '@parasolui/editor/PageEditor.svelte'
import { lazy } from '../parts/lazy.svelte'

export const pageEditor = lazy<typeof PageEditor>(() => import('@parasolui/editor/PageEditor.svelte').then((m) => m.default), "The page's editor")
