// Opens book files: EPUB, CBZ, PDF and text. Files are untrusted: nothing of them reaches the app but what is rebuilt here.
//
// Book with pictures: { kind: "pages", title, author, language, direction, count, toc: [{ title, page }], page(i, { width }), size(i), spread(i), free(i), close() }
//   page and toc[].page count from 0. page() gives a fresh element each time; free(i) empties it. spread(i): "left" | "right" | "center" | "" as the file wants it.
// Book with text: { kind: "text", title, author, language, direction, vertical, count, length(i), toc: [{ title, section, anchor, level }], section(i), resolve(href, from), close() }
//   level counts from 0. length(i): characters, and 200 for every picture. All ids are prefixed with "ebook-", in anchors as well ("" is the start of the section).
// What section(i).el (div.ebook) holds instead of the book's CSS:
//   data-align="center|right|start", data-tcy (digits upright in a vertical line), data-em="sesame|dot|circle", data-i, data-b, data-u, data-caps, data-indent="1..20" (em), data-break (new page)
//   a[data-href] with href="#": hand data-href to resolve(). data-type="noteref" is the mark of a note, data-type="footnote" the note.
//   img has its real width and height; [data-full] is a whole-page picture, [data-gaiji] one character as a picture (1em).
// Errors have a code: "drm" (locked), "broken" (cannot be read).
const MB = 1048576;
const MOST_TEXT = 32 * MB, MOST_ALL = 256 * MB, MOST_PICTURE = 128 * MB, MOST_KEPT = 200 * MB; // one text file, all of them, one picture, pictures kept by a text book
const MOST_DOTS = 24e6, PICTURE_DOTS = 3e8, DEEP = 150, PICTURE_WEIGHT = 200;
const ID = "ebook-";
const fail = (code, text) => Object.assign(new Error(text), { code });
const broken = (text) => fail("broken", text);
const within = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const asBlob = (x) => x instanceof Blob ? x : new Blob([x]);
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const plain = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const nameTitle = (name) => plain(String(name ?? "").split(/[\\/]/).at(-1).replace(/\.\w{2,5}$/, "").replace(/_/g, " "));

/** Runs fn over the list, n at a time, in order of the list. */
async function pool(list, n, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); } }));
  return out;
}

// ---- ZIP ----
async function inflate(blob, most, cut) {
  const reader = blob.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      if (size > most) { reader.cancel().catch(() => {}); if (cut) break; throw broken("unpacks to more than it says"); }
    }
  } catch (error) { throw error.code ? error : broken("packed data is damaged"); }
  return new Blob(parts);
}
const legacyName = (raw) => {
  for (const code of ["utf-8", "shift_jis"]) try { return new TextDecoder(code, { fatal: true }).decode(raw); } catch { /* next */ }
  return new TextDecoder("windows-1252").decode(raw);
};
const fold = (path) => path.normalize("NFC").toLowerCase();
const unescape = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
/** Reads only the list of files; the files themselves come when they are asked for. */
export async function openZip(data) {
  const blob = asBlob(data), tailAt = Math.max(0, blob.size - 65557), tail = await bytesOf(blob.slice(tailAt)), v = new DataView(tail.buffer);
  let e = tail.length - 22;
  while (e >= 0 && !(v.getUint32(e, true) === 0x06054b50 && e + 22 + v.getUint16(e + 20, true) <= tail.length)) e--;
  if (e < 0) throw broken("not a ZIP file");
  const count = v.getUint16(e + 10, true), size = v.getUint32(e + 12, true), at = v.getUint32(e + 16, true);
  if (count === 0xffff || size === 0xffffffff || at === 0xffffffff) throw broken("ZIP64 is not supported");
  const before = tailAt + e - size - at; // bytes in front of the archive
  if (before < 0 || size > 64 * MB) throw broken("damaged ZIP directory");
  const dir = await bytesOf(blob.slice(before + at, before + at + size)), d = new DataView(dir.buffer), entries = new Map(), folded = new Map();
  for (let p = 0, n = 0; n < count; n++) {
    if (p + 46 > dir.length || d.getUint32(p, true) !== 0x02014b50) throw broken("damaged ZIP directory");
    const flags = d.getUint16(p + 8, true), long = d.getUint16(p + 28, true), raw = dir.subarray(p + 46, p + 46 + long);
    const name = (flags & 2048 ? new TextDecoder().decode(raw) : legacyName(raw)).replace(/\\/g, "/").replace(/^(\.?\/)+/, "");
    const entry = { name, locked: !!(flags & 1), method: d.getUint16(p + 10, true), packed: d.getUint32(p + 20, true), size: d.getUint32(p + 24, true), at: before + d.getUint32(p + 42, true) };
    if (name && !name.endsWith("/")) { entries.set(name, entry); folded.set(fold(name), entry); }
    p += 46 + long + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  async function packed(entry) {
    if (entry.locked) throw fail("drm", "locked with a password");
    const h = new DataView(await blob.slice(entry.at, entry.at + 30).arrayBuffer());
    if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw broken("damaged ZIP entry");
    const from = entry.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    if (from + entry.packed > blob.size) throw broken("ZIP file ends too early");
    return blob.slice(from, from + entry.packed);
  }
  const find = (path) => entries.get(path) ?? entries.get(unescape(path)) ?? folded.get(fold(path)) ?? folded.get(fold(unescape(path))) ?? null;
  return {
    names: [...entries.keys()], find, entries,
    /** A stored file stays a slice of the big one and costs no memory. */
    async blob(entry, most = MOST_PICTURE) {
      if (entry.size > most) throw broken("file is too large");
      const part = await packed(entry);
      if (entry.method === 0) return part;
      if (entry.method !== 8) throw broken("unknown packing");
      return inflate(part, entry.size);
    },
    async bytes(entry, most = MOST_TEXT) { return bytesOf(await this.blob(entry, most)); },
    async head(entry, n) {
      const part = await packed(entry);
      return (await bytesOf(entry.method === 8 ? await inflate(part, n, true) : part.slice(0, n))).subarray(0, n);
    },
  };
}

// ---- Text encodings ----
const KANA = /[\u3041-\u30ff]/g, HAN = /[\u3400-\u9fff\uf900-\ufaff]/g;
const hits = (s, re) => s.match(re)?.length ?? 0;
export function decodeText(bytes) {
  const [a, b, c] = bytes;
  if (a === 0xef && b === 0xbb && c === 0xbf) return new TextDecoder().decode(bytes);
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const start = bytes.subarray(0, 65536), zeros = [0, 0];
  for (let i = 0; i < start.length; i++) if (!start[i]) zeros[i % 2]++;
  if (zeros[0] + zeros[1] > start.length / 8) return new TextDecoder(zeros[0] > zeros[1] ? "utf-16be" : "utf-16le").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { /* something older, or damaged */ }
  const high = start.reduce((n, x) => n + (x > 127), 0), tryOut = (code) => new TextDecoder(code).decode(start), bad = (s) => hits(s, /\ufffd/g);
  if (bad(tryOut("utf-8")) < high * 0.05) return new TextDecoder().decode(bytes);
  for (const code of ["shift_jis", "euc-jp"]) { const s = tryOut(code); if (bad(s) < high * 0.01 + 1 && hits(s, /[\u3041-\u3096]/g) > high * 0.08) return new TextDecoder(code).decode(bytes); }
  for (const code of ["gb18030", "big5"]) { const s = tryOut(code); if (bad(s) < high * 0.01 + 1 && hits(s, HAN) > high * 0.3 && hits(s, /[的一是不了]/g) > high * 0.01) return new TextDecoder(code).decode(bytes); }
  return new TextDecoder("windows-1252").decode(bytes);
}
/** XHTML, OPF and CSS may name their encoding. */
export function decodeMarkup(bytes) {
  if ([0xef, 0xff, 0xfe].includes(bytes[0])) return decodeText(bytes).replace(/^\ufeff/, "");
  const start = new TextDecoder("windows-1252").decode(bytes.subarray(0, 1024));
  const code = (/^\s*<\?xml[^>]*?encoding\s*=\s*["']([\w-]+)/i.exec(start) ?? /<meta[^>]*?charset\s*=\s*["']?([\w-]+)/i.exec(start) ?? /^@charset\s+["']([\w-]+)/i.exec(start))?.[1];
  if (code && !/^utf-?(8|16)/i.test(code)) try { return new TextDecoder(code).decode(bytes); } catch { /* no such encoding */ }
  return decodeText(bytes);
}

// ---- XML. A small forgiving parser for the book's lists; entities of the file are never expanded. ----
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", shy: "\u00ad", copy: "©", reg: "®", trade: "™", deg: "°", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„", laquo: "«", raquo: "»",
  auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", aacute: "á", ccedil: "ç", ntilde: "ñ", iacute: "í", oacute: "ó", uacute: "ú", ocirc: "ô", icirc: "î", acirc: "â", ucirc: "û" };
const entities = (s) => s.includes("&") ? s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w{2,8}));/gi, (all, x, n, word) => {
  if (word) return ENTITY[word] ?? all;
  const code = x ? parseInt(x, 16) : +n;
  return code > 0 && code < 0x110000 && !(code > 0xd7ff && code < 0xe000) ? String.fromCodePoint(code) : "\ufffd";
}) : s;
const VOID = new Set("br hr img meta link input col area base embed param source track wbr".split(" "));
const attrsOf = (source) => {
  const attrs = Object.create(null);
  for (const [, key, , two, one, bare] of source.matchAll(/([^\s=\/"'<>]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attrs[key.toLowerCase()] ??= entities(two ?? one ?? bare ?? "");
  return attrs;
};
/** Nodes are { name, attrs, kids }, names in small letters without a prefix, or strings. */
export function parseXml(text) {
  const root = { name: "#root", attrs: Object.create(null), kids: [] }, open = [root];
  const token = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<!DOCTYPE(?:[^\[<>]*\[[\s\S]{0,20000}?\]\s*>|[^<>]*>)|<\/([^\s>]+)\s*>|<([a-z_][^\s\/>]*)((?:[^<>"']|"[^"<]*"|'[^'<]*')*?)(\/?)>/gi;
  let from = 0;
  const say = (s) => { if (s) open.at(-1).kids.push(s); };
  for (const m of text.matchAll(token)) {
    say(entities(text.slice(from, m.index)));
    from = m.index + m[0].length;
    if (m[1] !== undefined) say(m[1]);
    else if (m[2]) {
      const name = m[2].replace(/^.*:/, "").toLowerCase(), at = open.findLastIndex((n) => n.name === name);
      if (at > 0) open.length = at;
    } else if (m[3]) {
      const node = { name: m[3].replace(/^.*:/, "").toLowerCase(), attrs: attrsOf(m[4]), kids: [] };
      open.at(-1).kids.push(node);
      if (!m[5] && !VOID.has(node.name)) open.push(node);
    }
  }
  say(entities(text.slice(from)));
  return root;
}
/** All nodes below, in the order of the file. */
function* walk(node) {
  const open = [node];
  while (open.length) {
    const n = open.pop();
    if (typeof n === "string") continue;
    if (n !== node) yield n;
    for (let i = n.kids.length - 1; i >= 0; i--) open.push(n.kids[i]);
  }
}
const all = (node, name) => [...walk(node)].filter((n) => n.name === name);
const first = (node, name) => { for (const n of walk(node)) if (n.name === name) return n; return null; };
function textOf(node) {
  let out = "";
  const open = [node];
  while (open.length) { const n = open.pop(); if (typeof n === "string") out += n; else if (n.name !== "rt" && n.name !== "rp") for (let i = n.kids.length - 1; i >= 0; i--) open.push(n.kids[i]); }
  return out;
}
/** A chapter: the strict parser of the browser, then its forgiving one, or our own where there is no browser. */
function parseChapter(source) {
  if (typeof DOMParser === "undefined") return parseXml(source);
  const parser = new DOMParser();
  let doc = parser.parseFromString(source.trimStart(), "application/xhtml+xml");
  if (doc.getElementsByTagName("parsererror").length) doc = parser.parseFromString(source.replace(/^\s*<\?xml[^>]*>/, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"))
    .replace(/<([a-z][\w:.-]*)((?:[^<>"']|"[^"<]*"|'[^'<]*')*?)\/>/gi, (whole, name, rest) => VOID.has(name.toLowerCase()) ? whole : `<${name}${rest}></${name}>`), "text/html");
  const take = (n, deep) => {
    const node = { name: (n.localName ?? "").replace(/^.*:/, "").toLowerCase(), attrs: Object.create(null), kids: [] };
    for (const a of n.attributes ?? []) node.attrs[a.name.toLowerCase()] = a.value;
    for (const k of n.childNodes) {
      if (k.nodeType === 3 || k.nodeType === 4) node.kids.push(k.data);
      else if (k.nodeType === 1) node.kids.push(...deep > DEEP * 2 ? [k.textContent] : [take(k, deep + 1)]);
    }
    return node;
  };
  return { name: "#root", attrs: Object.create(null), kids: doc.documentElement ? [take(doc.documentElement, 0)] : [] };
}

// ---- Paths in the book ----
/** The path a link means, seen from a file of the book. null: it leads outside. */
export function joinPath(from, href) {
  const path = String(href ?? "").trim().replace(/[?#].*$/s, "").replace(/\\/g, "/");
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(path)) return null;
  if (!path) return from;
  const parts = path.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const p of path.split("/")) { if (p === "..") parts.pop(); else if (p && p !== ".") parts.push(p); }
  return parts.join("/");
}
const anchorOf = (href) => { const i = String(href).indexOf("#"); return i < 0 ? "" : unescape(href.slice(i + 1)).trim(); };
const idOf = (id) => id && !/\s/.test(id) && id.length < 300 ? ID + id : "";

// ---- The few things of the book's CSS that carry meaning ----
function meaning(source) {
  const out = {};
  for (const [, key, value] of source.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) {
    const k = key.toLowerCase().replace(/^-(webkit|epub|moz|ms)-/, ""), v = value.toLowerCase().replace("!important", "").trim();
    if (k === "text-align" && /^(center|right|left|start|end|justify)$/.test(v)) out.align = v === "end" ? "right" : v === "center" || v === "right" ? v : "start";
    else if (k === "writing-mode") out.mode = /vertical-rl|tb-rl/.test(v) ? "vertical" : /horizontal|lr-tb/.test(v) ? "horizontal" : undefined;
    else if (k === "text-combine-upright" || k === "text-combine" || k === "text-combine-horizontal") out.tcy = v !== "none";
    else if (k === "text-emphasis-style" || k === "text-emphasis") out.em = v.startsWith("none") ? "" : /circle/.test(v) ? "circle" : /dot/.test(v) ? "dot" : "sesame";
    else if (k === "font-style") out.i = /italic|oblique/.test(v);
    else if (k === "font-weight") out.b = /bold|[6-9]00/.test(v);
    else if (k === "text-decoration" || k === "text-decoration-line") out.u = v.includes("underline");
    else if (k === "font-variant" || k === "font-variant-caps") out.caps = v.includes("small-caps");
    else if (k === "display") out.hide = v === "none";
    else if (/^(page-)?break-before$/.test(k)) out.brk = /always|page|left|right|recto|verso/.test(v);
  }
  return out;
}
/** Rules with tag, class and id, also nested; what else a selector may say is left out. */
export function parseCss(source, rules = [], media = 0) {
  const css = source.replace(/\/\*[\s\S]*?(\*\/|$)/g, " ").replace(/<!--|-->/g, " ");
  for (let p = 0; p < css.length;) {
    const open = css.indexOf("{", p), semi = css.indexOf(";", p);
    if (open < 0) break;
    if (semi >= 0 && semi < open && css.slice(p, semi).trimStart().startsWith("@")) { p = semi + 1; continue; }
    const head = css.slice(p, open).trim();
    let end = open + 1;
    if (head.startsWith("@")) for (let deep = 1; end < css.length && deep; end++) deep += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    else end = (css.indexOf("}", open) + 1) || css.length;
    const body = css.slice(open + 1, end - 1);
    p = end;
    if (head.startsWith("@")) { if (media < 3 && /^@media\s+(all|screen)\s*$/i.test(head)) parseCss(body, rules, media + 1); continue; }
    const does = meaning(body);
    if (!Object.keys(does).length || rules.length > 20000) continue;
    for (const selector of head.split(",")) {
      const parts = selector.trim().replace(/\s*>\s*/g, " >").split(/\s+/).map((part) => {
        const m = /^(>?)([\w-]+|\*)?((?:[.#][^\s.#:>+~\[\]()*]+)*)$/.exec(part);
        return m && (m[2] || m[3]) && { child: !!m[1], tag: m[2] && m[2] !== "*" ? m[2].toLowerCase() : "", id: /#([^.#]+)/.exec(m[3])?.[1], classes: [...m[3].matchAll(/\.([^.#]+)/g)].map((x) => x[1]) };
      });
      if (parts.every(Boolean)) rules.push({ parts, does, weight: parts.reduce((n, x) => n + (x.id ? 1e4 : 0) + x.classes.length * 100 + (x.tag ? 1 : 0), 0) });
    }
  }
  return rules;
}
const fits = (part, node) => (!part.tag || part.tag === node.name) && (!part.id || part.id === node.attrs.id) && part.classes.every((c) => node.classes.includes(c));
function matches(parts, path, i = parts.length - 1, at = path.length - 1) {
  if (!fits(parts[i], path[at])) return false;
  if (!i) return true;
  if (parts[i].child) return at > 0 && matches(parts, path, i - 1, at - 1);
  for (let k = at - 1; k >= 0; k--) if (matches(parts, path, i - 1, k)) return true;
  return false;
}
export function styler(rules) {
  const by = new Map(), key = (r) => { const l = r.parts.at(-1); return l.classes.length ? `.${l.classes[0]}` : l.id ? `#${l.id}` : l.tag || "*"; };
  rules.map((r, i) => ({ ...r, i })).sort((a, b) => a.weight - b.weight || a.i - b.i).forEach((r, rank) => { r.rank = rank; const k = key(r); by.get(k)?.push(r) ?? by.set(k, [r]); });
  /** path: the node and all above it. */
  return (path) => {
    const node = path.at(-1);
    node.classes ??= (node.attrs.class ?? "").split(/\s+/).filter(Boolean);
    const found = [];
    for (const k of new Set(["*", node.name, `#${node.attrs.id}`, ...node.classes.map((c) => `.${c}`)])) for (const r of by.get(k) ?? []) if (matches(r.parts, path)) found.push(r);
    return Object.assign({}, ...found.sort((a, b) => a.rank - b.rank).map((r) => r.does), node.attrs.style ? meaning(node.attrs.style) : null);
  };
}

// ---- Cleaning: only what is on these lists is built again ----
const KEEP = new Set(("p div span em strong i b u s small sub sup br hr h1 h2 h3 h4 h5 h6 ul ol li dl dt dd blockquote pre code kbd samp var cite q abbr dfn ruby rt rp table caption thead tbody tfoot tr th td colgroup col " +
  "figure figcaption a section article aside header footer main nav mark del ins time address wbr bdi bdo").split(" "));
const TURN = { center: "div", tt: "code", strike: "s", big: "span", font: "span", acronym: "abbr", dir: "ul", hgroup: "div" };
const DROP = new Set("script style head title iframe frame frameset embed applet audio video canvas input button select textarea option datalist link meta base template param source track map area dialog portal slot".split(" "));
const MATH = new Set("math mrow mi mo mn ms mtext mspace msup msub msubsup mfrac msqrt mroot munder mover munderover mtable mtr mtd mstyle mpadded mphantom menclose mfenced mmultiscripts mprescripts none semantics".split(" "));
const PICTURE = /\.(jpe?g|png|gif|webp|avif|bmp|svg)$/i, DATA_PICTURE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;
const CJK = "[\\u2e80-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef]", CJK_BREAK = new RegExp(`(${CJK})[ \\t]*\\r?\\n\\s*(?=${CJK})`, "g");
const number = (x, lo, hi) => { const n = parseInt(x, 10); return n >= lo && n <= hi ? n : null; };
const hrefOf = (attrs) => attrs["xlink:href"] ?? attrs.href ?? Object.entries(attrs).find(([k]) => k.endsWith(":href"))?.[1] ?? "";
const vectorSafe = new Set("svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textpath lineargradient radialgradient stop clippath mask pattern marker title desc style".split(" "));
const SVG_CASE = { lineargradient: "linearGradient", radialgradient: "radialGradient", clippath: "clipPath", textpath: "textPath", viewbox: "viewBox", preserveaspectratio: "preserveAspectRatio", gradientunits: "gradientUnits", gradienttransform: "gradientTransform",
  patternunits: "patternUnits", patterntransform: "patternTransform", patterncontentunits: "patternContentUnits", clippathunits: "clipPathUnits", maskunits: "maskUnits", maskcontentunits: "maskContentUnits", markerwidth: "markerWidth", markerheight: "markerHeight", markerunits: "markerUnits", refx: "refX", refy: "refY", textlength: "textLength", lengthadjust: "lengthAdjust", startoffset: "startOffset", spreadmethod: "spreadMethod" };
const quote = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, "");
/** A drawing as text again, without anything that runs or loads. It is only ever shown as an image. */
export function cleanSvg(svg) {
  const safe = (v) => !/url\(\s*["']?\s*(?!["'\s#])|@import|javascript:|\\/i.test(v);
  const write = (n, deep) => {
    if (typeof n === "string") return quote(n);
    if (!vectorSafe.has(n.name) || deep > DEEP) return "";
    if (n.name === "style") { const css = textOf(n); return safe(css) ? `<style>${quote(css)}</style>` : ""; }
    const attrs = Object.entries(n.attrs).filter(([k, v]) => /^[a-z][a-z0-9-]*$/.test(k) && !k.startsWith("on") && k !== "xmlns" && safe(v) && (k !== "href" || v.startsWith("#"))).map(([k, v]) => ` ${SVG_CASE[k] ?? k}="${quote(v)}"`);
    const link = n.name === "use" && !n.attrs.href && hrefOf(n.attrs).startsWith("#") ? ` href="${quote(hrefOf(n.attrs))}"` : "", tag = SVG_CASE[n.name] ?? n.name;
    return `<${tag}${deep ? "" : ' xmlns="http://www.w3.org/2000/svg"'}${attrs.join("")}${link}>${n.kids.map((k) => write(k, deep + 1)).join("")}</${tag}>`;
  };
  return write(svg, 0);
}
function svgSize(svg) {
  const box = (svg.attrs.viewbox ?? "").trim().split(/[\s,]+/).map(Number), w = parseFloat(svg.attrs.width), h = parseFloat(svg.attrs.height), px = (s) => !/%|e[mx]/.test(s ?? "");
  if (box.length === 4 && box[2] > 0 && box[3] > 0) { const scale = w > 0 && px(svg.attrs.width) ? w / box[2] : 1; return { width: box[2] * scale, height: box[3] * scale }; }
  return w > 0 && h > 0 ? { width: w, height: h } : { width: 600, height: 600 };
}
/** Ruby written as rb rb rt rt becomes rb rt rb rt, which every browser sets right. */
function pairRuby(kids) {
  const parts = kids.filter((k) => typeof k !== "string" || k.trim()), flat = parts.flatMap((k) => k.name === "rtc" ? (parts.some((x) => x.name === "rt") ? [] : k.kids.some((x) => x.name === "rt") ? k.kids.filter((x) => x.name) : [{ ...k, name: "rt" }]) : [k]);
  const rb = flat.filter((k) => k.name === "rb"), rt = flat.filter((k) => k.name === "rt");
  if (rb.length < 2 || rb.length !== rt.length || flat.some((k) => !["rb", "rt", "rp"].includes(k.name))) return flat.length < parts.length || parts.some((k) => k.name === "rtc") ? flat : kids;
  return rb.flatMap((b, i) => [b, rt[i]]);
}
/**
 * Book markup in, a tree of { tag, attrs, kids } out that holds nothing but allowed tags and attributes.
 * link(href) says whether a link stays in the book, picture(href) gives the path of a picture in it or null.
 */
export function sanitise(root, { styles = () => ({}), link = () => false, picture = () => null } = {}) {
  const holder = (attrs, kids = []) => ({ tag: "span", attrs, kids });
  function image(href, attrs) {
    const src = DATA_PICTURE.test(href) && href.length < 4 * MB ? href.replace(/\s+/g, "") : picture(href), alt = plain(attrs.alt).slice(0, 1000);
    if (!src) return alt ? [alt] : [];
    const out = { src, alt };
    if (idOf(attrs.id)) out.id = idOf(attrs.id);
    if (/gaiji/i.test(`${attrs.class ?? ""} ${src.slice(0, 300)}`)) out["data-gaiji"] = "";
    return [{ tag: "img", attrs: out, kids: [] }];
  }
  function drawing(node) {
    const inside = all(node, "image").map((n) => image(hrefOf(n.attrs), { alt: node.attrs["aria-label"] ?? textOf(first(node, "title") ?? "") })).flat(), id = idOf(node.attrs.id);
    if (id) inside.unshift(holder({ id }));
    if (all(node, "image").length) { const words = plain(all(node, "text").map(textOf).join(" ")); return words ? [...inside, { tag: "p", attrs: {}, kids: [words] }] : inside; }
    const xml = cleanSvg(node);
    return xml ? [...inside, { tag: "img", attrs: { alt: plain(textOf(first(node, "title") ?? "")).slice(0, 1000), svg: xml, ...svgSize(node) }, kids: [] }] : inside;
  }
  function math(node, deep) {
    if (typeof node === "string") return [node];
    if (node.name === "annotation" || node.name === "annotation-xml" || !MATH.has(node.name) || deep > DEEP) return [];
    const attrs = {};
    for (const k of ["mathvariant", "displaystyle", "stretchy", "columnalign", "linethickness", "display", "accent", "notation", "open", "close"]) if (/^[\w .()[\]{}|-]{1,40}$/.test(node.attrs[k] ?? "")) attrs[k] = node.attrs[k];
    return [{ tag: node.name, math: true, attrs, kids: node.kids.flatMap((k) => math(k, deep + 1)) }];
  }
  function clean(node, path, about) {
    if (typeof node === "string") return [about.pre ? node : node.replace(CJK_BREAK, "$1")];
    const { name, attrs } = node;
    if (path.length > DEEP) return [textOf(node)];
    if (DROP.has(name)) return [];
    if (name === "svg") return drawing(node);
    if (name === "math") return math(node, 0);
    path = [...path, node];
    const css = styles(path), out = {}, id = idOf(attrs.id ?? (name === "a" ? attrs.name : ""));
    if (id) out.id = id;
    if (css.hide || "hidden" in attrs) return id ? [holder({ id })] : [];
    if (name === "img" || name === "image") return image(attrs.src ?? hrefOf(attrs), attrs);
    if (name === "object" && (/^image\//.test(attrs.type ?? "") || PICTURE.test(attrs.data ?? ""))) { const got = image(attrs.data, { ...attrs, alt: textOf(node) }); if (got.length) return got; }
    const said = css.align ?? (name === "center" ? "center" : /^(center|right|left)$/i.test(attrs.align ?? "") ? attrs.align.toLowerCase().replace("left", "start") : null);
    if (said && said !== about.align) out["data-align"] = said;
    const now = { pre: about.pre || name === "pre", align: said ?? about.align };
    const kids = (name === "ruby" ? pairRuby(node.kids) : node.kids).flatMap((k) => clean(k, path, now));
    for (const [flag, key] of [["tcy", "data-tcy"], ["i", "data-i"], ["b", "data-b"], ["u", "data-u"], ["caps", "data-caps"], ["brk", "data-break"]]) if (css[flag]) out[key] = "";
    if (css.em) out["data-em"] = css.em;
    const lang = attrs["xml:lang"] ?? attrs.lang;
    if (/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(lang ?? "")) out.lang = lang;
    if (/^(ltr|rtl|auto)$/i.test(attrs.dir ?? "")) out.dir = attrs.dir.toLowerCase();
    if (attrs.title) out.title = plain(attrs.title).slice(0, 1000);
    const kind = `${attrs["epub:type"] ?? ""} ${attrs.role ?? ""}`;
    if (/\b(doc-)?noteref\b/.test(kind)) out["data-type"] = "noteref"; else if (/\b(doc-)?(footnote|endnote|rearnote)\b/.test(kind)) out["data-type"] = "footnote";
    let tag = Object.hasOwn(TURN, name) ? TURN[name] : KEEP.has(name) ? name : null;
    if (tag === "a") {
      const href = (attrs.href ?? "").trim();
      if (href && link(href)) { out.href = "#"; out["data-href"] = href; } else { tag = "span"; delete out["data-type"]; }
    }
    if (tag === "td" || tag === "th") for (const k of ["colspan", "rowspan"]) { const n = number(attrs[k], 2, 200); if (n) out[k] = n; }
    if (tag === "ol") {
      const n = number(attrs.start, -99999, 99999);
      if (n !== null) out.start = n;
      if (/^[1aAiI]$/.test(attrs.type ?? "")) out.type = attrs.type;
      if ("reversed" in attrs) out.reversed = "";
    }
    if (tag === "li") { const n = number(attrs.value, -99999, 99999); if (n !== null) out.value = n; }
    if (!tag || (tag === "span" && !Object.keys(out).length)) return Object.keys(out).length ? [holder(out, kids)] : kids; // unknown: only what is in it
    return [{ tag, attrs: out, kids: tag === "br" || tag === "hr" || tag === "wbr" || tag === "col" ? [] : kids }];
  }
  const html = root.kids.find((n) => n.name === "html") ?? root, body = html.kids?.find((n) => n.name === "body"), start = body ? [html, body] : [root];
  for (let i = 0; i < start.length; i++) start[i].css = styles(start.slice(0, i + 1));
  const about = { pre: false, align: start.at(-1).css.align ?? start[0].css.align ?? "start" }, id = idOf(body?.attrs.id);
  const kids = root.name === "svg" ? drawing(root) : (body ?? html).kids.flatMap((k) => clean(k, start, about));
  if (id) kids.unshift(holder({ id }));
  const lang = body?.attrs["xml:lang"] ?? body?.attrs.lang ?? html.attrs["xml:lang"] ?? html.attrs.lang;
  return { tag: "div", attrs: { ...(about.align !== "start" && { "data-align": about.align }), ...(/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(lang ?? "") && { lang }) }, kids };
}
/** The cleaned tree as elements of the app's document. pictures: Map from src to { url, width, height }. */
function build(tree, pictures) {
  const make = (n) => {
    if (typeof n === "string") return document.createTextNode(n);
    const el = n.math ? document.createElementNS("http://www.w3.org/1998/Math/MathML", n.tag) : document.createElement(n.tag), { src, svg, ...attrs } = n.attrs;
    if (n.tag === "img") {
      const got = pictures.get(src ?? svg);
      if (!got) return document.createTextNode(attrs.alt ?? "");
      if (got.width) { attrs.width = Math.max(1, Math.round(got.width)); attrs.height = Math.max(1, Math.round(got.height)); }
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      el.draggable = false;
      el.src = got.url;
      return el;
    }
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...n.kids.map(make));
    return el;
  };
  const el = make(tree);
  el.classList.add("ebook");
  return el;
}

// ---- Pictures ----
const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));
export function pictureType(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG") return "image/png";
  if (ascii(b, 0, 3) === "GIF") return "image/gif";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "image/webp";
  if (ascii(b, 4, 8) === "ftyp" && /avi[fs]|mif1/.test(ascii(b, 8, 32))) return "image/avif";
  if (ascii(b, 0, 2) === "BM") return "image/bmp";
  return /^\s*(<\?xml|<!--|<!doctype svg|<svg|<\w+:svg)/i.test(new TextDecoder().decode(b.subarray(0, 300)).replace(/^\ufeff/, "")) ? "image/svg+xml" : null;
}
/** Width and height from the first bytes, as the picture is shown (turned by its EXIF note). null: not in these bytes. */
export function pictureSize(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), type = pictureType(b), size = (width, height) => width > 0 && height > 0 ? { width, height } : null;
  try {
    if (type === "image/png") return size(v.getUint32(16), v.getUint32(20));
    if (type === "image/gif") return size(v.getUint16(6, true), v.getUint16(8, true));
    if (type === "image/bmp") return size(v.getInt32(18, true), Math.abs(v.getInt32(22, true)));
    if (type === "image/webp") {
      const kind = ascii(b, 12, 16), three = (p) => b[p] | b[p + 1] << 8 | b[p + 2] << 16;
      if (kind === "VP8X") return size(three(24) + 1, three(27) + 1);
      if (kind === "VP8L") { const n = v.getUint32(21, true); return size((n & 16383) + 1, (n >>> 14 & 16383) + 1); }
      return size(v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383);
    }
    if (type === "image/avif") {
      let best = null;
      for (let p = 0; p + 16 <= b.length; p++) if (b[p] === 105 && ascii(b, p, p + 4) === "ispe") { const s = size(v.getUint32(p + 8), v.getUint32(p + 12)); if (s && !(best?.width > s.width)) best = s; }
      return best;
    }
    if (type === "image/jpeg") for (let p = 2, turned = false; p + 9 < b.length;) {
      if (b[p] !== 0xff) { p++; continue; }
      const mark = b[p + 1];
      if (mark === 0xff) { p++; continue; }
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) { const h = v.getUint16(p + 5), w = v.getUint16(p + 7); return turned ? size(h, w) : size(w, h); }
      if (mark === 0xe1 && ascii(b, p + 4, p + 8) === "Exif") try {
        const t = p + 10, small = ascii(b, t, t + 2) === "II", dir = t + v.getUint32(t + 4, small);
        for (let i = 0, n = v.getUint16(dir, small); i < n; i++) if (v.getUint16(dir + 2 + i * 12, small) === 0x112) turned = v.getUint16(dir + 10 + i * 12, small) > 4;
      } catch { /* cut off: it is the right way up */ }
      p += mark === 0 || mark === 1 || (mark >= 0xd0 && mark <= 0xd9) ? 2 : 2 + v.getUint16(p + 2);
    }
  } catch { /* too short */ }
  return null;
}
async function measure(zip, entry) {
  const b = await zip.head(entry, 65536);
  if (pictureType(b) === "image/svg+xml") { const svg = first(parseXml(decodeMarkup(await zip.bytes(entry))), "svg"); return svg && svgSize(svg); }
  return pictureSize(b) ?? (entry.size > b.length ? pictureSize(await zip.head(entry, MB)) : null);
}
/** A blob with an honest type. Whatever is no picture throws. */
async function pictureBlob(zip, entry) {
  const head = await zip.head(entry, 65536), type = pictureType(head), size = type && pictureSize(head);
  if (!type || (size && size.width * size.height > PICTURE_DOTS)) throw broken("not a picture");
  if (type === "image/svg+xml") {
    const svg = first(parseXml(decodeMarkup(await zip.bytes(entry))), "svg"), inside = svg && all(svg, "image").map((n) => zip.find(joinPath(entry.name, hrefOf(n.attrs)) ?? "")).find((x) => x && x !== entry && !/\.svg$/i.test(x.name));
    if (inside) return pictureBlob(zip, inside); // a drawing that only wraps a photo
    if (!svg) throw broken("not a picture");
    return new Blob([cleanSvg(svg)], { type });
  }
  return (await zip.blob(entry)).slice(0, undefined, type);
}
async function show(url, code = "broken") {
  const el = new Image();
  el.draggable = false;
  el.alt = "";
  await new Promise((good, bad) => { el.onload = good; el.onerror = () => bad(fail(code, "picture cannot be shown")); el.src = url; });
  await el.decode?.().catch(() => {}); // sharp at once when it is put in place
  return { el, width: el.naturalWidth || 600, height: el.naturalHeight || 600 };
}
/** A page of a picture book that has only words, such as the imprint. */
function drawText(text, { width, height }) {
  const el = document.createElement("canvas"), pen = el.getContext("2d"), font = Math.round(width / 32), edge = width / 10;
  el.width = width;
  el.height = height;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = "#222";
  pen.font = `${font}px serif`;
  let y = edge + font;
  for (const line of text.split("\n")) {
    let row = "";
    const put = () => { pen.fillText(row.trim(), edge, y); y += font * 1.6; row = ""; };
    for (const word of line.match(new RegExp(`${CJK}|\\s+|(?:(?!${CJK})\\S)+`, "g")) ?? []) { if (pen.measureText(row + word).width > width - 2 * edge && row) put(); row += word; }
    if (row) put();
  }
  return { el, width, height };
}
/** sources: [{ entry, spread } | { text, spread }] */
async function pictureBook(zip, sources, about, { quick } = {}) {
  const sizes = new Array(sources.length).fill(null), kept = new Map();
  let closed = false;
  const middle = () => { const s = sizes.filter(Boolean).sort((a, b) => a.height / a.width - b.height / b.width)[Math.floor(sizes.filter(Boolean).length / 2)]; return s ? { width: 1200, height: Math.round(within(1200 * s.height / s.width, 800, 2400)) } : { width: 1200, height: 1700 }; };
  const known = quick ? null : pool(sources, 8, async (s, i) => { if (s.entry && !closed) sizes[i] ??= await measure(zip, s.entry).catch(() => null); });
  if (known) await Promise.race([known, new Promise((r) => setTimeout(r, 1500))]); // a huge book opens before all is measured
  function forget(i) {
    const old = kept.get(i);
    kept.delete(i);
    old?.then((url) => URL.revokeObjectURL(url), () => {});
  }
  return {
    kind: "pages", ...about, count: sources.length,
    size: (i) => sizes[i] ?? null,
    spread: (i) => sources[i]?.spread ?? "",
    async page(i) {
      const s = sources[i];
      if (closed || !s) throw broken("no such page");
      if (!s.entry) { const got = drawText(s.text, middle()); sizes[i] = { width: got.width, height: got.height }; return got; }
      if (!kept.has(i)) kept.set(i, pictureBlob(zip, s.entry).then((blob) => URL.createObjectURL(blob)));
      const made = kept.get(i);
      try {
        const got = await show(await made);
        sizes[i] = { width: got.width, height: got.height };
        return got;
      } catch (error) { if (kept.get(i) === made) forget(i); throw error.code ? error : broken("picture cannot be read"); }
    },
    free: forget,
    close() { closed = true; for (const i of [...kept.keys()]) forget(i); },
    cover: async () => { const s = sources.find((x) => x.entry); return s ? pictureBlob(zip, s.entry) : null; },
  };
}

// ---- EPUB ----
const FONT_LOCK = /^http:\/\/(www\.idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC)$/, FONT = /\.(otf|ttf|ttc|woff2?|dfont)$/i;
const isRtl = (lang) => /^(ar|he|iw|fa|ur|yi|ps|sd|ug|dv)\b/i.test(lang);
async function checkLock(zip) {
  if (zip.find("META-INF/sinf.xml")) throw fail("drm", "locked book");
  const entry = zip.find("META-INF/encryption.xml");
  if (!entry) return;
  for (const n of all(parseXml(decodeMarkup(await zip.bytes(entry))), "encrypteddata")) {
    const how = first(n, "encryptionmethod")?.attrs.algorithm ?? "", what = unescape(first(n, "cipherreference")?.attrs.uri ?? "");
    if (!FONT_LOCK.test(how) && !FONT.test(what)) throw fail("drm", "locked book");
  }
}
/** The package file: what the book is, its files and their order. */
export function parseOpf(source, path) {
  const root = parseXml(source), meta = first(root, "metadata") ?? root, manifest = first(root, "manifest"), spine = first(root, "spine"), items = new Map();
  for (const n of manifest ? all(manifest, "item") : []) {
    const href = joinPath(path, n.attrs.href);
    if (href && n.attrs.id) items.set(n.attrs.id.trim(), { id: n.attrs.id.trim(), path: href, type: (n.attrs["media-type"] ?? "").toLowerCase(), properties: ` ${n.attrs.properties ?? ""} ` });
  }
  const metas = all(meta, "meta"), named = (key) => plain(metas.find((m) => (m.attrs.name ?? m.attrs.property ?? "").toLowerCase() === key)?.attrs.content ?? textOf(metas.find((m) => (m.attrs.property ?? "").toLowerCase() === key) ?? ""));
  const refines = (n, key) => plain(textOf(metas.find((m) => n.attrs.id && m.attrs.refines === `#${n.attrs.id}` && m.attrs.property === key) ?? ""));
  const titles = all(meta, "title").filter((n) => plain(textOf(n))), people = all(meta, "creator").filter((n) => plain(textOf(n)));
  const writers = people.filter((n) => /^aut$/i.test(n.attrs["opf:role"] ?? n.attrs.role ?? refines(n, "role")));
  const order = (spine ? all(spine, "itemref") : []).flatMap((n) => {
    const item = items.get((n.attrs.idref ?? "").trim());
    if (!item) return [];
    const side = / (?:rendition:)?page-spread-(left|right|center) /.exec(` ${n.attrs.properties ?? ""} `)?.[1] ?? "", fixed = / rendition:layout-(pre-paginated|reflowable) /.exec(` ${n.attrs.properties ?? ""} `)?.[1];
    return [{ ...item, linear: !/^no$/i.test(n.attrs.linear ?? ""), spread: side, fixed }];
  });
  const lead = order.findIndex((x) => x.linear), list = lead < 0 ? order : [...order.filter((x, i) => x.linear || i < lead), ...order.filter((x, i) => !x.linear && i > lead)]; // side matter after the book, a cover in front stays
  const mode = named("primary-writing-mode").toLowerCase(), coverId = named("cover");
  const guide = all(root, "reference").map((n) => ({ kind: (n.attrs.type ?? "").toLowerCase(), title: plain(n.attrs.title), href: n.attrs.href ?? "" }));
  return {
    title: plain(textOf(titles.find((n) => refines(n, "title-type") === "main") ?? titles[0] ?? "")),
    author: (writers.length ? writers : people).map((n) => plain(textOf(n))).filter((x, i, a) => a.indexOf(x) === i).slice(0, 5).join(", "),
    language: plain(textOf(all(meta, "language")[0] ?? "")).replace("_", "-"),
    progression: /^(ltr|rtl)$/i.exec(spine?.attrs["page-progression-direction"] ?? "")?.[1].toLowerCase() ?? "",
    mode, fixed: named("rendition:layout") === "pre-paginated" || /^(true|yes)$/i.test(named("fixed-layout")) || /comic|manga/i.test(named("book-type")),
    items, order: list, guide,
    nav: [...items.values()].find((x) => x.properties.includes(" nav "))?.path ?? null,
    ncx: items.get(spine?.attrs.toc ?? "")?.path ?? [...items.values()].find((x) => x.type === "application/x-dtbncx+xml")?.path ?? null,
    cover: ([...items.values()].find((x) => x.properties.includes(" cover-image ")) ?? items.get(coverId) ?? [...items.values()].find((x) => coverId && x.path.endsWith(coverId)))?.path ?? null,
  };
}
/** -> [{ title, href, level }] */
export function parseNav(source) {
  const root = parseXml(source), navs = all(root, "nav"), nav = navs.find((n) => /\btoc\b/.test(n.attrs["epub:type"] ?? "")) ?? navs.find((n) => !n.attrs["epub:type"] || n.attrs.role === "doc-toc"), out = [];
  const list = (ol, level) => {
    for (const li of ol.kids) {
      if (li.name !== "li") continue;
      const label = li.kids.find((k) => k.name === "a" || k.name === "span") ?? first({ kids: li.kids.filter((k) => k.name !== "ol") }, "a"), sub = li.kids.find((k) => k.name === "ol"), title = label && (plain(textOf(label)) || plain(label.attrs.title));
      if (title) out.push({ title, href: label.attrs.href ?? "", level });
      if (sub && level < 8) list(sub, level + 1);
    }
  };
  const ol = nav && first(nav, "ol");
  if (ol) list(ol, 0);
  return out.map((x, i) => x.href ? x : { ...x, href: out.slice(i + 1).find((y) => y.href)?.href ?? "" }).filter((x) => x.href); // a heading without a link leads to its first chapter
}
export function parseNcx(source) {
  const map = first(parseXml(source), "navmap"), out = [];
  const list = (node, level) => {
    for (const n of node.kids) {
      if (n.name !== "navpoint") continue;
      const title = plain(textOf(first(n, "navlabel") ?? "")), href = n.kids.find((k) => k.name === "content")?.attrs.src;
      if (title && href) out.push({ title, href, level });
      if (level < 8) list(n, level + 1);
    }
  };
  if (map) list(map, 0);
  return out;
}
/** What a chapter weighs, without building it: characters, and the pictures in it. */
export function scan(source) {
  const body = source.slice(Math.max(0, source.search(/<(?:\w+:)?body\b/i))).replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<((?:\w+:)?(?:script|style))\b[^<>]*?(?:\/>|>[\s\S]*?(?:<\/\1\s*>|$))/gi, ""), pictures = [];
  for (const m of body.matchAll(/<(?:\w+:)?(img|image|object)\b((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>/gi)) {
    const attrs = attrsOf(m[2].replace(/\/$/, "")), href = m[1].toLowerCase() === "img" ? attrs.src : m[1].toLowerCase() === "object" ? (PICTURE.test(attrs.data ?? "") ? attrs.data : "") : hrefOf(attrs);
    if (href) pictures.push(href);
  }
  if (!pictures.length) for (const [, , url] of source.matchAll(/background(?:-image)?\s*:[^;"'}:]{0,200}url\(\s*(["']|&quot;|&#39;)?([^)"'&]+)/gi)) pictures.push(entities(url.trim())); // pages painted as a background
  const text = entities(body.replace(/<(?:\w+:)?(rt|rp|title|desc)\b[^>]*>[\s\S]{0,4000}?<\/(?:\w+:)?\1\s*>/gi, "").replace(/<\/?(?:\w+:)?(?:p|div|h\d|li|br|tr)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")).replace(/[ \t\r\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  return { chars: text.length, text, pictures, kana: hits(text.slice(0, 20000), KANA) };
}
async function openEpub(blob, name, options) {
  const zip = await openZip(blob);
  await checkLock(zip);
  const read = async (path) => { const entry = path && zip.find(path); return entry ? decodeMarkup(await zip.bytes(entry)) : ""; };
  const roots = all(parseXml(await read("META-INF/container.xml")), "rootfile").map((n) => joinPath("", n.attrs["full-path"])).filter((p) => p && zip.find(p));
  const opfPath = roots[0] ?? zip.names.find((n) => /\.opf$/i.test(n));
  if (!opfPath) throw broken("no package file");
  const opf = parseOpf(await read(opfPath), zip.find(opfPath).name), isPage = (x) => /html/.test(x.type) || /\.x?html?$/i.test(x.path) || /\.xml$/i.test(x.path) && !/ncx|svg/.test(x.type), isPicture = (x) => /^image\//.test(x.type) || PICTURE.test(x.path);
  let docs = opf.order.filter((x) => (isPage(x) || isPicture(x)) && zip.find(x.path));
  if (!docs.length) docs = [...opf.items.values()].filter((x) => isPage(x) && !x.properties.includes(" nav ") && zip.find(x.path)).map((x) => ({ ...x, linear: true, spread: "" }));
  if (!docs.length) docs = zip.names.filter((n) => /\.x?html?$/i.test(n)).sort(natural).map((path) => ({ path, type: "application/xhtml+xml", properties: " ", linear: true, spread: "" }));
  if (!docs.length || docs.length > 20000) throw broken("the book has no pages");
  docs = docs.map((x) => ({ ...x, entry: zip.find(x.path) })).filter((x, i, a) => a.findIndex((y) => y.entry === x.entry) === i);
  if (docs.reduce((n, x) => n + (isPage(x) ? x.entry.size : 0), 0) > MOST_ALL) throw broken("the book is too large");

  const picturePath = (from, href) => { const entry = zip.find(joinPath(from, href) ?? "\0"); return entry && !/\.(x?html?|css|js|opf|ncx)$/i.test(entry.name) ? entry.name : null; };
  const cssFiles = new Map(); // path -> rules
  async function cssOf(path, deep = 0) {
    if (cssFiles.has(path)) return cssFiles.get(path);
    const rules = [];
    cssFiles.set(path, rules);
    try {
      const source = await read(path);
      for (const [, url] of source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/gi)) if (deep < 4) for (const rule of await cssOf(joinPath(path, url) ?? "", deep + 1)) rules.push(rule);
      parseCss(source, rules);
    } catch { /* a style that cannot be read is no reason to stop */ }
    return rules;
  }
  const stylers = new Map(); // the same set of style files for most chapters
  async function stylesFor(source, path) {
    const sheets = [...source.slice(0, 65536).matchAll(/<(?:\w+:)?link\b((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>/gi)].map((m) => attrsOf(m[1].replace(/\/$/, ""))).filter((a) => /stylesheet/i.test(a.rel ?? "") && !/alternate/i.test(a.rel)).map((a) => joinPath(path, a.href)).filter(Boolean);
    const own = [...source.slice(0, 262144).matchAll(/<style\b[^<>]*>([\s\S]*?)(?:<\/style\s*>|$)/gi)].map((m) => m[1]).join("\n"), key = `${sheets.join("\n")}\0${own}`;
    if (!stylers.has(key)) {
      const rules = [];
      for (const s of sheets) for (const rule of await cssOf(s)) rules.push(rule);
      stylers.set(key, styler(parseCss(own, rules)));
    }
    return stylers.get(key);
  }
  /** Which way the lines of a chapter run: html, body and the first box around it all. */
  async function modeOf(source, path) {
    const styles = await stylesFor(source, path), up = [];
    let mode;
    for (const tag of ["html", "body", "div"]) {
      const m = new RegExp(`<(?:\\w+:)?${tag}\\b((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>`, "i").exec(source);
      if (!m) continue;
      up.push({ name: tag, attrs: attrsOf(m[1]), kids: [] });
      mode = styles(up).mode ?? mode;
    }
    return mode;
  }
  let kana = 0;
  const vote = { vertical: 0, horizontal: 0, none: 0 }, stats = await pool(docs, 6, async (doc) => {
    if (!isPage(doc)) return { chars: 0, text: "", heading: "", pictures: [doc.entry.name] };
    const source = decodeMarkup(await zip.bytes(doc.entry)), s = scan(source);
    kana += s.kana;
    if (s.chars) vote[await modeOf(source, doc.entry.name) ?? "none"] += s.chars;
    const heading = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i.exec(source)?.[1] ?? "";
    return { chars: s.chars, text: s.chars < 3000 ? s.text : "", heading: plain(entities(heading.replace(/<rt\b[\s\S]*?<\/rt>/gi, "").replace(/<[^>]*>/g, " "))).slice(0, 200), pictures: [...new Set(s.pictures.map((h) => picturePath(doc.entry.name, h)).filter(Boolean))] };
  });
  const language = opf.language && !/^(und|zxx)/i.test(opf.language) ? opf.language : kana > 50 ? "ja" : "", japanese = /^ja/i.test(language);
  const about = { title: opf.title || nameTitle(name), author: opf.author, language };

  // Contents: nav, NCX, guide, or the headings of the chapters
  const index = new Map(docs.map((d, i) => [d.entry, i]));
  const lead = (from, href) => { const path = joinPath(from, href), i = path === null ? undefined : index.get(zip.find(path)); return i === undefined ? null : { section: i, anchor: idOf(anchorOf(href)) }; };
  let toc = [];
  for (const [path, parse] of [[opf.nav, parseNav], [opf.ncx, parseNcx]]) {
    if (toc.length || !path || !zip.find(path)) continue;
    toc = parse(await read(path).catch(() => "")).map((x) => ({ ...lead(zip.find(path).name, x.href), title: x.title, level: x.level })).filter((x) => x.section !== undefined);
  }
  if (!toc.length) toc = opf.guide.filter((x) => x.title).map((x) => ({ ...lead(opfPath, x.href), title: x.title, level: 0 })).filter((x) => x.section !== undefined);
  if (toc.length < 2) { const heads = stats.flatMap((s, section) => s.heading ? [{ title: s.heading, section, anchor: "", level: 0 }] : []); if (heads.length > toc.length) toc = heads; }

  const pictures = stats.reduce((n, s) => n + s.pictures.length, 0), chars = stats.reduce((n, s) => n + s.chars, 0), navDoc = opf.nav && zip.find(opf.nav), illustrated = stats.filter((s, i) => s.pictures.length || docs[i].entry === navDoc).length;
  const fixed = opf.fixed || docs.filter((d) => d.fixed === "pre-paginated").length > docs.length / 2;
  const cover = async () => {
    for (const path of [opf.cover, ...opf.guide.filter((x) => x.kind === "cover").map((x) => joinPath(opfPath, x.href)), docs[stats.findIndex((s) => s.pictures.length)]?.entry.name]) {
      const entry = path && zip.find(path);
      if (!entry) continue;
      const i = index.get(entry), at = i >= 0 && isPage(docs[i]) ? stats[i].pictures[0] : entry.name;
      if (at && !/html?$/i.test(at)) try { return await pictureBlob(zip, zip.find(at)); } catch { /* the next one */ }
    }
    return null;
  };
  if (pictures && (pictures > 1 || !chars) && chars / pictures < (fixed ? 120 : 60) && illustrated >= docs.length * 0.6) {
    const sources = [], starts = [];
    stats.forEach((s, i) => {
      starts[i] = sources.length;
      s.pictures.forEach((path, k) => sources.push({ entry: zip.find(path), spread: k ? "" : docs[i].spread }));
      if (!s.pictures.length && s.chars && docs[i].entry !== navDoc) sources.push({ text: s.text, spread: docs[i].spread });
    });
    const direction = opf.progression || (/-rl$/.test(opf.mode) || japanese || isRtl(language) ? "rtl" : "ltr");
    return { ...await pictureBook(zip, sources, { ...about, direction, toc: toc.map((x) => ({ title: x.title, page: Math.min(starts[x.section], sources.length - 1) })) }, options), cover };
  }

  const vertical = opf.mode ? opf.mode.startsWith("vertical") : vote.vertical > vote.horizontal || (japanese && opf.progression === "rtl" && !vote.horizontal);
  const direction = opf.progression || (vertical || /-rl$/.test(opf.mode) || isRtl(language) ? "rtl" : "ltr");
  const loader = pictureStore(zip);
  let closed = false;
  return {
    kind: "text", ...about, direction, vertical, count: docs.length, toc, chars, cover,
    length: (i) => stats[i] ? stats[i].chars + stats[i].pictures.length * PICTURE_WEIGHT : 0,
    async section(i) {
      const doc = docs[i];
      if (closed || !doc) throw broken("no such section");
      let tree;
      if (isPage(doc)) {
        const source = decodeMarkup(await zip.bytes(doc.entry)), styles = await stylesFor(source, doc.entry.name);
        tree = sanitise(parseChapter(source), { styles, link: (href) => !!this.resolve(href, i), picture: (href) => picturePath(doc.entry.name, href) });
      } else tree = { tag: "div", attrs: {}, kids: [{ tag: "img", attrs: { src: doc.entry.name, alt: "" }, kids: [] }] };
      return finish(tree, loader, { language, alone: !stats[i].chars });
    },
    resolve(href, from) { return docs[from] ? lead(docs[from].entry.name, href) : null; },
    close() { closed = true; loader.close(); },
  };
}
/** Pictures of a text book as blob: addresses, the same picture only once; the oldest go when there are too many. */
function pictureStore(zip) {
  const kept = new Map();
  let used = 0, closed = false;
  async function make(src, size) {
    try {
      if (src.startsWith("data:")) return { url: src, bytes: 0, ...pictureSize(Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0))) };
      const drawn = src.startsWith("<svg"), entry = drawn ? null : zip?.find(src), blob = drawn ? new Blob([src], { type: "image/svg+xml" }) : entry && await pictureBlob(zip, entry);
      if (!blob || closed) return null;
      return { url: URL.createObjectURL(blob), bytes: blob.size, ...(size ?? await measure(zip, entry)) };
    } catch { return null; }
  }
  const drop = (src) => { const old = kept.get(src); kept.delete(src); old?.then((x) => { if (!x) return; used -= x.bytes; URL.revokeObjectURL(x.url); }); };
  return {
    async load(images) {
      const now = new Set(images.map((n) => n.attrs.src ?? n.attrs.svg)), out = new Map();
      await pool(images, 6, async ({ attrs }) => {
        const src = attrs.src ?? attrs.svg, had = kept.get(src) ?? make(src, attrs.svg && { width: attrs.width, height: attrs.height }).then((x) => { used += x?.bytes ?? 0; return x; });
        kept.delete(src);
        kept.set(src, had); // to the end: used last
        const got = await had;
        if (got) out.set(src, got);
      });
      for (const src of [...kept.keys()]) { if (used < MOST_KEPT) break; if (!now.has(src)) drop(src); await 0; }
      return out;
    },
    close() { closed = true; for (const src of [...kept.keys()]) drop(src); },
  };
}
const inLine = new Set("span em strong i b u s small sub sup a ruby cite q code figcaption".split(" "));
async function finish(tree, loader, { language, alone }) {
  const images = [], look = (n, above) => { if (typeof n === "string") return; if (n.tag === "img") images.push({ n, above }); else for (const k of n.kids) look(k, n); };
  look(tree, null);
  const pictures = await loader.load(images.map((x) => x.n));
  for (const { n, above } of images) {
    const got = pictures.get(n.attrs.src ?? n.attrs.svg), beside = above?.kids.some((k) => baseText(k).trim() && (typeof k === "string" || inLine.has(k.tag)));
    if (got?.width && beside && got.width <= 128 && got.height <= 128 && got.width / got.height < 1.6 && got.height / got.width < 1.6) n.attrs["data-gaiji"] = "";
    if (!("data-gaiji" in n.attrs) && got && (alone ? Math.min(got.width, got.height) > 300 : !beside && got.width >= 600 && got.height >= 800)) n.attrs["data-full"] = "";
  }
  const el = build(tree, pictures);
  if (language && !el.lang) el.lang = language;
  if (isRtl(el.lang)) el.dir = "rtl";
  return { el };
}

// ---- CBZ ----
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
/** 2 before 10, folder by folder. */
export function natural(a, b) {
  const x = a.split("/"), y = b.split("/");
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if ((i === x.length - 1) !== (i === y.length - 1)) return i === x.length - 1 ? -1 : 1; // files before the folders beside them
    const d = collator.compare(x[i], y[i]) || (x[i] < y[i] ? -1 : x[i] > y[i] ? 1 : 0);
    if (d) return d;
  }
  return x.length - y.length;
}
const junk = (name) => /(^|\/)(__MACOSX|\.[^/]*|Thumbs\.db|desktop\.ini)(\/|$)/i.test(name);
async function openCbz(blob, name, options) {
  const zip = await openZip(blob), files = zip.names.filter((n) => !junk(n)).sort(natural), images = files.filter((n) => /\.(jpe?g|png|gif|webp|avif|bmp)$/i.test(n));
  if (images.length < 30) { // a ZIP around one book, as Aozora Bunko hands out its texts
    const books = files.filter((n) => /\.(txt|epub|pdf)$/i.test(n)), text = books.find((n) => /\.txt$/i.test(n) && zip.find(n).size > 20000), only = !images.length && books.length === 1 ? books[0] : text;
    if (only) { const inner = await zip.blob(zip.find(only), MOST_ALL), title = only.split("/").at(-1); return /\.txt$/i.test(only) ? openText(inner, title, zip) : /\.pdf$/i.test(only) ? openPdf(inner, title) : openEpub(inner, title, options); }
  }
  if (!images.length) throw broken("no pictures in it");
  if (zip.find(images[0]).locked) throw fail("drm", "locked with a password");
  const infoFile = files.find((n) => /(^|\/)ComicInfo\.xml$/i.test(n)), info = infoFile ? parseXml(await zip.bytes(zip.find(infoFile), MB).then(decodeMarkup).catch(() => "")) : { kids: [] }, get = (key) => plain(textOf(first(info, key) ?? ""));
  const language = get("languageiso"), manga = get("manga").toLowerCase(), series = [get("series"), get("number")].filter(Boolean).join(" ");
  const folder = (n) => n.split("/").slice(0, -1).join("/"), folders = new Set(images.map(folder)), marks = new Map(all(info, "page").filter((n) => n.attrs.bookmark).map((n) => [+n.attrs.image, plain(n.attrs.bookmark)]));
  const toc = marks.size ? [...marks].filter(([page]) => page >= 0 && page < images.length).sort((a, b) => a[0] - b[0]).map(([page, title]) => ({ title, page }))
    : folders.size > 1 ? images.flatMap((n, page) => !page || folder(n) !== folder(images[page - 1]) ? [{ title: folder(n).split("/").at(-1) || nameTitle(name), page }] : []) : [];
  const own = get("title"), title = own && series ? `${series}: ${own}` : own || series || nameTitle(name);
  return pictureBook(zip, images.map((n) => ({ entry: zip.find(n) })), { title, author: get("writer"), language, direction: manga === "yesandrighttoleft" || (manga === "yes" && /^ja/i.test(language)) ? "rtl" : "ltr", toc }, options);
}

// ---- Text files, also with the marks of Aozora Bunko ----
const el = (tag, attrs, ...kids) => ({ tag, attrs, kids });
const half = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const baseText = (n) => typeof n === "string" ? n : n.tag === "rt" ? "" : n.kids.map(baseText).join("");
const RUNS = [/[\u3400-\u9fff\uf900-\ufaff々仝〆〇ヶ\u{20000}-\u{3ffff}〓]+$/u, /[\u3041-\u3096ゝゞ]+$/, /[\u30a1-\u30ffー]+$/, /[Ａ-Ｚａ-ｚΑ-Ωα-ωА-Яа-я－]+$/, /[\w&#;.,'’À-ɏ-]+$/];
const EMPHASIS = /傍点|圏点|ばつ傍点/, dots = (word) => /丸|まる|蛇の目|二重/.test(word) ? "circle" : /黒ゴマ|白ゴマ|ゴマ/.test(word) || word === "傍点" ? "sesame" : "dot";
/** What a word of a note does to the text it stands for. */
function markFor(word) {
  if (EMPHASIS.test(word)) return ["span", { "data-em": dots(word) }];
  if (/傍線|下線|波線|破線|鎖線/.test(word)) return ["u", {}];
  if (/太字|ゴシック/.test(word)) return ["b", {}];
  if (/斜体|イタリック/.test(word)) return ["i", {}];
  if (/縦中横/.test(word)) return ["span", { "data-tcy": "" }];
  if (/上付き|行右小書き/.test(word)) return ["sup", {}];
  if (/下付き|行左小書き/.test(word)) return ["sub", {}];
  return null;
}
const HEAD = { 大: "h2", 中: "h3", 小: "h4" };
function jis(note) { // ［＃…、1-13-21］: row and cell of JIS X 0208, which the browser can decode; the rarer planes have no table here
  const uni = /U\+([\da-f]{4,6})/i.exec(note);
  if (uni && parseInt(uni[1], 16) < 0x110000 && !/^d[89a-f]/i.test(uni[1])) return String.fromCodePoint(parseInt(uni[1], 16));
  const m = /(?:^|[^\d])1-(\d{1,2})-(\d{1,2})$/.exec(half(note));
  if (!m || /第[34]水準/.test(half(note))) return "";
  if (+m[1] === 2 && +m[2] === 22) return "〻";
  const s = new TextDecoder("euc-jp").decode(new Uint8Array([+m[1] + 160, +m[2] + 160]));
  return s.includes("\ufffd") ? "" : s;
}
/** One line of Aozora text -> { kids, head, indent, align, page, open, close } */
export function aozoraLine(line) {
  const out = { kids: [] }, stack = [];
  let kids = out.kids;
  const push = (x) => { if (typeof x === "string" && typeof kids.at(-1) === "string") kids[kids.length - 1] += x; else if (x !== "") kids.push(x); };
  /** Wraps the last characters, which must read as word. */
  function wrap(word, tag, attrs) {
    let i = kids.length, text = "";
    while (i > 0 && text.length < word.length) text = baseText(kids[--i]) + text;
    if (!text.endsWith(word)) return false;
    const over = text.length - word.length;
    if (over && typeof kids[i] !== "string") return false;
    if (over) { kids.splice(i, 1, kids[i].slice(0, over), kids[i].slice(over)); i++; }
    kids.push(el(tag, attrs, ...kids.splice(i)));
    return true;
  }
  function note(text) {
    const n = half(text), plainHead = /(大|中|小)見出し/.exec(n)?.[1];
    let m;
    if (/^改(ページ|頁|丁|見開き|段)/.test(n)) out.page = true;
    else if ((m = /^ここから(?:.*?)(\d+)字下げ/.exec(n))) out.open = { indent: +m[1] };
    else if (/^ここから.*(地付き|字上げ)/.test(n)) out.open = { align: "right" };
    else if (/^ここから/.test(n)) out.open = plainHead ? { head: HEAD[plainHead] } : { mark: markFor(n) };
    else if (/^ここで.*終わり/.test(n)) out.close = true;
    else if ((m = /^(?:天から)?(\d+)字下げ/.exec(n))) out.indent = +m[1];
    else if (/^地付き|^地から/.test(n)) out.align = "right";
    else if ((m = /^「(.+)」[はに](?:「[^」]*」の)?(.+)$/.exec(text))) {
      const what = markFor(m[2]);
      if (plainHead && /見出し/.test(m[2])) out.head = HEAD[plainHead];
      else if (what) wrap(m[1], ...what);
      else if ((m = /^「(.+)」[はに]「(.+)」の(?:ルビ|注記)/.exec(text))) wrap(m[1], "ruby", {}) && kids.at(-1).kids.push(el("rt", {}, m[2]));
    } else if ((m = /^(.+)終わり$/.exec(text)) && stack.length) kids = stack.pop();
    else if (/見出し$/.test(n) && plainHead) { out.head = HEAD[plainHead]; }
    else if (/^(挿絵|.*（[^）]+\.(png|jpe?g|gif))/i.test(text) && (m = /（([^）、]+\.(?:png|jpe?g|gif))/i.exec(text))) push(el("img", { src: m[1], alt: text.split("（")[0] }));
    else { const what = markFor(n); if (what) { const box = el(what[0], what[1]); kids.push(box); stack.push(kids); kids = box.kids; } }
  }
  for (const [, gaiji, comment, ruby, bar, text] of line.matchAll(/※［＃([^］]*)］|［＃([^］]*)］|《([^》]*)》|([｜|](?=[^《》]*《))|([^※［《｜|]+|[\s\S])/g)) {
    if (gaiji !== undefined) { const c = jis(gaiji); push(c || el("span", { title: gaiji.split("、")[0] }, "〓")); }
    else if (comment !== undefined) note(comment);
    else if (bar) kids.push({ mark: true, kids: [] });
    else if (ruby !== undefined) {
      const at = kids.findLastIndex((k) => k.mark);
      let base = null;
      if (at >= 0) { base = kids.splice(at).slice(1); }
      else if (typeof kids.at(-1) === "string") {
        const last = kids.at(-1), m = RUNS.map((re) => re.exec(last)).find(Boolean);
        if (m) { kids[kids.length - 1] = last.slice(0, m.index); if (!kids.at(-1)) kids.pop(); base = [m[0]]; }
      } else if (kids.at(-1)?.tag === "span") base = [kids.pop()];
      if (base?.length && ruby) kids.push(el("ruby", {}, ...base, el("rt", {}, ruby))); else for (const b of base ?? [`《${ruby}》`]) push(b);
    } else push(text);
  }
  return out;
}
const MOST_SECTION = 40000;
/** Text -> { title, author, language, vertical, sections: [{ title, kids, chars }], toc } */
export function parseText(source, name = "") {
  const text = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").replace(/[\0-\x08\x0e-\x1f]/g, ""), start = text.slice(0, 60000), dense = start.replace(/\s/g, "").length || 1;
  const kana = hits(start, KANA), language = kana > dense * 0.1 ? "ja" : hits(start, HAN) > dense * 0.3 ? "zh" : hits(start, /[\uac00-\ud7af]/g) > dense * 0.3 ? "ko" : hits(start, /[\u0590-\u05ff]/g) > dense * 0.3 ? "he" : hits(start, /[\u0600-\u06ff]/g) > dense * 0.3 ? "ar" : "";
  const sections = [], toc = [];
  let kids = [], chars = 0, title = nameTitle(name), author = "";
  const cut = () => { if (kids.some((k) => baseText(k).trim() || first({ kids: [k].map(asNode) }, "img"))) sections.push({ kids, chars }); kids = []; chars = 0; };
  const asNode = (n) => typeof n === "string" ? n : { name: n.tag, kids: n.kids.map(asNode) };
  const put = (node) => { kids.push(node); chars += baseText(node).length; };
  const heading = (words, level) => toc.push({ title: words.slice(0, 200), section: sections.length, anchor: `${ID}h${toc.length}`, level });
  if (language === "ja" && (/［＃[^］]+］/.test(text) || /[\u3400-\u9fff々〆ヶ]《[\u3041-\u30ff]+》|｜[^《\n]+《/.test(start))) {
    let lines = text.split("\n");
    const rule = /^-{20,}\s*$/, a = lines.findIndex((l) => rule.test(l)), top = lines.slice(0, a >= 0 && a < 20 ? a : 12), head = top.slice(0, top.findIndex((l, i) => i && !l.trim()) + 1 || top.length).filter((l) => l.trim());
    const bare = (l) => baseText({ kids: aozoraLine(l).kids }).trim();
    if (head.length > 1 && head.length < 8 && head.every((l) => l.length < 60)) {
      title = bare(head[0]);
      author = bare(head.slice(1).findLast((l) => !/(訳|編|校訂)$/.test(l.trim())) ?? head.at(-1));
      lines = lines.slice(lines.indexOf(head.at(-1)) + 1);
      put(el("h1", {}, ...aozoraLine(head[0]).kids));
      for (const l of head.slice(1)) put(el("p", { "data-align": "right" }, ...aozoraLine(l).kids));
    }
    const b = lines.findIndex((l) => rule.test(l)), c = b < 0 || b > 20 ? -1 : lines.findIndex((l, i) => i > b && rule.test(l));
    if (c > 0 && c < 80) lines.splice(b, c - b + 1); // explains the marks that are shown as they should look here
    const blocks = [];
    for (const line of lines) {
      if (/^底本[：:]/.test(line)) { cut(); blocks.length = 0; }
      const got = aozoraLine(line), about = Object.assign({}, ...blocks);
      if (got.page) cut();
      if (got.close) blocks.pop();
      if (got.open) blocks.push(got.open);
      if (!got.kids.length && (got.page || got.close || got.open)) continue;
      const tag = got.head ?? about.head, attrs = {}, indent = got.indent ?? about.indent;
      if (indent) attrs["data-indent"] = within(indent, 1, 20);
      if (got.align ?? about.align) attrs["data-align"] = got.align ?? about.align;
      let inside = got.kids.map((k) => k.mark ? "｜" : k);
      const words = inside.map(baseText).join("").trim();
      if (about.mark && words) inside = [el(about.mark[0], about.mark[1], ...inside)];
      if (tag && words) {
        const level = +tag[1] - 2;
        if ((level === 0 && chars > 400) || (level === 1 && chars > 12000)) cut();
        heading(words, level);
        put(el(tag, { ...attrs, id: toc.at(-1).anchor }, ...inside));
      } else {
        if (chars > MOST_SECTION) cut();
        put(el("p", attrs, ...(inside.length ? inside : [el("br", {})])));
      }
    }
  } else {
    const said = (key) => plain(new RegExp(`^${key}:[ \\t]*(.+)`, "mi").exec(text.slice(0, 5000))?.[1] ?? "");
    title = said("Title") || title;
    author = said("Author");
    const lines = text.split("\n"), long = lines.filter((l) => l.trim()), beside = lines.filter((l, i) => l.trim() && lines[i + 1]?.trim()).length, sorted = long.map((l) => l.length).sort((x, y) => x - y);
    const wrapped = !/^(ja|zh)/.test(language) && long.length > 5 && beside > long.length * 0.4 && sorted[Math.floor(sorted.length * 0.98)] <= 100; // lines cut by hand, paragraphs between empty lines
    const isHead = /^\s*(?:(?:chapter|kapitel|cap[ií]tulo|capitolo|chapitre|part|teil|book|buch|letter|act|akt)\s+(?:[ivxlcdm]+|\d+|\w+)\b.{0,70}|(?:prolog(?:ue)?|epilog(?:ue)?|preface|vorwort|nachwort|introduction|einleitung|prólogo|epílogo)\.?|第[〇一二三四五六七八九十百千零\d０-９]+[章回话話巻卷部節节幕].{0,40}|[ivxlc]+\.)\s*$/i;
    const paragraph = (block) => {
      const words = plain(block.join(" "));
      if (block.length < 3 && words.length < 90 && isHead.test(words)) {
        if (chars > 400) cut();
        heading(words, 0);
        return put(el("h2", { id: toc.at(-1).anchor }, words));
      }
      if (chars > MOST_SECTION) cut();
      const body = block.length > 1 && (block.slice(0, -1).reduce((n, l) => n + l.length, 0) / (block.length - 1) < 45 || block.every((l) => /^\s{2,}/.test(l)));
      put(el("p", {}, ...(body ? block.flatMap((l, i) => i ? [el("br", {}), l.trim()] : [l.trim()]) : [words]))); // verse keeps its lines
    };
    if (wrapped) { let block = []; for (const l of [...lines, ""]) { if (l.trim()) block.push(l); else if (block.length) { paragraph(block); block = []; } } }
    else for (const l of lines) if (l.trim()) { if (l.length < 90) paragraph([l]); else { if (chars > MOST_SECTION) cut(); put(el("p", {}, l.trimEnd())); } }
  }
  cut();
  if (!sections.length) sections.push({ kids: [], chars: 0 });
  return { title: title || nameTitle(name), author, language, vertical: language === "ja", sections, toc: toc.map((x) => ({ ...x, section: Math.min(x.section, sections.length - 1) })) };
}
async function openText(blob, name, zip = null) {
  if (blob.size > MOST_TEXT) throw broken("the text is too large");
  const { sections, ...book } = parseText(decodeText(await bytesOf(blob)), name), loader = pictureStore(zip);
  const real = (src) => zip?.names.find((n) => n === src || n.endsWith(`/${src}`)) ?? src, fresh = (n) => typeof n === "string" ? n : { ...n, attrs: n.attrs.src ? { ...n.attrs, src: real(n.attrs.src) } : { ...n.attrs }, kids: n.kids.map(fresh) };
  return {
    kind: "text", ...book, direction: book.vertical || isRtl(book.language) ? "rtl" : "ltr", count: sections.length, chars: sections.reduce((n, s) => n + s.chars, 0), cover: async () => null,
    length: (i) => sections[i]?.chars ?? 0,
    section: async (i) => { if (!sections[i]) throw broken("no such section"); return finish(fresh({ tag: "div", attrs: {}, kids: sections[i].kids }), loader, { language: book.language }); },
    resolve: (href, from) => String(href).startsWith("#") && sections[from] ? { section: from, anchor: idOf(anchorOf(href)) } : null,
    close: () => loader.close(),
  };
}

// ---- PDF ----
async function openPdf(blob, name, { quick } = {}) {
  const lib = await import("./pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", document.baseURI).href;
  let closed = false, task, pdf, ratio;
  const range = new lib.PDFDataRangeTransport(blob.size, await bytesOf(blob.slice(0, 65536))); // the rest is read from the file as it is needed
  range.requestDataRange = (from, to) => { blob.slice(from, to).arrayBuffer().then((b) => { if (!closed) range.onDataRange(from, new Uint8Array(b)); }).catch(() => task.destroy()); };
  try {
    task = lib.getDocument({ range, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true, isEvalSupported: false });
    task.onPassword = () => { throw fail("drm", "locked with a password"); };
    pdf = await task.promise;
    ratio = (await pdf.getPage(1)).getViewport({ scale: 1 });
  } catch (error) {
    task?.destroy().catch(() => {});
    throw error?.code === "drm" || error?.name === "PasswordException" ? fail("drm", "locked with a password") : broken("the PDF cannot be read");
  }
  const count = pdf.numPages, sizes = new Array(count).fill(null), drawn = new Map(), shape = (v) => ({ width: v.width, height: v.height });
  sizes[0] = shape(ratio);
  const [meta, prefs, outline] = await Promise.all([pdf.getMetadata().catch(() => null), pdf.getViewerPreferences().catch(() => null), quick ? null : pdf.getOutline().catch(() => null)]), info = meta?.info ?? {}, toc = [];
  async function list(items, level) {
    for (const x of items ?? []) {
      if (toc.length > 2000) return;
      try {
        const dest = typeof x.dest === "string" ? await pdf.getDestination(x.dest) : x.dest, page = typeof dest?.[0] === "object" ? await pdf.getPageIndex(dest[0]) : dest?.[0];
        if (page >= 0 && page < count && plain(x.title)) toc.push({ title: plain(x.title), page, level });
      } catch { /* leads nowhere */ }
      if (level < 6) await list(x.items, level + 1);
    }
  }
  await list(outline, 0);
  if (!quick) (async () => { for (let i = 1; i < count && !closed; i++) sizes[i] ??= shape((await pdf.getPage(i + 1)).getViewport({ scale: 1 })); })().catch(() => {});
  function forget(i) {
    for (const x of drawn.get(i) ?? []) { x.work?.cancel(); x.canvas.width = 0; } // gives the memory back at once
    if (drawn.delete(i) && !closed) pdf.getPage(i + 1).then((page) => { if (!drawn.has(i)) page.cleanup(); }).catch(() => {});
  }
  const book = {
    kind: "pages", title: plain(info.Title) || nameTitle(name), author: plain(info.Author), language: plain(info.Language), direction: prefs?.Direction === "R2L" ? "rtl" : "ltr", count, toc,
    size: (i) => sizes[i] ?? null, spread: () => "", free: forget,
    async page(i, { width = 1200 } = {}) {
      if (closed || !(i >= 0 && i < count)) throw broken("no such page");
      const mine = { canvas: document.createElement("canvas"), work: null };
      drawn.set(i, [...drawn.get(i) ?? [], mine]);
      try {
        const page = await pdf.getPage(i + 1), one = page.getViewport({ scale: 1 }), dots = Math.min(Math.max(1, width), Math.sqrt(MOST_DOTS * one.width / one.height)), viewport = page.getViewport({ scale: dots / one.width });
        sizes[i] = shape(one);
        if (!drawn.get(i)?.includes(mine)) throw Object.assign(fail("gone", "page was let go"), { name: "AbortError" });
        mine.canvas.width = Math.round(viewport.width);
        mine.canvas.height = Math.round(viewport.height);
        mine.work = page.render({ canvasContext: mine.canvas.getContext("2d", { alpha: false }), viewport });
        await mine.work.promise;
        mine.work = null;
        const row = drawn.get(i);
        while (row?.length > 2) row.shift().canvas.width = 0; // the one on show and its sharper follower
        return { el: mine.canvas, width: one.width, height: one.height };
      } catch (error) {
        mine.canvas.width = 0;
        if (drawn.has(i)) drawn.set(i, drawn.get(i).filter((x) => x !== mine));
        if (error?.name === "RenderingCancelledException" || error?.name === "AbortError") throw Object.assign(fail("gone", "page was let go"), { name: "AbortError" });
        throw broken("page cannot be drawn");
      }
    },
    close() { if (closed) return; for (const i of [...drawn.keys()]) forget(i); closed = true; task.destroy().catch(() => {}); },
    cover: async () => { const { el: canvas } = await book.page(0, { width: 400 }); return new Promise((r) => canvas.toBlob(r, "image/png")); },
  };
  return book;
}

// ---- Coming in ----
/** kind: epub | cbz | txt | pdf, data: ArrayBuffer or Blob. A Blob is only read where it is needed. */
export async function openFile(kind, data, name = "", options) {
  const blob = asBlob(data), open = { epub: openEpub, cbz: openCbz, pdf: openPdf, txt: (b, n) => openText(b, n) }[kind];
  if (!open) throw broken("unknown kind of file");
  try { return await open(blob, name, options); } catch (error) { throw error.code ? error : Object.assign(broken(String(error?.message ?? error)), { cause: error }); }
}
async function small(blob) {
  if (!blob || typeof document === "undefined") return null;
  const url = URL.createObjectURL(blob);
  try {
    const { el: img, width, height } = await show(url), w = Math.min(400, width), canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
    canvas.width = Math.round(w);
    canvas.height = Math.round(within(w * height / width, 1, 1600));
    pen.fillStyle = "#fff"; // under what is see-through
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}
/** What the library wants to know about a new book. */
export async function describe(kind, blob, name = "") {
  const book = await openFile(kind, blob, name, { quick: true });
  try {
    const { title, author, language, direction } = book, pages = book.kind === "pages" ? book.count : Math.max(1, Math.ceil(book.chars / (/^(ja|zh)/i.test(language) ? 600 : 1800)));
    return { title, author, language, direction, vertical: !!book.vertical, pages, cover: await small(await book.cover().catch(() => null)) };
  } finally { book.close(); }
}
