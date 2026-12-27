/**
 * The Chat demo's Tools menu, under the input: what the scripted assistant may use. A reply's tool
 * steps (scripts.ts) show only while their tool is on, and each tool on adds its definition to the
 * context the ring measures.
 */
import type { Source } from '../shared/assistant'

export type ToolKind = 'web' | 'code' | 'files' | 'memory'

export const TOOLS: (Source & { id: ToolKind })[] = [
	{ id: 'web', label: 'Web search', icon: 'lucide:globe', tokens: 1_400 },
	{ id: 'code', label: 'Code execution', icon: 'lucide:square-terminal', tokens: 2_100 },
	{ id: 'files', label: 'Files', icon: 'lucide:folder', tokens: 900 },
	{ id: 'memory', label: 'Memory', icon: 'lucide:brain', tokens: 3_200 },
]

/** On at first: every tool but Memory. */
export const TOOLS_ON: Record<ToolKind, boolean> = { web: true, code: true, files: true, memory: false }
