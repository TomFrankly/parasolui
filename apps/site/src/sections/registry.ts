/**
 * The landing page's live sections: section id → its component's loader. Each lives in
 * `./<id>/Section.svelte` (default export, no required props, fills its box). A glob, not a list of
 * imports, so a section whose folder doesn't exist yet is simply missing and its box keeps its
 * placeholder.
 */
import type { Component } from 'svelte'

export const SECTION_IDS = ['data-views', 'editor', 'shell', 'command', 'formula', 'icons'] as const
export type SectionId = (typeof SECTION_IDS)[number]

const files = import.meta.glob<{ default: Component }>('./*/Section.svelte')

export const SECTIONS: Partial<Record<SectionId, () => Promise<Component>>> = Object.fromEntries(
	SECTION_IDS.filter((id) => `./${id}/Section.svelte` in files).map((id) => [id, async () => (await files[`./${id}/Section.svelte`]()).default]),
)
