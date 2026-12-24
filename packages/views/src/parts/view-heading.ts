/** The app's heading for a view (ViewHost `heading`), for the layout that draws it at the top of what it scrolls. */
import { getContext, setContext, type Snippet } from 'svelte'

const KEY = Symbol('view-heading')
export type ViewHeading = () => Snippet | undefined
export const setViewHeading = (heading: ViewHeading) => setContext(KEY, heading)
export const viewHeading = () => getContext<ViewHeading | undefined>(KEY)
