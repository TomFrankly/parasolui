/**
 * A keyboard toolbar drawn outside the page: a native shell (a web view in an iOS or Android app)
 * that puts its own bar on the keyboard (iOS's input accessory view), with the editor still owning
 * what each tool does. The editor describes the tools as data (`KeyboardTool`), the host draws them
 * and says which was pressed (`run(id)`), and the editor runs it on the page.
 *
 * With a host set (`setKeyboardToolbarHost`), PageEditor draws no KeyboardToolbar of its own: while
 * the page has focus on a touch screen it calls `host.show(tools, run)` whenever the tools change
 * (the caret moves into a list, a mark turns on), and `host.hide()` when the page loses focus.
 */

/**
 * One tool of the bar, as a host draws it. `id` is what `run` takes back; `icon` is a Lucide name
 * (`lucide:bold`). A tool with `layer` swaps the bar for a second row with a way back (Format: Bold,
 * Italic, … Link); one with `grid` shows a panel of choices in the keyboard's place (Add block:
 * every block, by group); one with `card` shows rows as a sheet (More: the block's own actions). A
 * press on any of their entries runs the entry's `id`.
 */
export type KeyboardTool = {
	id: string;
	label: string;
	icon?: string;
	pressed?: boolean;
	disabled?: boolean;
	layer?: KeyboardTool[];
	grid?: KeyboardGridItem[];
};

/** One choice of a tool's panel (Add block's blocks): `group` is the heading it sits under. */
export type KeyboardGridItem = { id: string; label: string; icon?: string; group?: string };

/**
 * Something outside the page that draws the keyboard toolbar. `show` gets the tools whenever they
 * change and `run`, which does the one pressed (a tool's id, or an entry's); `hide` comes when the
 * page loses the keyboard. Keep the last `run`: a press can come after `hide` (a sheet the host
 * opened took the keyboard away), and it still acts on the page.
 */
export type KeyboardToolbarHost = {
	show(tools: KeyboardTool[], run: (id: string) => void): void;
	hide(): void;
};

let host = $state.raw<KeyboardToolbarHost | null>(null);

/** Hands every editor's keyboard toolbar to a host (null gives it back). With one set, PageEditor draws none of its own. */
export function setKeyboardToolbarHost(next: KeyboardToolbarHost | null) {
	host = next;
}

/** The host the keyboard toolbar is handed to, if any. */
export const keyboardToolbarHost = (): KeyboardToolbarHost | null => host;
