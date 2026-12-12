/**
 * Open in an AI app: Copy page's menu and the palette send the page to a chat app with a prompt
 * that points at its Markdown (the TJF theme's and Mintlify's menus). An app that takes a prompt in
 * its address opens with it filled in; one that doesn't (Gemini) gets the prompt on the clipboard
 * and opens, and a toast says to paste it.
 */
import type { createToaster } from '@parasolui/ui/toast'

export type AiApp = {
	id: string
	name: string
	icon: string
	/** The address with the prompt filled in, when the app takes one; else `open` only. */
	prefill?: (prompt: string) => string
	open: string
}

export const AI_APPS: AiApp[] = [
	{ id: 'chatgpt', name: 'ChatGPT', icon: 'lucide:bot', prefill: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`, open: 'https://chatgpt.com/' },
	{ id: 'claude', name: 'Claude', icon: 'lucide:sparkles', prefill: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`, open: 'https://claude.ai/new' },
	{ id: 'gemini', name: 'Gemini', icon: 'lucide:sparkle', open: 'https://gemini.google.com/app' },
	{ id: 'perplexity', name: 'Perplexity', icon: 'lucide:globe', prefill: (q) => `https://www.perplexity.ai/search/new?q=${encodeURIComponent(q)}`, open: 'https://www.perplexity.ai/' },
]

/** What the app is asked: read the page's Markdown, then answer questions about it. */
export const pagePrompt = (title: string, markdownUrl: string) => `Read ${markdownUrl} so I can ask questions about it. It's the "${title}" page of the Parasol UI docs. When you answer from it, cite the page.`

export async function askIn(app: AiApp, prompt: string, toaster: ReturnType<typeof createToaster>) {
	if (app.prefill) {
		// link-ok: the AI apps' own addresses, listed above
		window.open(app.prefill(prompt), '_blank', 'noopener')
		return
	}
	// Opened before the clipboard's await, so the click still counts and the popup isn't blocked.
	// link-ok: the AI apps' own addresses, listed above
	window.open(app.open, '_blank', 'noopener')
	try {
		await navigator.clipboard.writeText(prompt)
		toaster.success(`Prompt copied. Paste it into ${app.name}.`)
	} catch {
		toaster.error(`Couldn't copy the prompt for ${app.name}`)
	}
}
