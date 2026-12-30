// Pure rules for the writing in notes: formatting, [[links]] between notes and #tags. Every line stands for itself. Tested with node.
const TAG = "[\\p{L}\\p{N}_/-]*\\p{L}[\\p{L}\\p{N}_/-]*"; // at least one letter, so #1 stays a number
const INLINE = new RegExp([
  "`([^`]+)`", "\\[\\[([^\\[\\]|]+)(?:\\|([^\\[\\]]+))?\\]\\]", "\\[([^\\[\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)", "(https?:\\/\\/[^\\s<>]*[^\\s<>.,;:!?)\"'“”])",
  "\\*\\*(\\S(?:.*?\\S)?)\\*\\*", "~~(\\S(?:.*?\\S)?)~~", "(?<![\\p{L}\\p{N}*])\\*(\\S(?:[^*]*?\\S)?)\\*(?![\\p{L}\\p{N}*])", "(?<![\\p{L}\\p{N}_])_(\\S(?:[^_]*?\\S)?)_(?![\\p{L}\\p{N}_])", `(?<![^\\s(])#(${TAG})`,
].join("|"), "gu");

/** The pieces of a line: {type: text, code, link, url, bold, strike, italic or tag}. bold, strike and italic hold pieces themselves. */
export function inline(line) {
  const out = [];
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > at) out.push({ type: "text", text: line.slice(at, m.index) });
    at = m.index + m[0].length;
    const [, code, to, shown, name, href, bare, bold, strike, star, low, tag] = m;
    out.push(code ? { type: "code", text: code } : to ? { type: "link", to: to.trim(), text: (shown || to).trim() } : href ? { type: "url", href, text: name } : bare ? { type: "url", href: bare, text: bare }
      : bold ? { type: "bold", kids: inline(bold) } : strike ? { type: "strike", kids: inline(strike) } : star || low ? { type: "italic", kids: inline(star || low) } : { type: "tag", tag, text: `#${tag}` });
  }
  if (at < line.length) out.push({ type: "text", text: line.slice(at) });
  return out;
}

const BOX = /^(\s*)(?:(?:[-*+]|\d+[.)])\s+)?\[( ?|[xX])\]\s+(.*)$/, ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const deep = (space) => Math.min(6, Math.floor(space.replace(/\t/g, "  ").length / 2));
/** One block for each line: {type: head, box, item, quote, rule, code, text or blank, line, text}. The fences around code are left out. */
export function blocks(text) {
  const out = [];
  let code = false;
  text.split("\n").forEach((raw, line) => {
    let m;
    if (/^\s*```/.test(raw)) code = !code;
    else if (code) out.push({ type: "code", line, text: raw });
    else if (!raw.trim()) out.push({ type: "blank", line, text: "" });
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(raw))) out.push({ type: "head", line, level: m[1].length, text: m[2] });
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(raw)) out.push({ type: "rule", line, text: "" });
    else if ((m = BOX.exec(raw))) out.push({ type: "box", line, deep: deep(m[1]), done: m[2].toLowerCase() === "x", text: m[3] });
    else if ((m = ITEM.exec(raw))) out.push({ type: "item", line, deep: deep(m[1]), mark: /\d/.test(m[2]) ? m[2] : "•", text: m[3] });
    else if ((m = /^\s*>\s?(.*)$/.exec(raw))) out.push({ type: "quote", line, text: m[1] });
    else out.push({ type: "text", line, text: raw });
  });
  return out;
}

const flat = (pieces) => pieces.flatMap((p) => (p.kids ? flat(p.kids) : [p]));
/** The lines without any marks, for the list; empty ones are left out. */
export const plainLines = (text) => blocks(text).map((b) => (b.type === "code" ? b.text : flat(inline(b.text)).map((p) => p.text).join("")).trim()).filter(Boolean);
const pieces = (text) => blocks(text).filter((b) => b.type !== "code").flatMap((b) => flat(inline(b.text)));
export const tagsIn = (text) => [...new Map(pieces(text).filter((p) => p.type === "tag").map((p) => [p.tag.toLowerCase(), p.tag])).values()];
/** A title as it can stand in a link, and the same without regard to case, to compare. */
export const linkable = (title) => title.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();
export const keyOf = (title) => linkable(title).toLowerCase();
export const linksIn = (text) => new Set(pieces(text).filter((p) => p.type === "link").map((p) => keyOf(p.to)));
/** Let every link to one title lead to another. */
export const relink = (text, from, to) => text.replace(/\[\[([^[\]|\n]+)(\|[^[\]\n]+)?\]\]/g, (all, name, shown = "") => (keyOf(name) === keyOf(from) ? `[[${linkable(to)}${shown}]]` : all));

/** Tick or untick the box in a line. */
export const tickLine = (text, line) => text.split("\n").map((x, i) => (i === line ? x.replace(/\[( ?|[xX])\]/, (_, was) => (was.trim() ? "[ ]" : "[x]")) : x)).join("\n");

// ---- Help while writing. A change is {from, to, insert, start, end}: what is replaced by what, and what is marked afterwards. ----
const lineStart = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
/** What Enter does in a list: the next line gets the same mark, and an empty one ends the list. null: nothing special. */
export function nextLine(text, at) {
  const from = lineStart(text, at), line = text.slice(from, at), m = /^(\s*)(?:([-*+]|\d+[.)])(\s+))?(\[(?: ?|[xX])\]\s+)?/.exec(line);
  if (!m[2] && !m[4]) return null;
  if (m[0].length === line.length) return { from, to: at, insert: "", start: from, end: from };
  const mark = m[2] && (/\d/.test(m[2]) ? `${parseInt(m[2], 10) + 1}${m[2].at(-1)}` : m[2]), insert = `\n${m[1]}${mark ? mark + m[3] : ""}${m[4] ? "[ ] " : ""}`;
  return { from: at, to: at, insert, start: at + insert.length, end: at + insert.length };
}
const PREFIX = { head: "# ", item: "- ", box: "- [ ] " };
/** A button of the bar: bold marks the text, link opens one, head, item and box mark whole lines. Pressed again, bold and the lines go back. */
export function format(text, from, to, kind) {
  const marked = text.slice(from, to);
  if (kind === "link") { const insert = marked ? `[[${linkable(marked)}]]` : "[["; return { from, to, insert, start: from + insert.length, end: from + insert.length }; }
  if (kind === "bold") {
    if (text.slice(from - 2, from) === "**" && text.slice(to, to + 2) === "**" && from >= 2) return { from: from - 2, to: to + 2, insert: marked, start: from - 2, end: to - 2 };
    return { from, to, insert: `**${marked}**`, start: from + 2, end: to + 2 };
  }
  const a = lineStart(text, from), stop = text.indexOf("\n", to), b = stop < 0 ? text.length : stop, lines = text.slice(a, b).split("\n"), mark = PREFIX[kind];
  const has = (x) => blocks(x)[0]?.type === kind, all = lines.filter((x) => x.trim()).every(has) && lines.some((x) => x.trim());
  const bare = (x) => x.replace(/^(\s*)(?:#{1,6}\s+|(?:(?:[-*+]|\d+[.)])\s+)?\[(?: ?|[xX])\]\s+|(?:[-*+]|\d+[.)])\s+)/, "$1");
  const insert = lines.map((x) => (lines.length > 1 && !x.trim() ? x : all ? bare(x) : has(x) ? x : bare(x).replace(/^(\s*)/, kind === "head" ? mark : `$1${mark}`))).join("\n");
  const end = a + insert.length;
  return { from: a, to: b, insert, start: lines.length > 1 ? a : end, end };
}
/** What is being typed just before the cursor: a link or a tag. {kind, from, query}, or null */
export function typing(text, at) {
  const line = text.slice(lineStart(text, at), at), link = /\[\[([^[\]|]*)$/.exec(line), tag = !link && new RegExp(`(?<![^\\s(])#([\\p{L}\\p{N}_/-]+)$`, "u").exec(line);
  const m = link || tag;
  return m ? { kind: link ? "link" : "tag", from: at - m[1].length, query: m[1] } : null;
}
