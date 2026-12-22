// Liquid Glass: the edge of a glass surface bends what lies behind it, like a lens.
// Every size needs its own displacement map. It is drawn once and then reused.
const NS = "http://www.w3.org/2000/svg";
const EDGE = 26; // width of the bent edge in pixels
const PULL = 60; // how far the edge reaches inwards for its picture
const LIMIT = 40; // sizes to remember
const filters = new Map();
let defs;

function make(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** Red is the shift to the side, green the shift up or down; the middle value means none. */
function drawMap(w, h, radius) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w / 2); // half the size is enough for a soft edge
  canvas.height = Math.ceil(h / 2);
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0, i = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1, i += 4) {
      const px = x * 2 + 1 - w / 2, py = y * 2 + 1 - h / 2;
      const qx = Math.abs(px) - w / 2 + radius, qy = Math.abs(py) - h / 2 + radius;
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const depth = radius - out - Math.min(Math.max(qx, qy), 0); // distance to the edge
      let nx = 0, ny = 0;
      if (out > 0) { nx = Math.max(qx, 0) / out; ny = Math.max(qy, 0) / out; } else if (qx > qy) nx = 1; else ny = 1;
      const bend = Math.max(0, 1 - Math.max(0, depth) / EDGE) ** 2;
      image.data[i] = 128 - 127 * bend * nx * Math.sign(px);
      image.data[i + 1] = 128 - 127 * bend * ny * Math.sign(py);
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function filterFor(w, h, radius) {
  const id = `glass-${w}-${h}-${radius}`;
  if (filters.has(id)) return id;
  if (!defs) {
    defs = make("svg", { width: 0, height: 0, "aria-hidden": "true", class: "glass-maps" });
    document.body.append(defs);
  }
  if (filters.size >= LIMIT) { // forget the oldest that no surface uses any more
    const inUse = [...document.querySelectorAll(".glass")].map((el) => el.dataset.glass);
    for (const [old, el] of filters) if (filters.size >= LIMIT && !inUse.includes(old)) { el.remove(); filters.delete(old); }
  }
  const filter = make("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
  filter.append(make("feImage", { href: drawMap(w, h, radius), x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "map" }),
    make("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: PULL, xChannelSelector: "R", yChannelSelector: "G" }));
  defs.append(filter);
  filters.set(id, filter);
  return id;
}

const sizes = new ResizeObserver((entries) => {
  for (const { target: el } of entries) {
    if (!el.isConnected) { sizes.unobserve(el); continue; }
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) continue;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    el.dataset.glass = filterFor(w, h, Math.round(radius));
    el.style.setProperty("--lens", `url(#${el.dataset.glass})`);
  }
});

/** Turn elements into glass. Repeating it for the same element does no harm. */
export function glass(...elements) {
  for (const el of elements) {
    if (!el || el.classList.contains("glass")) continue;
    el.classList.add("glass");
    sizes.observe(el);
  }
}
