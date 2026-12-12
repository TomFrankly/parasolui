/** The prerender's side of the header (vite.config.ts, `siteHeader`): SiteTop drawn as HTML for main.ts to hydrate. */
import { render } from 'svelte/server'
import SiteTop, { type SiteTopProps } from './SiteTop.svelte'

export const renderTop = (props: SiteTopProps): string => render(SiteTop, { props }).body
