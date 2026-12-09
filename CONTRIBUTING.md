# Contributing

Thanks for helping. Parasol UI is early and its APIs still move, so for anything bigger than a
fix, open an issue first and say what you want to change. How changes get made and reviewed is
in [docs/process.md](docs/process.md); the repo's rules are in [AGENTS.md](AGENTS.md).

## Setup

```bash
npm ci
npm run dev
```

## Before a pull request

```bash
npm test
npm run check
npm run check:design
```

All three must pass. A change to a component needs its catalog example to still show it working.
A bug fix needs a test that fails without it.

## Dependencies

Adding a dependency is a big ask: every one is code every app on the kit runs. If you need one,
say why in the pull request, pin the exact version (`.npmrc` does this for you), and prefer
packages that are widely used, maintained, and have no install scripts. Don't bump versions by
hand: Renovate does that, a week after each release.

## Style

- Svelte 5 runes, TypeScript, tabs.
- UI text and docs in US English, written plainly.
- Use the words other apps use for a control or setting.
- Follow the design rules in `docs/design-rules.md`; `parasol-check` catches the ones a script can.
