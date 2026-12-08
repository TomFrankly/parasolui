/**
 * `@parasolui/editor/markdownPaste`, as it was before the restructure: `markdownToNodes`
 * reads into the page schema unless given another.
 */
import type { Node, Schema } from 'prosemirror-model';
import { markdownToNodes as parse } from '../markdown/parse';
import { schema as pageSchema } from '../presets/page';

export { standaloneUrl } from '../markdown/parse';
// The paste's own test (indented lists, tables, toggles), as the old markdownPaste module exported it.
export { looksLikeMarkdown } from '../extensions/paste/detect';
export { insertBlocks } from '../model/insert';
export { buildMarkdownPastePlugin } from '../extensions/paste/markdown-paste';

/** Markdown text as blocks of `schema` (the page schema by default); null when there is nothing to make. */
export const markdownToNodes = (text: string, schema: Schema = pageSchema): Node[] | null => parse(text, schema);
