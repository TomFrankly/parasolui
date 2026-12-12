import type { MemoryRow } from '@parasolui/views'
import type { Embeds, Playback } from '@parasolui/editor'
import type { Collection } from './schema'

/** A row's page, as the editor's JSON. */
export type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string }
/** Text as a paragraph, each line break in it a hard break: the editor's schema has no newlines in text (one left there is folded into a space on the first keystroke in the block). */
export const para = (text: unknown): Node[] => (typeof text === 'string' && text.trim() ? [{ type: 'paragraph', content: lines(text) }] : [])
const lines = (text: string): Node[] =>
	text.split(/\r\n?|\n/).flatMap((line, i) => [...(i ? [{ type: 'hard_break' }] : []), ...(line ? [{ type: 'text', text: line }] : [])])

export const LOADING_TEXT = 'Loading the full text…'
const LOADING_PAGE = 'Loading this page’s text…'
export const heading = (text: string): Node => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] })
/** Text with blank lines between its paragraphs, as paragraphs (a video's description, an artwork's exhibition history). */
const paras = (text: unknown): Node[] => (typeof text === 'string' ? text.split(/(?:\r?\n[ \t]*){2,}/).flatMap(para) : [])

/** What a row's page says while what it links to hasn't loaded: a place's earthquakes load with their page, not with the place. */
export type PageState = {
	/** Its page text is still on its way (bench v2 keeps it out of the rows). */
	textPending?: boolean
	/** Its page text couldn't be fetched. */
	textFailed?: string
	/** The earthquakes aren't in yet: loading now, not asked for, or failed to load. */
	quakes?: 'loading' | 'not loaded' | 'failed'
	/** Collections (their keys) that failed to load, whose links to this row it can't list. */
	unloaded?: string[]
	/** For a preview (PageSource.previewBody): no line saying a book's full text is loading, as a preview never loads it. */
	preview?: boolean
}

/** Where a failed load is tried again (App's bar). */
const TRY_AGAIN = 'Choose Try again in the bar above to load them.'

export function bodyOf(c: Collection, v: (field: string) => unknown, state: PageState = {}): Node | null {
	const blocks: Node[] = []
	const name = String(v('name') ?? '')
	if (c.key === 'videos') {
		const yt = v('youtubeId')
		const file = v('video') as { src?: string; poster?: string } | null
		if (typeof yt === 'string' && yt) blocks.push({ type: 'embed', attrs: { href: `https://www.youtube.com/watch?v=${yt}`, title: name } })
		else if (file?.src) blocks.push({ type: 'video', attrs: { src: file.src, poster: file.poster ?? null, title: name } })
	}
	const quakes = v('earthquakeCount')
	if (c.key === 'places' && state.quakes && typeof quakes === 'number' && quakes > 0) {
		const n = quakes.toLocaleString()
		const says = {
			loading: `Loading this place’s ${n} earthquakes…`,
			'not loaded': `This place has ${n} earthquakes. Earthquakes lists them once they have loaded: open the Earthquakes section to load them.`,
			failed: `This place has ${n} earthquakes, but they couldn’t be loaded. ${TRY_AGAIN}`,
		}
		blocks.push(...para(says[state.quakes]))
	}
	if (state.unloaded?.length) blocks.push(...para(`Couldn’t load ${state.unloaded.join(', ')}, so this page doesn’t list its links from them. ${TRY_AGAIN}`))
	if (state.textPending) blocks.push(...para(LOADING_PAGE))
	else if (state.textFailed) blocks.push(...para(`Couldn’t load this page’s text (${state.textFailed}). Open the page again to try again.`))
	if (c.about) blocks.push(...paras(v(c.about)))
	for (const s of c.sections ?? []) {
		const body = paras(v(s.field))
		if (body.length) blocks.push(heading(s.heading), ...body)
	}
	if (c.key === 'books' && !state.preview && (v('text') as { src?: string } | null)?.src) blocks.push(...para(LOADING_TEXT))
	return blocks.length ? { type: 'doc', content: [...blocks, { type: 'paragraph' }] } : null
}

/** A YouTube link's video id. */
export const youtubeId = (href: string) => /(?:v=|youtu\.be\/|embed\/)([\w-]{11})/.exec(href)?.[1] ?? null

/** Each YouTube video's still (its thumbnail), by its id, from the videos' rows: a video page's card shows it. */
export function videoStills(rows: readonly MemoryRow[], into = new Map<string, string>()): Map<string, string> {
	for (const r of rows) {
		const yt = r.values.youtubeId
		const src = (r.values.thumbnail as { src?: string } | null)?.src
		if (typeof yt === 'string' && src) into.set(yt, src)
	}
	return into
}

/** A video page's card (the editor's `Embeds.card`): its still and who serves it. The player loads only when it's played. */
export const videoCard =
	(stills: ReadonlyMap<string, string>): NonNullable<Embeds['card']> =>
	(href) => {
		const id = youtubeId(href)
		return id ? { poster: stills.get(id) ?? null, provider: 'YouTube' } : null
	}

/** A YouTube video's player, on youtube-nocookie.com (no cookies until it's played), as the editor's own players are. */
export const youtubePlayer = (href: string): string | null => {
	const id = youtubeId(href)
	return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
}

/** How video pages play: paused once scrolled far away, and back to their card after a minute there. */
export const PLAYBACK: Playback = { pauseOffscreen: true, unloadEmbedsAfter: 60_000 }
