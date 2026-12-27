/**
 * Draws a block's colour (its `color` attribute) as a node decoration, so no node's `toDOM` has to
 * know about it: text colour, or a soft background.
 *
 */
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { decorateAll, forView, redecorate, type BlockDecorations } from '../../core/decorations';
import { nodesIn } from '../../model/blocks';
import { blockColorParts, isBlockColor, textColorVar, tintVar } from './palette';

export const blockColorKey = new PluginKey<BlockDecorations>('block-color');

/** The coloured blocks' decorations in a span of the page (only the blocks a change touched). */
function build(doc: Node, span: { from: number; to: number }): Decoration[] {
	const found: Decoration[] = [];
	nodesIn(doc, span.from, span.to, (node, pos) => {
		if (!node.isBlock) return false;
		const value = node.attrs.color;
		if (isBlockColor(value)) {
			const { color, background } = blockColorParts(value);
			found.push(
				Decoration.node(pos, pos + node.nodeSize, {
					'data-block-color': value,
					style: background ? `background-color: ${tintVar(color)}` : `color: ${textColorVar(color)}`,
				}),
			);
		}
		return !node.isTextblock;
	});
	return found;
}

export const blockColorPlugin = () =>
	new Plugin<BlockDecorations>({
		key: blockColorKey,
		state: {
			init: (_, state) => decorateAll(state.doc, build),
			apply: (tr, set) => redecorate(set, tr, build),
		},
		props: { decorations: (state) => forView(blockColorKey.getState(state)) },
	});
