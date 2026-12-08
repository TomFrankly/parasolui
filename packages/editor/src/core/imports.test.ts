/**
 * The import rules of ARCHITECTURE.md, checked on the source: no code under extensions/, model/,
 * core/ or markdown/ reads the page preset's schema (each reads `state.schema` or `ctx.schema`),
 * model/ needs only ProseMirror, core/ only ProseMirror and model/, an extension reaches another
 * only through its index.ts, and only ui/ and presets/ load Svelte or the UI kit.
 *
 * New in the restructure.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return files(path);
		return /\.(ts|svelte)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
	});
}

/** Every import (and re-export) in a file: the specifier and, for a relative one, the file or folder it names under src/. */
function imports(file: string): { spec: string; target: string | null }[] {
	const text = readFileSync(file, 'utf8');
	const out: { spec: string; target: string | null }[] = [];
	for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		const spec = m[1] ?? m[2];
		out.push({ spec, target: spec.startsWith('.') ? relative(src, resolve(dirname(file), spec)) : null });
	}
	return out;
}

const under = (dir: string) => files(join(src, dir)).map((f) => ({ file: relative(src, f), imports: imports(f) }));
const pm = (spec: string) => spec.startsWith('prosemirror-');

describe('import rules', () => {
	it('no extension, model, core or markdown code imports the page preset (or its schema)', () => {
		const bad = ['extensions', 'model', 'core', 'markdown'].flatMap(under).flatMap(({ file, imports }) =>
			imports.filter((i) => i.target && /^(presets|compat)(\/|$)/.test(i.target)).map((i) => `${file} → ${i.spec}`),
		);
		expect(bad).toEqual([]);
	});

	it('model/ imports only ProseMirror', () => {
		const bad = under('model').flatMap(({ file, imports }) => imports.filter((i) => !pm(i.spec) && !i.target?.startsWith('model/')).map((i) => `${file} → ${i.spec}`));
		expect(bad).toEqual([]);
	});

	it('core/ imports only ProseMirror, model/ and itself (and the tree\'s types)', () => {
		// services.ts names the pages service's shape with `import type` from @parasolui/tree: erased, so no tree code comes with it.
		const typesOnly = (file: string) => readFileSync(join(src, file), 'utf8').split('\n').filter((l) => /^\s*(?:import|export)\s/.test(l) && (l.includes("'@parasolui/tree'") || l.includes('"@parasolui/tree"'))).every((l) => /^\s*(?:import|export) type /.test(l));
		const bad = under('core').flatMap(({ file, imports }) =>
			imports.filter((i) => !pm(i.spec) && !/^(core|model)\//.test(i.target ?? '') && !(i.spec === '@parasolui/tree' && typesOnly(file))).map((i) => `${file} → ${i.spec}`),
		);
		expect(bad).toEqual([]);
	});

	it('an extension reaches another only through its index.ts', () => {
		const bad = under('extensions').flatMap(({ file, imports }) => {
			const own = file.split('/')[1];
			return imports
				.filter((i) => i.target?.startsWith('extensions/'))
				.filter((i) => {
					const [, name, ...rest] = i.target!.split('/');
					return name !== own && rest.length > 0 && rest.join('/') !== 'index';
				})
				.map((i) => `${file} → ${i.spec}`);
		});
		expect(bad).toEqual([]);
	});

	it('only ui/ and presets/ load Svelte or the UI kit', () => {
		const bad = ['extensions', 'model', 'core', 'markdown', 'compat'].flatMap(under).flatMap(({ file, imports }) =>
			imports.filter((i) => ['svelte', '@parasolui/ui'].some((p) => i.spec === p || i.spec.startsWith(`${p}/`)) || /\.svelte(\.ts)?$/.test(i.spec) || i.target?.startsWith('ui/')).map((i) => `${file} → ${i.spec}`),
		);
		expect(bad).toEqual([]);
	});
});
