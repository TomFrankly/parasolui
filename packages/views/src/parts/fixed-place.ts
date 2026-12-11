import { fixedFrameOf, toFixedFrame } from '@parasolui/ui/overlay'

/** A box in window pixels; width and height are optional. */
export interface WindowBox {
	left: number
	top: number
	width?: number
	height?: number
}

/**
 * An attachment for a `position: fixed` element placed from window pixels (a rect or a caret).
 * Inside an embedder's transform or containment (a demo in a frame) a fixed element is placed
 * against that frame, so the box is moved into it (fixedFrameOf): `{@attach fixedAt(() => box)}`.
 */
export function fixedAt(box: () => WindowBox) {
	return (node: HTMLElement) => {
		const b = box()
		const frame = fixedFrameOf(node.parentElement)
		const at = toFixedFrame(frame, b)
		node.style.left = `${at.left}px`
		node.style.top = `${at.top}px`
		if (b.width !== undefined) node.style.width = `${b.width / frame.scale}px`
		if (b.height !== undefined) node.style.height = `${b.height / frame.scale}px`
	}
}
