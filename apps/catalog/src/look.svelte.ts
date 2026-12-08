import { createLook } from '@parasolui/ui/look.svelte'
import { theme } from './theme.svelte'

/** The catalog's look (createLook): saved, applied at start, and capped to what the theme allows. */
export const look = createLook({ key: 'parasol-catalog:look', theme })
