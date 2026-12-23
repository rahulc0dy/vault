/**
 * Draws the maps behind the location tiles on the homepage, from OpenStreetMap data:
 *
 *   npm run map --prefix tools -- indore 22.7196 75.8577
 *   npm run map --prefix tools -- ituri 23.5794 86.9080 28
 *
 * Give it a file name, latitude and longitude, and if you like a width in kilometres. The usual 12
 * shows the middle of a city, a village needs more. The result is assets/images/map-<name>.png.
 *
 * OpenStreetMap's licence asks for a credit wherever a map is shown. That is what the small link in
 * each tile is for.
 */
import { toPng } from "./lib/raster.mjs";
import { write } from "./lib/util.mjs";

const SIZE = 300; // Just larger than a tile ever gets: one pixel of the map is one pixel on the page

/** What to draw, from bottom to top: kind, colour and line width. Without a width, shapes are filled. */
const LAYERS = [
  ["green", "#10332a"],
  ["water", "#14505a"],
  ["stream", "#14505a", 1],
  ["river", "#14505a", 2],
  ["residential", "#183434", 1],
  ["rail", "#4d706e", 1],
  ["tertiary", "#2f5f5d", 1],
  ["secondary", "#4f8a86", 1],
  ["primary", "#81afac", 2],
  ["trunk", "#b9ddda", 2],
];

/** Free public servers with the same data. The next one is tried when one is busy. */
const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// Maps on the web use the Mercator projection, which keeps shapes right.
const mercator = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
const latitude = (y) => (Math.atan(Math.sinh((y * Math.PI) / 180)) * 180) / Math.PI;

const [name, ...numbers] = process.argv.slice(2);
const [lat, lon, km = 12] = numbers.map(Number);
if (!/^[a-z0-9-]+$/.test(name) || ![lat, lon, km].every(Number.isFinite)) {
  console.error("Usage: npm run map --prefix tools -- <file-name> <latitude> <longitude> [width in km]");
  process.exit(1);
}

const degrees = km / (111.32 * Math.cos((lat * Math.PI) / 180));
const west = lon - degrees / 2;
const top = mercator(lat) + degrees / 2;
const box = [latitude(top - degrees), west, latitude(top), west + degrees].map((n) => n.toFixed(5)).join(",");

async function ask(server, query) {
  const response = await fetch(server, {
    method: "POST",
    headers: { "User-Agent": "map-tile-script/1.0" },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(75_000),
  });
  // A busy server may also answer with an error page, or with half of the data and a remark.
  const { elements, remark } = await response.json();
  if (remark || !elements.length) throw new Error(remark ?? "nothing found");
  return elements;
}

async function download() {
  const query = `[out:json][timeout:60][bbox:${box}];(
    way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified)(_link)?$"];
    way[railway=rail];
    way[waterway~"^(river|stream|canal)$"];
    way[natural~"^(water|wood)$"]; relation[natural~"^(water|wood)$"];
    way[landuse=forest]; relation[landuse=forest];
    way[leisure=park];
  );out geom;`;
  for (const server of SERVERS) {
    try {
      return await ask(server, query);
    } catch {
      console.log(`No answer from ${new URL(server).host}, trying the next server`);
    }
  }
  throw new Error("No map server answered. Try again in a few minutes");
}

function kindOf(tags) {
  if (tags.highway) {
    const road = tags.highway.replace("_link", "");
    return { motorway: "trunk", unclassified: "residential" }[road] ?? road;
  }
  if (tags.railway) return "rail";
  if (tags.natural === "water") return "water";
  if (tags.waterway) return tags.waterway === "river" ? "river" : "stream";
  return "green";
}

const same = (a, b) => a.lat === b.lat && a.lon === b.lon;

/** Large shapes come as many pieces in any order. This joins them end to end into closed outlines. */
function join(pieces) {
  const rest = [...pieces];
  const outlines = [];
  while (rest.length) {
    let outline = rest.pop();
    for (let i = 0; i < rest.length; i++) {
      const piece = rest[i];
      if (same(piece[0], outline.at(-1))) outline = outline.concat(piece.slice(1));
      else if (same(piece.at(-1), outline.at(-1))) outline = outline.concat(piece.toReversed().slice(1));
      else continue;
      rest.splice(i, 1);
      i = -1;
    }
    outlines.push(outline);
  }
  return outlines;
}

function toPath(points, closed) {
  const scale = SIZE / degrees;
  const at = (point) => `${Math.round((point.lon - west) * scale)} ${Math.round((top - mercator(point.lat)) * scale)}`;
  const steps = points.map(at).filter((step, i, all) => step !== all[i - 1]);
  return steps.length > 1 ? `M${steps.join("L")}${closed ? "z" : ""}` : "";
}

function draw(elements) {
  const paths = {};
  for (const element of elements) {
    const kind = kindOf(element.tags);
    const closed = kind === "green" || kind === "water";
    const parts = element.members?.filter((member) => member.geometry && member.role !== "inner") ?? [element];
    const lines = parts.map((part) => part.geometry);
    for (const line of closed ? join(lines) : lines) paths[kind] = (paths[kind] ?? "") + toPath(line, closed);
  }
  const layers = LAYERS.filter(([kind]) => paths[kind]).map(([kind, colour, width]) =>
    width
      ? `<path d="${paths[kind]}" fill="none" stroke="${colour}" stroke-width="${width}"/>`
      : `<path d="${paths[kind]}" fill="${colour}"/>`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" shape-rendering="crispEdges">
<rect width="${SIZE}" height="${SIZE}" fill="#0b2021"/>${layers.join("\n")}</svg>`;
}

try {
  const file = `assets/images/map-${name}.png`;
  write(file, toPng(draw(await download())));
  console.log(`Drew ${file}`);
} catch (error) {
  console.error(`${error.message}.`);
  process.exitCode = 1;
}
