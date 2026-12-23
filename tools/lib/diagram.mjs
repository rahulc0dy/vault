import { icons, ICON_SIZE } from "./icons.mjs";
import { esc, wrap } from "./util.mjs";

/**
 * Lays out a project diagram on a grid and draws it as SVG.
 *
 * Nodes sit on [column, row] cells. Edges find their own way between them, at right angles and
 * around other nodes. Every diagram is drawn twice: left to right for wide screens, and turned on
 * its side (columns become rows) for phones.
 */

// Iosevka glyphs are exactly half an em wide, so text can be measured without a browser.
const CHAR = 0.5;

const WIDE = {
  name: "wide",
  node: { w: 176, h: 106 },
  gap: { x: 84, y: 64 },
  groupPad: 18,
  label: { size: 16, max: 13, lines: 2 },
  sub: { size: 14, max: 21, lines: 2 },
};

const tall = (columns) =>
  columns > 2
    ? {
        name: "tall",
        node: { w: 120, h: 98 },
        gap: { x: 26, y: 46 },
        groupPad: 9,
        label: { size: 16, max: 13, lines: 2 },
      }
    : {
        name: "tall",
        node: { w: 176, h: 106 },
        gap: { x: 46, y: 50 },
        groupPad: 15,
        label: { size: 16, max: 13, lines: 2 },
        sub: { size: 14, max: 21, lines: 2 },
      };

const DIRS = { right: [1, 0], left: [-1, 0], bottom: [0, 1], top: [0, -1] };
const SIDES = Object.keys(DIRS);
const TURNED = { right: "bottom", bottom: "right", left: "top", top: "left" };

const CORNER = 10;
const HEAD = 9;
/** Font size of edge and group labels. */
const SMALL = 14;

export function validateDiagram(diagram, file) {
  const fail = (message) => {
    throw new Error(`${file}: ${message}`);
  };
  const ids = new Set();
  const cells = new Map();
  for (const node of diagram.nodes) {
    if (ids.has(node.id)) fail(`two nodes share the id "${node.id}"`);
    ids.add(node.id);
    const cell = node.at.join(",");
    if (cells.has(cell)) fail(`"${node.id}" and "${cells.get(cell)}" are both at [${cell}]`);
    cells.set(cell, node.id);
    if (!icons[node.icon])
      fail(`node "${node.id}" uses unknown icon "${node.icon}". Icons: ${Object.keys(icons).join(", ")}`);
    if (
      wrap(node.label, WIDE.label.max).length > WIDE.label.lines ||
      node.label.split(" ").some((w) => w.length > WIDE.label.max)
    ) {
      fail(`label "${node.label}" is too long. Use up to two lines of ${WIDE.label.max} characters`);
    }
    if (node.sub && wrap(node.sub, WIDE.sub.max).length > WIDE.sub.lines) {
      fail(`sub "${node.sub}" is too long. Use up to two lines of ${WIDE.sub.max} characters`);
    }
  }
  const known = (id, where) => ids.has(id) || fail(`${where} mentions unknown node "${id}"`);
  for (const edge of diagram.edges) {
    known(edge.from, "an edge");
    known(edge.to, "an edge");
    for (const side of [edge.out, edge.in])
      if (side && !DIRS[side]) fail(`"${side}" is not a side. Use ${SIDES.join(", ")}`);
  }
  for (const group of diagram.groups ?? []) group.nodes.forEach((id) => known(id, `group "${group.label}"`));
  const lines = new Set(diagram.edges.map((edge) => `${edge.from}>${edge.to}`));
  for (const step of diagram.steps) {
    step.show.forEach((id) => known(id, `step "${step.title}"`));
    for (const line of step.edges ?? []) {
      if (!lines.has(line)) fail(`step "${step.title}" lists the edge "${line}", which isn't in "edges"`);
    }
  }
}

function place(diagram, turned) {
  const flip = ([a, b]) => (turned ? [b, a] : [a, b]);
  const cells = diagram.nodes.map((node) => ({ node, at: flip(node.at) }));
  const columns = Math.max(...cells.map(({ at }) => at[0])) + 1;
  const m = turned ? tall(columns) : WIDE;
  const boxes = new Map(
    cells.map(({ node, at }) => [
      node.id,
      { node, x: at[0] * (m.node.w + m.gap.x), y: at[1] * (m.node.h + m.gap.y), w: m.node.w, h: m.node.h },
    ])
  );
  return { m, boxes };
}

function port(box, side) {
  const [dx, dy] = DIRS[side];
  return [box.x + box.w / 2 + (dx * box.w) / 2, box.y + box.h / 2 + (dy * box.h) / 2];
}

const same = (a, b) => Math.abs(a - b) < 0.01;

/** Drops repeated and collinear points. Returns null when the line doubles back on itself. */
function tidy(points) {
  const out = [];
  for (const p of points) {
    const last = out.at(-1);
    if (last && same(last[0], p[0]) && same(last[1], p[1])) continue;
    const prev = out.at(-2);
    if (prev && ((same(prev[0], last[0]) && same(last[0], p[0])) || (same(prev[1], last[1]) && same(last[1], p[1])))) {
      const forward = (last[0] - prev[0]) * (p[0] - last[0]) + (last[1] - prev[1]) * (p[1] - last[1]);
      if (forward < 0) return null;
      out[out.length - 1] = p;
      continue;
    }
    out.push(p);
  }
  return out;
}

const segments = (points) => points.slice(1).map((p, i) => [points[i], p]);

function hits([a, b], box, margin = 6) {
  return (
    Math.min(a[0], b[0]) < box.x + box.w + margin &&
    Math.max(a[0], b[0]) > box.x - margin &&
    Math.min(a[1], b[1]) < box.y + box.h + margin &&
    Math.max(a[1], b[1]) > box.y - margin
  );
}

const isFlat = ([a, b]) => same(a[1], b[1]);

/** How badly two segments get in each other's way: running on top of each other is worse than crossing. */
function conflict(s, t) {
  if (isFlat(s) === isFlat(t)) {
    const along = isFlat(s) ? 0 : 1;
    if (!same(s[0][1 - along], t[0][1 - along])) return 0;
    const overlap =
      Math.min(Math.max(s[0][along], s[1][along]), Math.max(t[0][along], t[1][along])) -
      Math.max(Math.min(s[0][along], s[1][along]), Math.min(t[0][along], t[1][along]));
    return overlap > 1 ? 420 : 0;
  }
  const [flat, up] = isFlat(s) ? [s, t] : [t, s];
  const x = up[0][0];
  const y = flat[0][1];
  const inside = (v, a, b) => v > Math.min(a, b) + 0.5 && v < Math.max(a, b) - 0.5;
  return inside(x, flat[0][0], flat[1][0]) && inside(y, up[0][1], up[1][1]) ? 160 : 0;
}

function route(edge, boxes, m, drawn, turned) {
  const a = boxes.get(edge.from);
  const b = boxes.get(edge.to);
  const pick = (side) => (side ? [turned ? TURNED[side] : side] : SIDES);
  let best = null;
  for (const out of pick(edge.out)) {
    for (const into of pick(edge.in)) {
      const p0 = port(a, out);
      const p1 = port(b, into);
      const stub = (p, side) => [p[0] + (DIRS[side][0] * m.gap.x) / 2, p[1] + (DIRS[side][1] * m.gap.y) / 2];
      const s0 = stub(p0, out);
      const s1 = stub(p1, into);
      for (const corner of [
        [s0[0], s1[1]],
        [s1[0], s0[1]],
      ]) {
        const points = tidy([p0, s0, corner, s1, p1]);
        if (!points) continue;
        const parts = segments(points);
        const blocked = [...boxes.values()].some((box) =>
          parts.some((part, i) => {
            if ((box === a && i === 0) || (box === b && i === parts.length - 1)) return false;
            return hits(part, box, box === a || box === b ? 0 : 6);
          })
        );
        if (blocked) continue;
        const length = parts.reduce((sum, [p, q]) => sum + Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]), 0);
        const clash = drawn.reduce(
          (sum, other) =>
            sum + parts.reduce((n, s) => n + segments(other.points).reduce((k, t) => k + conflict(s, t), 0), 0),
          0
        );
        const cost = length + (points.length - 2) * 130 + clash;
        if (!best || cost < best.cost) best = { cost, points };
      }
    }
  }
  if (!best) {
    throw new Error(
      `No clear path from "${edge.from}" to "${edge.to}" (${m.name} layout). Move a node, or set "out" / "in" to a side`
    );
  }
  return { edge, points: best.points };
}

/** Pulls the ends of a line back so arrowheads touch the node instead of overlapping it. */
function shorten(points, atStart) {
  const pts = points.map((p) => [...p]);
  const pull = (end, next) => {
    const dx = Math.sign(next[0] - end[0]);
    const dy = Math.sign(next[1] - end[1]);
    end[0] += dx * HEAD;
    end[1] += dy * HEAD;
  };
  pull(pts.at(-1), pts.at(-2));
  if (atStart) pull(pts[0], pts[1]);
  return pts;
}

function linePath(points) {
  let d = `M${points[0].join(" ")}`;
  let length = 0;
  let from = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const next = points[i + 1];
    const span = Math.abs(p[0] - from[0]) + Math.abs(p[1] - from[1]);
    if (!next) {
      d += `L${p.join(" ")}`;
      length += span;
      break;
    }
    const after = Math.abs(next[0] - p[0]) + Math.abs(next[1] - p[1]);
    const r = Math.min(CORNER, span, after / 2);
    const back = [p[0] - Math.sign(p[0] - from[0]) * r, p[1] - Math.sign(p[1] - from[1]) * r];
    const ahead = [p[0] + Math.sign(next[0] - p[0]) * r, p[1] + Math.sign(next[1] - p[1]) * r];
    d += `L${back.join(" ")}Q${p.join(" ")} ${ahead.join(" ")}`;
    length += span - r + r * 1.62;
    from = ahead;
  }
  return { d, length: Math.round(length) };
}

function headPath(tip, from) {
  const dx = Math.sign(tip[0] - from[0]);
  const dy = Math.sign(tip[1] - from[1]);
  const base = [tip[0] - dx * HEAD, tip[1] - dy * HEAD];
  const half = 5.5;
  return `M${tip.join(" ")}L${base[0] - dy * half} ${base[1] - dx * half}L${base[0] + dy * half} ${base[1] + dx * half}z`;
}

function edgeLabel(points, text, m) {
  const width = text.length * SMALL * CHAR;
  const longest = segments(points).sort((s, t) => {
    const len = ([a, b]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    return len(t) - len(s);
  })[0];
  const [a, b] = longest;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (isFlat(longest)) {
    if (width > Math.abs(a[0] - b[0]) - 4) {
      if (m.name === "tall") return null;
      throw new Error(
        `Edge label "${text}" is too long for its line. Shorten it to ${Math.floor((Math.abs(a[0] - b[0]) - 4) / (SMALL * CHAR))} characters`
      );
    }
    return { x: mid[0], y: mid[1] - 8, anchor: "middle", width };
  }
  return { x: mid[0] + 9, y: mid[1] + 4, anchor: "start", width };
}

/** Puts a group's label on its border, in the first corner that no line runs through. */
function groupLabel(text, { x, y, w, h }, drawn) {
  const width = text.length * SMALL * CHAR + 14;
  const left = x + 20;
  const right = Math.max(x, x + w - 20 - width);
  const corners = [
    { x: left, y: y - 8 },
    { x: right, y: y - 8 },
    { x: left, y: y + h - 8 },
    { x: right, y: y + h - 8 },
  ];
  const isFree = (corner) =>
    !drawn.some(({ points }) => segments(points).some((part) => hits(part, { ...corner, w: width, h: 16 }, 4)));
  return { ...(corners.find(isFree) ?? corners[0]), width };
}

/** Works out every position for one orientation. */
export function layout(diagram, { turned = false } = {}) {
  const { m, boxes } = place(diagram, turned);

  const drawn = [];
  for (const edge of diagram.edges) drawn.push(route(edge, boxes, m, drawn, turned));

  const groups = (diagram.groups ?? []).map((group) => {
    const members = group.nodes.map((id) => boxes.get(id));
    const x = Math.min(...members.map((b) => b.x)) - m.groupPad;
    const y = Math.min(...members.map((b) => b.y)) - m.groupPad;
    const w = Math.max(...members.map((b) => b.x + b.w)) + m.groupPad - x;
    const h = Math.max(...members.map((b) => b.y + b.h)) + m.groupPad - y;
    for (const box of boxes.values()) {
      if (
        !group.nodes.includes(box.node.id) &&
        hits(
          [
            [x, y],
            [x + w, y + h],
          ],
          box,
          0
        )
      ) {
        throw new Error(
          `Group "${group.label}" would also enclose "${box.node.id}". Move that node or change the group`
        );
      }
    }
    return { group, x, y, w, h, label: groupLabel(group.label, { x, y, w, h }, drawn) };
  });

  const edges = drawn.map(({ edge, points }) => {
    const line = linePath(shorten(points, edge.both));
    return {
      edge,
      line,
      heads: [headPath(points.at(-1), points.at(-2)), ...(edge.both ? [headPath(points[0], points[1])] : [])],
      label: edge.label ? edgeLabel(points, edge.label, m) : null,
      points,
    };
  });

  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const include = (x, y, w = 0, h = 0) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w);
    y1 = Math.max(y1, y + h);
  };
  boxes.forEach((b) => include(b.x, b.y, b.w, b.h));
  groups.forEach((g) => {
    include(g.x, g.y, g.w, g.h);
    include(g.label.x, g.label.y, g.label.width, 16);
  });
  edges.forEach((e) => {
    e.points.forEach(([x, y]) => include(x, y));
    if (e.label)
      include(
        e.label.anchor === "middle" ? e.label.x - e.label.width / 2 : e.label.x,
        e.label.y - 12,
        e.label.width,
        14
      );
  });
  const pad = 4;
  return { m, boxes, groups, edges, view: [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2] };
}

function drawNode({ node, x, y, w, h }, m) {
  const kind = node.kind ? ` ${node.kind}` : "";
  const label = wrap(node.label, m.label.max);
  const text = (lines, cls, tx, ty, size, anchor) =>
    `<text class="${cls}" x="${tx}" y="${ty}" font-size="${size}"${anchor ? ` text-anchor="${anchor}"` : ""}>${lines
      .map((line, i) => (i ? `<tspan x="${tx}" dy="${Math.round(size * 1.2)}">${esc(line)}</tspan>` : esc(line)))
      .join("")}</text>`;
  let body;
  if (m.sub) {
    const icon = 33;
    const top = y + 13;
    const labelY = top + (label.length > 1 ? 13 : 22);
    body =
      `<use href="#i-${node.icon}" x="${x + 13}" y="${top}" width="${icon}" height="${icon}"/>` +
      text(label, "label", x + 56, labelY, m.label.size) +
      (node.sub ? text(wrap(node.sub, m.sub.max), "sub", x + 13, y + 66, m.sub.size) : "");
  } else {
    const icon = 33;
    const block = icon + 6 + label.length * 19;
    const top = y + (h - block) / 2;
    body =
      `<use href="#i-${node.icon}" x="${x + (w - icon) / 2}" y="${top}" width="${icon}" height="${icon}"/>` +
      text(label, "label", x + w / 2, top + icon + 21, m.label.size, "middle");
  }
  return `<g class="node${kind}" data-id="${node.id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/>${body}</g>`;
}

/** Full diagram with text, styled by project-styles.css. */
export function drawDiagram(diagram, { turned, title, idPrefix }) {
  const { m, boxes, groups, edges, view } = layout(diagram, { turned });
  // One signal travels through the whole diagram, edge by edge, then starts again.
  const loop = Math.max(6, edges.length * 0.75);
  const id = `${idPrefix}-${m.name}`;
  return [
    `<svg class="diagram diagram-${m.name}" viewBox="${view.join(" ")}" style="--natural: ${Math.round(view[2])}px; --loop: ${loop}s" role="img" aria-labelledby="${id}">`,
    `<title id="${id}">${esc(title)}</title>`,
    ...groups.map(
      ({ group, x, y, w, h, label }) =>
        `<g class="group" data-nodes="${group.nodes.join(" ")}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24"/>` +
        `<rect class="tab" x="${label.x}" y="${label.y}" width="${label.width}" height="16"/>` +
        `<text x="${label.x + 7}" y="${label.y + 13}" font-size="${SMALL}">${esc(group.label)}</text></g>`
    ),
    ...edges.map(({ edge, line, heads, label }, i) => {
      const delay = ((i / edges.length) * loop).toFixed(2);
      return (
        `<g class="edge${edge.dashed ? " dashed" : ""}" data-from="${edge.from}" data-to="${edge.to}">` +
        `<path class="line" d="${line.d}"/><path class="packet" d="${line.d}" style="--len: ${line.length}; --at: ${delay}s"/>` +
        heads.map((d) => `<path class="head" d="${d}"/>`).join("") +
        (label
          ? `<text x="${label.x}" y="${label.y}" font-size="${SMALL}" text-anchor="${label.anchor}">${esc(edge.label)}</text>`
          : "") +
        `</g>`
      );
    }),
    ...[...boxes.values()].map((box) => drawNode(box, m)),
    `</svg>`,
  ].join("\n");
}

/** Hidden sprite with the icons a page needs. */
export function iconSprite(names) {
  const symbols = [...new Set(names)].map(
    (name) => `<symbol id="i-${name}" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}"><path d="${icons[name]}"/></symbol>`
  );
  return `<svg class="icon-sprite" width="0" height="0" aria-hidden="true">${symbols.join("")}</svg>`;
}

export const PALETTE = {
  ink: "#040d0e",
  panel: "#061515",
  surface: "#0b2021",
  tile: "#b9ddda",
  text: "#b9ddda",
  muted: "#81afac",
  signal: "#17e5d2",
};

/**
 * The diagram without words: just blocks, icons and lines. Used for project covers and social
 * images, so colours are written inline and no fonts or CSS are needed. `ground` is the colour
 * behind the drawing.
 */
export function drawSilhouette(diagram, { x, y, w, h }, ground) {
  const { boxes, groups, edges, view } = layout(diagram);
  const scale = Math.min(w / view[2], h / view[3]);
  const tx = x + (w - view[2] * scale) / 2 - view[0] * scale;
  const ty = y + (h - view[3] * scale) / 2 - view[1] * scale;
  const { ink, surface, text, muted, signal } = PALETTE;
  return [
    `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})">`,
    ...groups.map(
      (g) => `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="24" fill="${muted}" fill-opacity=".1"/>`
    ),
    ...edges.map(
      ({ line, heads }) =>
        `<path d="${line.d}" fill="none" stroke="${muted}" stroke-width="4"/>` +
        heads.map((d) => `<path d="${d}" fill="${signal}"/>`).join("")
    ),
    ...[...boxes.values()].map(({ node, x: nx, y: ny, w: nw, h: nh }) => {
      const core = node.kind === "core";
      const size = 66;
      const box = core
        ? `fill="${text}"`
        : node.kind === "external"
          ? `fill="${ground}" stroke="${muted}" stroke-width="3" stroke-dasharray="9 7"`
          : `fill="${surface}" stroke="${muted}" stroke-opacity=".6" stroke-width="3"`;
      return (
        `<rect x="${nx}" y="${ny}" width="${nw}" height="${nh}" rx="14" ${box}/>` +
        `<path transform="translate(${nx + (nw - size) / 2} ${ny + (nh - size) / 2}) scale(${size / ICON_SIZE})" d="${icons[node.icon]}" fill="${core ? ink : text}"/>`
      );
    }),
    `</g>`,
  ].join("\n");
}
