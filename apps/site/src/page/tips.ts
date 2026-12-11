/**
 * Kit tooltips for the page's static controls, once the kit is here. A control whose name is a
 * `<span>` inside it gets its `aria-label` as a tooltip only while page.css hides that span (a
 * narrow window shows the demo tabs' icons only); a control with no visible name always has one.
 */
import { mount } from 'svelte'
import { shellTooltip, ShellTooltipHost } from '@parasolui/ui/desktop'

export function nameTips(root: HTMLElement, controls: HTMLElement[]) {
	mount(ShellTooltipHost, { target: document.body, props: { root } })
	const tipped = new Map<HTMLElement, () => void>()
	const check = () => {
		for (const control of controls) {
			const name = control.querySelector(':scope > span')
			const wanted = !name || getComputedStyle(name).display === 'none'
			if (wanted && !tipped.has(control)) tipped.set(control, shellTooltip(control.getAttribute('aria-label'))(control) || (() => {}))
			else if (!wanted && tipped.has(control)) {
				tipped.get(control)!()
				tipped.delete(control)
			}
		}
	}
	new ResizeObserver(check).observe(root)
}

/**
 * One control's kit tooltip, `label`. `host` mounts a tooltip host for it, for a control outside
 * any that `nameTips` has given one (page/expand.ts's buttons on the sections). Here rather than in
 * expand.ts so the kit's desktop parts arrive tree-shaken: a dynamic import of
 * `@parasolui/ui/desktop` brings the whole of it.
 */
export function tip(control: HTMLElement, label: string, host: boolean) {
	if (host) mount(ShellTooltipHost, { target: document.body, props: { root: control } })
	shellTooltip(label)(control)
}
