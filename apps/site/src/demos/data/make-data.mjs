// Makes the Database demo's data: the Parasol Bench's first artworks (the Art Institute of
// Chicago's public-domain works, CC0) as artworks.json beside this file, and their artists (the
// bench's people, from Wikidata, CC0) as artists.json. An artwork's `artists` holds its artists' ids,
// in the bench's order (its artwork–artist links); `artist` keeps the museum's name for the first,
// as text, for the page's Data views section. A row keeps its picture's
// place in the bench's media (the demo shows the bench's own pictures, as the Data views section
// does), and a small WebP of each goes in apps/site/public/demos/data/ for a build without the
// bench's data.
//
//   node apps/site/src/demos/data/make-data.mjs [bench data folder]
//
// The folder is the bench's data (bench v1 or v2, apps/bench/README.md), `apps/bench/data` unless
// given. Needs ImageMagick (`magick`) for the pictures. Re-running it gives the same files.
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const data = resolve(process.argv[2] ?? join(root, "apps/bench/data"));
const out = join(here, "artworks.json");
const outArtists = join(here, "artists.json");
const pictures = join(root, "apps/site/public/demos/data");

/** How many artworks: the Data views section's first rows (FIRST_ROWS). */
const COUNT = 100;
/** The fallback pictures fit this box (px), at this WebP quality. */
const BOX = "400x500";
const QUALITY = 70;
/** The longest an artwork's About text gets (characters), cut at a sentence. */
const ABOUT = 420;

const read = (path) => JSON.parse(readFileSync(join(data, path), "utf8"));
const index = read("index.json");
const files = index.files.artworks;
const rows = (files.parts ?? [files.path]).flatMap((p) => read(p).rows);
// Bench v2 keeps an artwork's long text in files of its own.
const text = {};
for (const p of files.pageText?.parts ?? []) Object.assign(text, read(p).rows);

/** The Art Institute writes descriptions as HTML. */
const plain = (v) =>
	typeof v === "string"
		? v
				.replace(/<\/p>\s*<p>/g, "\n\n")
				.replace(/<[^>]+>/g, "")
				.replace(/&nbsp;/g, " ")
				.replace(/&amp;/g, "&")
				.trim()
		: "";
/** The first paragraph, cut to whole sentences under ABOUT characters. */
function about(html) {
	const first =
		plain(html)
			.split(/\n\s*\n/)[0]
			?.trim() ?? "";
	if (first.length <= ABOUT) return first;
	const sentences = first.match(/[^.!?]+[.!?]+["”’)]?\s*/g) ?? [first];
	let s = "";
	for (const x of sentences) {
		if ((s + x).trim().length > ABOUT) break;
		s += x;
	}
	return s.trim() || first.slice(0, ABOUT - 1).trimEnd() + "…";
}
const ordinal = (n) =>
	n +
	(n % 100 >= 11 && n % 100 <= 13
		? "th"
		: (["th", "st", "nd", "rd"][n % 10] ?? "th"));
/** "19th century", "1st century BCE". */
function century(year) {
	if (typeof year !== "number") return null;
	return year > 0
		? `${ordinal(Math.floor((year - 1) / 100) + 1)} century`
		: `${ordinal(Math.floor(-year / 100) + 1)} century BCE`;
}

// The bench's people, places and styles, by id: an artist's nationality, birthplace and movements are links to them.
const byId = (path) =>
	new Map(read(path).rows.map((r) => [r.id, r.values]));
const people = byId(index.files.people?.path ?? "people.json");
const places = byId(index.files.places?.path ?? "places.json");
const styles = byId(index.files.styles?.path ?? "styles.json");
/** The names a list of the bench's links (`place:Q30`) points at, in order, each once. */
const names = (links, from) => [
	...new Set(
		(Array.isArray(links) ? links : links ? [links] : [])
			.map((l) => from.get(String(l).slice(String(l).indexOf(":") + 1))?.name)
			.filter(Boolean),
	),
];
/** An artwork's artists' ids, from its links (`person:Q203643`). */
const artistIds = (v) =>
	(v.artists ?? [])
		.map((l) => String(l).replace(/^person:/, ""))
		.filter((id) => people.has(id));

// The bench's first artworks, in its order: the same rows the page's Data views section starts on,
// so the hero and that section show one collection.
const order = rows.slice(0, COUNT);

rmSync(pictures, { recursive: true, force: true });
mkdirSync(pictures, { recursive: true });
const artworks = order.map((r) => {
	const v = r.values;
	const from = join(data, v.image.thumb.replace(/^\.\/data\//, ""));
	const to = join(pictures, `${r.id}.webp`);
	execFileSync("magick", [
		from,
		"-resize",
		`${BOX}>`,
		"-strip",
		"-quality",
		String(QUALITY),
		to,
	]);
	const [w, h] = execFileSync("magick", ["identify", "-format", "%w %h", to], {
		encoding: "utf8",
	})
		.split(" ")
		.map(Number);
	const values = {
		name: v.name,
		image: {
			w: v.image.width ?? w,
			h: v.image.height ?? h,
			src: v.image.src?.replace(/^\.\/data\//, ""),
			thumb: v.image.thumb?.replace(/^\.\/data\//, ""),
			// Its sizes for a gallery card (thumbnail and card copy, bench v3), so a 2× or 3× screen picks the sharper one.
			srcset: v.image.srcset?.map((x) => ({
				src: x.src.replace(/^\.\/data\//, ""),
				width: x.width,
			})),
			color: v.image.color ?? v.colorHex ?? undefined,
			alt: v.altText || undefined,
		},
		artist: v.artistTitle || undefined,
		artists: artistIds(v),
		dateDisplay: v.dateDisplay || undefined,
		year: v.dateStart,
		century: century(v.dateStart),
		department: v.departmentTitle,
		type: v.artworkTypeTitle,
		medium: v.mediumDisplay || undefined,
		place: v.placeOfOrigin || undefined,
		dimensions: v.dimensions || undefined,
		onView: !!v.isOnView,
		creditLine: v.creditLine || undefined,
		about: about(v.description ?? text[r.id]?.description) || undefined,
	};
	return { id: r.id, values };
});

// Their artists, in the order the artworks first name them.
const seen = [...new Set(artworks.flatMap((a) => a.values.artists))];
const artists = seen.map((id) => {
	const p = people.get(id);
	return {
		id,
		values: {
			name: p.name,
			description: p.description || undefined,
			born: p.birthYear ?? undefined,
			died: p.deathYear ?? undefined,
			century: century(p.birthYear) ?? undefined,
			nationality: names(p.nationality, places),
			movements: names(p.movements, styles),
			birthplace: names(p.birthPlace, places)[0],
			aic: p.aicId ?? undefined,
		},
	};
});

const source =
	"Art Institute of Chicago, open access (CC0): https://www.artic.edu/open-access";
writeFileSync(out, JSON.stringify({ source, rows: artworks }) + "\n");
writeFileSync(
	outArtists,
	JSON.stringify({
		source: "Wikidata (CC0) and the Art Institute of Chicago, through the Parasol Bench",
		rows: artists,
	}) + "\n",
);
const left = readdirSync(pictures).length;
console.log(
	`${artworks.length} artworks → ${out}; ${artists.length} artists → ${outArtists}; ${left} pictures → ${pictures}`,
);
