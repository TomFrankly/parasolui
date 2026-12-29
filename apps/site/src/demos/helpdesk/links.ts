import { webHref } from '@parasolui/ui/value'

/** A run of a message's text, with the address it links to when it is one. */
export type TextPart = { text: string; href?: string }

/** A message's plain text with its web addresses (http and https only) as links. Punctuation after an address, and a bracket closed around it, stay text. */
export function linked(text: string): TextPart[] {
	const parts: TextPart[] = []
	let at = 0
	for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
		let url = m[0].replace(/[.,;:!?'”’]+$/, '')
		while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,;:!?'”’]+$/, '')
		const href = webHref(url)
		if (!href) continue
		if (m.index > at) parts.push({ text: text.slice(at, m.index) })
		parts.push({ text: url, href })
		at = m.index + url.length
	}
	if (at < text.length) parts.push({ text: text.slice(at) })
	return parts
}
