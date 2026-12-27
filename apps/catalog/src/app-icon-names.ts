/**
 * The Lucide icons the data views and the catalog's pages draw that the kit's base set doesn't have.
 * app-icons.ts registers them from data/lucide-extra.json, which app-icons.test.ts keeps equal to
 * these icons in @iconify-json/lucide (`npx vitest run app-icons -u` writes it again).
 */
import { VIEW_ICONS } from '@parasolui/views/icons'

export const EXTRA = [...VIEW_ICONS, 'folder-kanban', 'list-todo', 'notebook-text', 'file-pen', 'clipboard-list', 'frame', 'sliders-horizontal', 'crown', 'map', 'map-pin', 'swords', 'git-branch', 'blocks', 'hourglass', 'percent'] as const
