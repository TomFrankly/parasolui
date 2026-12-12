/** Types for design-pages.mjs: the Design section's generated pages. */
export type Family = { id: string; slug: string; title: string }
export type CatalogEntry = { id: string; kind: string; name: string; number?: number; theme?: string; group?: string; [field: string]: unknown }
export type TokenEntry = { id: string; name: string; family: string; group: string; [field: string]: unknown }
export const FAMILIES: Family[]
export const DESIGN_PAGES: Record<string, { title: string; summary: string; from: string }>
export function familyPage(family: Family): string
export function entriesOf(kind: string): CatalogEntry[]
export function tokenEntries(): TokenEntry[]
export function rebase(md: string, fromFile: string, toFile: string): string
export function ruleAnchor(number: number | undefined, name: string): string
export function designBody(id: string): string | null
