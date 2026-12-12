/** The docs, read from the repo's docs/ folder by the Vite plugin (scripts/docs-plugin.mjs). */
declare module 'virtual:docs' {
	export type DocsStatus = 'ready' | 'draft' | 'stub'
	export type DocsMeta = { title: string; summary?: string; parts?: string[]; code?: string[]; status: DocsStatus }
	/** What a `::file[path#region]` shows. */
	export type DocsFile = { path: string; region: string | null; lang: string; code: string }
	/** A component's prop as the generated data has it (apps/docs/scripts/props.mjs). */
	export type DocsProp = { name: string; kind: 'prop' | 'event' | 'snippet'; type: string; required: boolean; default?: string; bindable?: boolean; deprecated?: string; description: string }
	/** What a `::props[Name]` shows: its tables (`kind` null when events and snippets are rows), and the types it also takes the props of. */
	export type DocsProps = { label: string; data: string; source: string; tables: { kind: 'prop' | 'event' | 'snippet' | null; title: string | null; rows: DocsProp[] }[]; extends: string[] }
	export type DocsPage = {
		id: string
		/** Its file from the repo's root (`docs/start/introduction.md`); null for a generated page. */
		file: string | null
		/** The repo file a generated page is built from. */
		generated: string | null
		meta: DocsMeta
		/** The Markdown after the front matter: what the editor opens and saves. */
		body: string
		/** The file's line the body starts on (1-based). */
		bodyLine: number
		/** The body as last read from disk, for a save to say what it changed. */
		hash: string
		files: Record<string, DocsFile>
		examples: Record<string, { file: string; code: string }>
		props: Record<string, DocsProps>
		/** Each link written in the body → where it goes. */
		links: Record<string, string>
		/** The page as Markdown that stands alone (Copy page, `<page>.md`). */
		markdown: string
		/** Problems with its directives, for the dev server to show. */
		errors: { line: number; message: string }[]
	}
	export type NavPage = { id: string; title: string; summary: string; status: DocsStatus; href: string }
	/** A group of pages in the nav, which folds them (nav.json's `{ "group", "pages" }`). */
	export type NavGroup = { group: string; items: NavItem[] }
	export type NavItem = NavPage | NavGroup
	/** Each section's pages in order (`pages`), and as the nav draws them, with groups (`items`). */
	export const nav: { sections: { title: string; items: NavItem[]; pages: NavPage[] }[] }
	export const pages: Record<string, () => Promise<{ default: DocsPage }>>
	/** The catalog examples the pages embed, by file. */
	export const examples: Record<string, () => Promise<{ default: import('svelte').Component }>>
	export const site: { base: string; repoUrl: string; catalogUrl: string | null; homeUrl: string; demoUrl: string }
}
