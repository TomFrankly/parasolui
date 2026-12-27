// `data-sided` on the page: there exactly while one of its own blocks is drawn as a picture at the side.
import { expect, it } from 'vitest';
import { doc, editorWith, img, p, press, quote } from '../../testing';
import { randomEdit, Rng } from '../../testing/arbitrary';

it('says so after any change to the page’s blocks and to a picture’s side', () => {
	let sided = 0;
	for (let seed = 1; seed <= 10; seed++) {
		const rng = new Rng(seed);
		const view = editorWith(doc(p('a'), img(), p('b'), quote(img(), p('c')), img(), p('d')));
		const expectRight = (what: string) => {
			const drawn = [...view.dom.children].some((el) => el.matches('.ref-picture:is([data-align="left"], [data-align="right"])'));
			expect(view.dom.hasAttribute('data-sided'), `seed ${seed}, ${what}`).toBe(drawn);
			if (drawn) sided++;
		};
		expectRight('opened');
		for (let step = 0; step < 25; step++) {
			const pictures: number[] = [];
			view.state.doc.descendants((node, pos) => void (node.type.name === 'image' && pictures.push(pos)));
			if (rng.chance(0.4) && pictures.length) view.dispatch(view.state.tr.setNodeAttribute(rng.pick(pictures), 'attributes', rng.pick([null, '{align=left}', '{align=RIGHT width=300}', '{align=center}'])));
			else if (rng.chance(0.3)) press(view, 'Mod-z');
			else {
				const tr = randomEdit(rng, view.state);
				if (tr) view.dispatch(tr);
			}
			expectRight(`step ${step}`);
		}
	}
	expect(sided).toBeGreaterThan(20);
});
