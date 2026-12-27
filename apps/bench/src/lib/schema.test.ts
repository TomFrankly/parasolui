import { describe, expect, it } from "vitest";
import { HUES } from "@parasolui/tokens/hues";
import { hueOf } from "@parasolui/views";
import { choicesOf, optionHue, type BenchField } from "./schema";

const field: BenchField = { id: "kind", name: "Kind", type: "choice" };
const rows = (...values: unknown[]) =>
	values.map((kind) => ({ values: { kind } }));

describe("choicesOf", () => {
	it("lists every value once, sorted, with a hue", () => {
		const options = choicesOf(
			rows("Print", "Painting", ["Print", "Coin"], null, ""),
			field,
		);
		expect(options.map((o) => o.id)).toEqual(["Coin", "Painting", "Print"]);
		for (const o of options) expect(HUES).toContain(o.hue);
	});

	it("sorts numbers in names by size, and accents and cases as localeCompare does", () => {
		const bits = ["a", "A", "\u00e1", "a\u0301", "z", "2", "10", "02", "-", " ", "\u00df", "\u05e9", "\u{1f600}", "\u0131"];
		let seed = 7;
		const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		for (let i = 0; i < 300; i++) {
			const values = Array.from({ length: next(30) }, () => bits[next(bits.length)] + bits[next(bits.length)] + next(120));
			const plain = [...new Set(values)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
			expect(choicesOf(rows(...values), field).map((o) => o.id)).toEqual(plain);
		}
	});

	it("gives an option the same hue whatever the rows and their order", () => {
		const one = choicesOf(rows("Print", "Painting", "Textile"), field);
		const other = choicesOf(rows("Textile", "Arms", "Medals", "Print"), field);
		const hue = (list: typeof one, id: string) =>
			list.find((o) => o.id === id)?.hue;
		expect(hue(other, "Print")).toBe(hue(one, "Print"));
		expect(hue(other, "Textile")).toBe(hue(one, "Textile"));
	});

	it("spreads many options across the colored hues, leaving out the grays", () => {
		const many = choicesOf(
			rows(...Array.from({ length: 60 }, (_, i) => `Option ${i}`)),
			field,
		);
		const used = new Set(many.map((o) => o.hue));
		expect(used.size).toBeGreaterThanOrEqual(10);
		expect(used.has("gray")).toBe(false);
	});

	it("colors an option as the kit colors the same name as a tag", () => {
		for (const id of [
			"Prints and Drawings",
			"Arts of Asia",
			"Textile",
			"mb",
			"Option 7",
		])
			expect(optionHue(id)).toBe(hueOf(id));
	});
});
