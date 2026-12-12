/**
 * Where a picture pasted or dropped into a note goes: into the note itself, as a data URL, so the
 * saved copy and Export carry it with no server. A photo or a screenshot is scaled down to at most
 * MAX_SIDE px on its longer side and saved as WebP, which keeps a typical one at 50 to 250 KB
 * instead of several MB (localStorage holds about 5 MB in all). GIFs and SVGs are kept as they are,
 * so they still move and stay sharp. Clips are refused: they'd fill the storage at once.
 */
import type { Uploader } from '@parasolui/editor/media'

const MAX_SIDE = 1600
const QUALITY = 0.82
/** A GIF or SVG kept whole is refused over this. */
const MAX_KEPT = 1_500_000

const asDataUrl = (blob: Blob) =>
	new Promise<string>((resolve, reject) => {
		const r = new FileReader()
		r.onload = () => resolve(String(r.result))
		r.onerror = () => reject(new Error('Couldn’t read the image'))
		r.readAsDataURL(blob)
	})

export const keepPicture: Uploader = async (file, type) => {
	if (type.startsWith('video/')) throw new Error('Videos aren’t kept in this demo: add an image instead')
	if (type === 'image/gif' || type === 'image/svg+xml') {
		if (file.size > MAX_KEPT) throw new Error(`${file.name || 'That image'} is too large to keep here (1.5 MB at most)`)
		return asDataUrl(file)
	}
	const bitmap = await createImageBitmap(file)
	const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
	const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
	bitmap.close()
	return asDataUrl(await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY }))
}
