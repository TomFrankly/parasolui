/** Types for docs-source.mjs, the plain-Node reader of the repo's docs/ folder. */
export type Status = 'ready' | 'draft' | 'stub'
export type Meta = { title?: string; summary?: string; parts?: string[]; code?: string[]; status?: Status; [field: string]: unknown }
export type Nav = { sections: { title: string; pages: string[] }[] }
export type Page = { id: string; file: string | null; head: string; meta: Meta; body: string; generated?: string; extension?: string | null }
export type Directive = { name: string; label: string; attributes: string | null; line: number }
export type FileRegion = { path: string; region: string | null; lang: string; code: string }
export type Link = { href: string; image: boolean; line: number }
export type Resolved = { href: string; target: string | null; page: string | null; anchor?: string | null }
export type ComponentGroup = { title: string; rows: { names: string[]; first: string; import: string; use: string }[] }

export const REPO: string
export const DOCS: string
export const REPO_URL: string
export const BASE: string
export const CATALOG_URL: string | null
export const HOME_URL: string
export const DEMO_URL: string
export const SITE_URL: string
export const FIELDS: string[]
export const STATUSES: Status[]
export const GENERATED: Record<string, { title: string; summary: string; from: string }>
export const DIRECTIVE_LINE: RegExp
export const COMPONENTS_FILE: string
export const PROPS_DIR: string
export const SPLIT_KINDS: boolean
export type Prop = { name: string; kind: 'prop' | 'event' | 'snippet'; type: string; required: boolean; default?: string; bindable?: boolean; deprecated?: string; description: string }
export type Props = { label: string; data: string; source: string; tables: { kind: 'prop' | 'event' | 'snippet' | null; title: string | null; rows: Prop[] }[]; extends: string[] }
export type ComponentPage = { id: string; title: string; group: string; use: string; rows: ComponentGroup['rows']; helpers: ComponentGroup['rows']; components: { name: string; entry: string; file: string }[] }
export function generatedOf(id: string): { title: string; summary: string; from: string } | null
export function componentPages(): { groups: { title: string; pages: ComponentPage[] }[]; byId: Map<string, ComponentPage>; byRow: Map<string, ComponentPage>; errors: string[] }
export function rowKey(row: ComponentGroup['rows'][number]): string
export function kebab(name: string): string
export function propsOf(label: string): Props
export function propsMarkdown(props: Props): string

export function parseMeta(raw: string): Meta
export function splitPage(text: string): { head: string; meta: Meta; body: string }
export function readNav(): Nav
export function navIds(nav?: Nav): { id: string; section: string }[]
export function pageFile(id: string): string
export function readPage(id: string, options?: { dev?: boolean }): Page | null
export function shown(page: { meta: Meta }, dev: boolean): boolean
export function pageHref(id: string, nav?: Nav, base?: string): string
export function directivesOf(body: string): Directive[]
export function fileRegion(label: string): FileRegion
export function exampleFile(label: string): string | null
export function resolveDirectives(body: string): {
	files: Record<string, FileRegion>
	examples: Record<string, { file: string; code: string }>
	props: Record<string, Props>
	errors: { line: number; message: string }[]
}
export function standalone(page: Page): string
export function linksOf(body: string): Link[]
export function resolveLink(href: string, fromFile: string, nav?: Nav, base?: string): Resolved
export function slug(text: string): string
export function anchorsOf(body: string): string[]
export function imageDir(id: string): string
export function imageSrc(id: string, name: string): string
export function imageUrl(src: string, base?: string): string
export function readComponents(): ComponentGroup[]
export function partPages(nav?: Nav): Map<string, string[]>
export function llmsTxt(options?: { dev?: boolean; site?: string; base?: string }): string
export function agentsIndex(options?: { dev?: boolean; site?: string; base?: string }): string
export function llmsFull(options?: { dev?: boolean }): string
export function exampleBlocker(file: string): string | null
