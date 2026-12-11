/**
 * The page being edited, for the directive views: PageEditor mounts them outside the app's
 * component tree, so they read it here rather than from a prop or a context.
 */
import type { DocsPage } from 'virtual:docs'

export const editing = $state<{ page: DocsPage | null }>({ page: null })
