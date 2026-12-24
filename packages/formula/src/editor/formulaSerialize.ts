/**
 * Formula documents and the formula input's ProseMirror doc.
 * Chips are `{{ref:<key>}}` in the source and inline atoms in the editor.
 */
import type { FormulaDocument, FormulaRef } from '../types'

import type { Node as PMNode } from 'prosemirror-model'
import { formulaSchema } from './formulaSchema'
import { isOptionRef } from './kit/option-ref'

export type FormulaSourceMap = {
	source: string
	refs: Record<string, FormulaRef>
	/** ProseMirror caret position before each source index, plus one past the end. */
	pmAt: number[]
}

function refFromAttrs(attrs: Record<string, unknown>): FormulaRef {
	const key = String(attrs.key || attrs.id || '')
	return {
		id: String(attrs.id || key),
		name: String(attrs.name || 'Missing'),
		group: attrs.group ? String(attrs.group) : undefined,
		source: attrs.source ? String(attrs.source) : undefined,
		plugin: attrs.plugin ? String(attrs.plugin) : undefined,
		basicDataEquivalentGroup: attrs.basicDataEquivalentGroup ?
			String(attrs.basicDataEquivalentGroup)
		:	undefined,
		icon: attrs.icon ? String(attrs.icon) : undefined,
		color: attrs.color ? String(attrs.color) : undefined,
	}
}

function refIsMissing(
	key: string,
	ref: FormulaRef | undefined,
	pageIds?: ReadonlySet<string>,
): boolean {
	if (!ref) return true;
	if (!pageIds) return false;
	// Options belong to the property, not the page.
	if (isOptionRef(ref)) return false;
	const id = ref.id || key;
	return !pageIds.has(id) && !pageIds.has(key);
}

export function attrsFromRef(
	key: string,
	ref: FormulaRef | undefined,
	pageIds?: ReadonlySet<string>,
) {
	if (!ref) {
		return {
			key,
			id: key,
			name: 'Missing',
			group: '',
			source: '',
			plugin: '',
			basicDataEquivalentGroup: '',
			icon: '',
			color: '',
			missing: true,
		}
	}
	return {
		key,
		id: ref.id || key,
		name: ref.name || ref.group || ref.source || 'Missing',
		group: ref.group || '',
		source: ref.source || '',
		plugin: ref.plugin || '',
		basicDataEquivalentGroup: ref.basicDataEquivalentGroup || '',
		icon: ref.icon || '',
		color: ref.color || '',
		missing: refIsMissing(key, ref, pageIds),
	}
}

/** A document never changes, and one key press asks for its source many times over. */
const maps = new WeakMap<PMNode, FormulaSourceMap>()

/** The source a document stands for, and where each character of it is. Shared: read it, don't change it. */
export function mapFormulaDoc(doc: PMNode): FormulaSourceMap {
	let map = maps.get(doc)
	if (!map) maps.set(doc, (map = readFormulaDoc(doc)))
	return map
}

function readFormulaDoc(doc: PMNode): FormulaSourceMap {
	let source = ''
	const refs: Record<string, FormulaRef> = {}
	const pmAt: number[] = []
	let at = 1
	let first = true
	doc.forEach((para, offset) => {
		if (!first) {
			pmAt.push(at)
			source += '\n'
			at = offset + 1
		}
		first = false
		para.forEach((child, childOffset) => {
			const pm = offset + 1 + childOffset
			if (child.type.name === 'formulaRef') {
				const key = String(child.attrs.key || '')
				const token = `{{ref:${key}}}`
				refs[key] = refFromAttrs(child.attrs)
				for (let i = 0; i < token.length; i++) pmAt.push(pm)
				source += token
				at = pm + child.nodeSize
			} else if (child.isText) {
				const text = child.text || ''
				for (let i = 0; i < text.length; i++) pmAt.push(pm + i)
				source += text
				at = pm + text.length
			}
		})
	})
	pmAt.push(at)
	return { source, refs, pmAt }
}

export function formulaDocumentFromDoc(doc: PMNode): FormulaDocument {
	// The refs go to the app, so they're its own.
	const refs: Record<string, FormulaRef> = {}
	doc.descendants((node) => {
		if (node.type.name === 'formulaRef') refs[String(node.attrs.key || '')] = refFromAttrs(node.attrs)
	})
	return { version: 1, source: mapFormulaDoc(doc).source, refs }
}

export function docFromFormula(
	formula: FormulaDocument,
	pageIds?: ReadonlySet<string>,
): PMNode {
	const lines = formula.source.split('\n')
	const paragraphs = lines.map((line) => {
		const content: PMNode[] = []
		const pattern = /\{\{ref:([^}]+)\}\}/g
		let last = 0
		let match: RegExpExecArray | null
		while ((match = pattern.exec(line))) {
			if (match.index > last) {
				content.push(formulaSchema.text(line.slice(last, match.index)))
			}
			const key = match[1]
			content.push(
				formulaSchema.nodes.formulaRef.create(
					attrsFromRef(key, formula.refs[key], pageIds),
				),
			)
			last = match.index + match[0].length
		}
		if (last < line.length) {
			content.push(formulaSchema.text(line.slice(last)))
		}
		return formulaSchema.nodes.paragraph.create(null, content)
	})
	return formulaSchema.nodes.doc.create(null, paragraphs)
}

export function sourceIndexFromPm(map: FormulaSourceMap, pm: number): number {
	const { pmAt } = map
	let low = 0
	let high = pmAt.length
	while (low < high) {
		const middle = (low + high) >> 1
		if (pmAt[middle] >= pm) high = middle
		else low = middle + 1
	}
	return low < pmAt.length ? low : map.source.length
}

export function pmFromSourceIndex(map: FormulaSourceMap, index: number): number {
	const at = Math.max(0, Math.min(index, map.source.length))
	return map.pmAt[at] ?? 1
}

/** ProseMirror ranges for a source span, skipping chips. */
export function pmRangesForSource(
	map: FormulaSourceMap,
	from: number,
	to: number,
): { from: number; to: number }[] {
	const ranges: { from: number; to: number }[] = []
	let i = Math.max(0, from)
	const end = Math.min(to, map.source.length)
	while (i < end) {
		const pm = map.pmAt[i]
		if (i + 1 < map.pmAt.length && map.pmAt[i + 1] === pm) {
			while (i < end && map.pmAt[i] === pm) i++
			continue
		}
		let j = i + 1
		while (j < end && map.pmAt[j] === pm + (j - i)) j++
		const pmTo = map.pmAt[Math.min(j, map.pmAt.length - 1)]
		if (pmTo > pm) ranges.push({ from: pm, to: pmTo })
		i = j
	}
	return ranges
}
