// Makes the Database demo's data: a small, varied set of the Parasol Bench's artworks (the Art
// Institute of Chicago's public-domain works, CC0) as artworks.json beside this file, and a small
// WebP of each picture in apps/site/public/demos/data/.
//
//   node apps/site/src/demos/data/make-data.mjs [bench data folder]
//
// The folder is the bench's data (bench v1 or v2, apps/bench/README.md), `apps/bench/data` unless
// given. Needs ImageMagick (`magick`) for the pictures. Re-running it gives the same files.
import { execFileSync } from "node:child_process";
import {
  existsSync,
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
const pictures = join(root, "apps/site/public/demos/data");

/** How many artworks, and the most from one department, type, century or artist. */
const COUNT = 96;
const CAP = { department: 11, type: 12, century: 13, artist: 2 };
/** Thumbnails fit this box (px), at this WebP quality. */
const BOX = "400x500";
const QUALITY = 50;
/** The longest an artwork's About text gets (characters), cut at a sentence. */
const ABOUT = 420;
/** Titles longer than this (characters) are left out: a table row should read at a glance. */
const LONGEST_TITLE = 80;
/** Departments left out: the library's few books, and rows with none. */
const SKIP_DEPARTMENTS = new Set([
  "Ryerson and Burnham Libraries Special Collections",
]);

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

// Highlights first (the museum's own picks), then the bench's order; a row joins while none of its
// department, type, century or artist is full.
const ranked = [...rows].sort(
  (a, b) => Number(!!b.values.isBoosted) - Number(!!a.values.isBoosted),
);
const taken = { department: {}, type: {}, century: {}, artist: {} };
const picked = [];
for (const r of ranked) {
  if (picked.length >= COUNT) break;
  const v = r.values;
  const thumb = v.image?.thumb;
  if (
    !thumb ||
    !v.name ||
    v.name.length > LONGEST_TITLE ||
    !v.departmentTitle ||
    SKIP_DEPARTMENTS.has(v.departmentTitle) ||
    !v.artworkTypeTitle ||
    v.copyrightNotice
  )
    continue;
  if (!existsSync(join(data, thumb.replace(/^\.\/data\//, "")))) continue;
  const keys = {
    department: v.departmentTitle,
    type: v.artworkTypeTitle,
    century: century(v.dateStart),
    artist: v.artistTitle ?? `unknown:${r.id}`,
  };
  if (
    !keys.century ||
    Object.entries(keys).some(([k, x]) => (taken[k][x] ?? 0) >= CAP[k])
  )
    continue;
  for (const [k, x] of Object.entries(keys))
    taken[k][x] = (taken[k][x] ?? 0) + 1;
  picked.push(r);
}

// The rows take turns by department (each one's highlights first), so the first screen of a table
// shows the collection's range rather than one gallery.
const queues = new Map();
for (const r of picked)
  queues.set(r.values.departmentTitle, [
    ...(queues.get(r.values.departmentTitle) ?? []),
    r,
  ]);
const order = [];
while (order.length < picked.length)
  for (const q of queues.values()) if (q.length) order.push(q.shift());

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
      w,
      h,
      color: v.image.color ?? v.colorHex ?? undefined,
      alt: v.altText || undefined,
    },
    artist: v.artistTitle || undefined,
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

const source =
  "Art Institute of Chicago, open access (CC0): https://www.artic.edu/open-access";
writeFileSync(out, JSON.stringify({ source, rows: artworks }) + "\n");
const left = readdirSync(pictures).length;
console.log(
  `${artworks.length} artworks → ${out}; ${left} pictures → ${pictures}`,
);
for (const k of Object.keys(taken))
  if (k !== "artist") console.log(`  ${k}: ${Object.keys(taken[k]).length}`);
