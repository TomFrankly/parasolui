/**
 * Parts for Parasol UI's own website. The landing page (apps/site) and the docs (apps/docs) share
 * this header, so the two read as one site. Each part has its own file, so an app takes only what
 * it imports.
 */
export { default as SiteHeader } from './SiteHeader.svelte'
export { default as SiteHeaderButton } from './SiteHeaderButton.svelte'
export { default as AudienceSwitch, type Audience } from './AudienceSwitch.svelte'
export type { SiteLink } from './types'
export type { SiteIconName } from './icons'
