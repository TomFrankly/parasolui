# Chat demo

A small AI chat built from the kit's chat parts (`@parasolui/ui/chat`): a sidebar of chats grouped
by date (Today, Yesterday, Previous 7 days, Previous 30 days, Older), New chat, the open chat with
its composer, and suggested prompts on an empty chat. ⌘K opens a command bar with every command
and, under Search chats…, every chat.

There is no model and no network behind it. Replies are written ahead of time and played back in
the browser with a model's rhythm: a short pause, tool steps, then the answer word by word.

- **Replies.** Suggested prompts and questions about Parasol UI (what it is, the data views, the
  editor, themes, formulas, commands, setup, the chat parts, accessibility, the license, and how
  this demo replies) get a prepared answer. Anything else gets an honest "I can't answer that"
  with the topics it knows. Every answer is checked against the repo's README and docs.
- **Stop, Regenerate, Rewind.** Stop (the composer's button, or ⌘K) ends a reply where it is.
  Regenerate plays the last answer again, in its next wording where it has one. Rewind, on a
  question, removes it and everything after it and puts it back in the composer.
- **Chats.** Right-click a chat (or its ⋯) for Rename and Delete; the open chat's ⋯ in its header
  has them too. Delete shows an Undo.
- **Reply speed.** Natural or Fast, in the menu under the composer. With Reduce Motion on, replies
  always play fast.
- **Reset to sample chats** (⌘K) puts the sample chats back, with an Undo.
- **On a phone** the sidebar is a drawer, opened from the header's menu button.

## Where a real provider plugs in

The app only knows the `ChatEngine` interface in `engine.ts`:

```ts
interface ChatEngine {
	send(messages: EngineMessage[], options?: { signal?: AbortSignal }): AsyncIterable<Chunk>
}
```

`send` gets the conversation up to the question being answered and yields chunks: `text` (more of
the answer) or `tool` (a step starting or ending, matched by its `id`). The app draws them with
`ChatAnswer`, `ChatToolCall` and `ChatStatus`, and aborts `signal` on Stop, Rewind, Delete and
Reset.

To use a real model, write another engine with the same `send`: call the provider's streaming API
there (from your own server, so the key stays off the page), turn its events into `text` and
`tool` chunks, and pass `signal` to the request. Then create it in place of `scriptedEngine` in
`App.svelte`. Nothing else changes.

## Files

- `App.svelte`: the sidebar, the chat, menus, toasts, and the commands (one `ActionRegistry` that
  the menus, buttons, shortcuts and the ⌘K command bar all run).
- `engine.ts`: `ChatEngine` and the scripted engine (picking an answer, the timing, Stop).
- `scripts.ts`: the prepared answers, their keywords and tool steps, the fallback, and the
  suggested prompts.
- `seed.ts`: the sample chats every visitor starts with.
- `store.svelte.ts`: the chats, saved in this browser's localStorage under
  `parasolui-site:chat-demo`, and Reset.
- `dev.html`, `dev.ts`: the demo alone in a frame, at
  `http://localhost:5880/src/demos/chat/dev.html?w=1120&h=640&theme=dark`.

The theme is the site's (`../notes/theme.svelte.ts`), so the page around the demo follows it.

## Shortcuts

| Command | Keys |
| --- | --- |
| Search commands | ⌘K |
| New chat | ⇧⌘O |
| Copy last response | ⇧⌘C |
| Delete chat | ⇧⌘⌫ |
| Collapse or expand the sidebar | ⌘\ |
| Send | Enter (⇧Enter for a new line) |

They work while focus is in the demo, or after a click in it.
