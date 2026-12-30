// Notes: a list on the left, the open note as a sheet on the right. The sheet shows the formatted note; a click into it leads to its text.
// What is typed is kept at once. The rules are in logic.mjs and markdown.mjs.
import * as L from "./logic.mjs";
import * as M from "./markdown.mjs";
import { locale, tr } from "./i18n.mjs";
import { btn, h, icon, iconBtn } from "./dom.mjs";

const $ = (id) => document.getElementById(id);
const FRESH = ""; // the sheet of a note that is not written yet; it joins the list with its first letter
const ui = { open: null, query: "", tag: "", reading: false, writing: false, before: null }; // reading: on a narrow window the sheet covers the list. before: the title when writing began

const nameOf = (memo) => L.memoTitle(memo) || tr("Neue Notiz");
/** The time for today, else the day. */
function when(app, { changed }) {
  if (!changed) return "";
  const date = new Date(changed), day = L.isoDay(date), now = app.today();
  if (day === now) return new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit" }).format(date);
  return app.fmt(day, { day: "numeric", month: "short", ...(day.slice(0, 4) !== now.slice(0, 4) && { year: "numeric" }) });
}
const find = (app) => app.state.memos.find((x) => x.id === ui.open);

// ---- The list ----
function rows(app) {
  const found = L.memoList(app.state.memos, ui.query, ui.tag);
  if (!found.length) return [h("p", { class: "soft none" }, ui.query.trim() ? tr("Keine Notiz gefunden.") : tr("Noch keine Notizen."))];
  return found.map((memo) => btn([h("span", { class: "grow" }, h("b", null, nameOf(memo)), h("small", null, h("span", { class: "num" }, when(app, memo)), ` ${L.memoPreview(memo)}`)), memo.pinned && icon("pin")].filter(Boolean),
    () => open(app, memo.id), null, { "aria-current": memo.id === ui.open ? "true" : null }));
}
const pick = (app, tag) => { ui.tag = ui.tag.toLowerCase() === tag.toLowerCase() ? "" : tag; redraw(app); };
function tags(app) {
  const all = L.memoTags(app.state.memos);
  if (!all.some(([tag]) => tag.toLowerCase() === ui.tag.toLowerCase())) ui.tag = "";
  return all.map(([tag, n]) => btn([`#${tag}`, h("span", { class: "num" }, String(n))], () => pick(app, tag), null, { "aria-pressed": String(tag.toLowerCase() === ui.tag.toLowerCase()) }));
}
function redraw(app) {
  if (!$("memos")) return;
  $("memo-tags").replaceChildren(...tags(app)); // first: it drops a tag that is gone
  $("memos").replaceChildren(...rows(app));
}

function open(app, id) {
  settle(app);
  Object.assign(ui, { open: id, reading: true, writing: id === FRESH });
  app.render();
  if (id === FRESH) $("memo-title")?.focus();
}
/** Follow a link; one that leads nowhere yet starts the note. */
function follow(app, name) {
  let memo = L.memoNamed(app.state.memos, name);
  const fresh = !memo;
  if (fresh) { memo = { id: app.uid(), title: name, text: "", pinned: false, changed: Date.now() }; app.state.memos.push(memo); app.keep(); }
  Object.assign(ui, { query: "", tag: "" });
  open(app, memo.id);
  if (fresh) $("memo")?.focus();
}

// ---- Writing ----
/** Writing is over for now: if the note is called something else, the links to it follow. */
function settle(app) {
  const memo = find(app), before = ui.before;
  ui.before = null;
  if (memo && before !== null && L.memoRenamed(app.state.memos, memo, before)) app.keep();
}
function begin(app) { const memo = find(app); if (memo) ui.before ??= L.memoTitle(memo); }
/** The field was left. Drawing the page anew and another window in front do not count. */
const left = (app) => setTimeout(() => {
  if (["memo", "memo-title"].includes(document.activeElement?.id)) return;
  settle(app);
  if (ui.writing) { ui.writing = false; body(app); }
});
function write(app) {
  let memo = find(app);
  const title = $("memo-title").value, text = $("memo")?.value ?? memo?.text ?? "";
  if (!memo) { // new, or deleted elsewhere while it was being written here
    if (!title && !text) return;
    memo = { id: app.uid(), title: "", text: "", pinned: false, changed: 0 };
    app.state.memos.push(memo);
    ui.open = memo.id;
    ui.query = $("memo-search").value = ui.tag = ""; // so that it is seen in the list
    $("memo-acts").replaceChildren(...acts(app));
  }
  Object.assign(memo, { title, text, changed: Date.now() });
  app.keep();
  redraw(app);
}
/** Put a change into the field in a way that Ctrl+Z can take back. */
function change(app, { from, to, insert, start, end }) {
  const area = $("memo");
  area.focus();
  area.setSelectionRange(from, to);
  if (from !== to || insert) document.execCommand(insert ? "insertText" : "delete", false, insert); // fires "input"
  area.setSelectionRange(start, end);
  suggest(app);
}
const hold = { onpointerdown: (e) => e.preventDefault() }; // a click on these leaves the cursor in the text
/** Notes or tags that fit what is being typed after [[ or #. */
function offers(app) {
  const area = $("memo"), now = area && area.selectionStart === area.selectionEnd && M.typing(area.value, area.selectionStart);
  if (!now) return [];
  const key = now.query.trim().toLowerCase(), own = find(app);
  const names = now.kind === "link" ? L.memoList(app.state.memos).filter((x) => x !== own).map((x) => M.linkable(L.memoTitle(x))) : L.memoTags(app.state.memos).map(([tag]) => tag).filter((tag) => tag.toLowerCase() !== key);
  return [...new Set(names)].filter((x) => x && (now.kind === "link" ? x.toLowerCase().includes(key) : x.toLowerCase().startsWith(key))).slice(0, 6).map((name) => ({ kind: now.kind, name, take: () => {
    const at = area.selectionStart, link = now.kind === "link", insert = link ? `${name}]]` : `${name} `, to = link && area.value.slice(at, at + 2) === "]]" ? at + 2 : at;
    change(app, { from: now.from, to, insert, start: now.from + insert.length, end: now.from + insert.length });
  } }));
}
const suggest = (app) => $("memo-offers")?.replaceChildren(...offers(app).map((x) => btn(x.kind === "tag" ? `#${x.name}` : x.name, x.take, null, hold)));
function keys(app, e) {
  if (e.isComposing) return;
  const area = e.target, { selectionStart: from, selectionEnd: to, value } = area, plainKey = !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
  let now = null;
  if (e.key === "Escape") { area.blur(); return; }
  if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === "b") now = M.format(value, from, to, "bold");
  else if (plainKey && ["Enter", "Tab"].includes(e.key)) {
    const [first] = offers(app);
    if (first && (e.key === "Tab" || first.kind === "link")) { e.preventDefault(); first.take(); return; }
    if (e.key === "Enter" && from === to) now = M.nextLine(value, from);
  }
  if (now) { e.preventDefault(); change(app, now); }
}
const TOOLS = () => [["head", h("b", null, "H"), tr("Überschrift")], ["bold", h("b", null, "B"), tr("Fett")], ["item", icon("list"), tr("Liste")], ["box", icon("box"), tr("Zum Abhaken")], ["link", icon("link"), tr("Mit einer Notiz verknüpfen")]];

/** Lead from the formatted note to its text, with the cursor at the end of that line. */
function edit(app, line = Infinity) {
  const memo = find(app);
  ui.writing = true;
  body(app);
  const area = $("memo"), at = (memo?.text ?? "").split("\n").slice(0, line + 1).join("\n").length;
  area.focus();
  area.setSelectionRange(at, at);
}

// ---- The formatted note ----
function pieces(app, list) {
  return list.map((p) => {
    if (p.type === "text") return p.text;
    if (p.type === "code") return h("code", null, p.text);
    if (p.type === "url") return h("a", { href: p.href, target: "_blank", rel: "noreferrer" }, p.text);
    if (p.type === "tag") return btn(p.text, () => { ui.reading = false; if (ui.tag.toLowerCase() !== p.tag.toLowerCase()) ui.tag = p.tag; app.render(); }, "memotag");
    if (p.type === "link") { const there = L.memoNamed(app.state.memos, p.to); return btn(p.text, () => follow(app, p.to), `memolink ${there ? "" : "new"}`, { title: there ? null : tr("Diese Notiz gibt es noch nicht. Ein Klick legt sie an.") }); }
    return h({ bold: "strong", strike: "s", italic: "em" }[p.type], null, pieces(app, p.kids));
  });
}
function block(app, b) {
  const line = { "data-line": b.line }, text = () => pieces(app, M.inline(b.text));
  if (b.type === "blank") return h("div", { class: "blank", ...line });
  if (b.type === "rule") return h("hr", line);
  if (b.type === "code") return h("div", { class: "codeline", ...line }, b.text || "\u00a0");
  if (b.type === "head") return h(`h${Math.min(6, b.level + 1)}`, { class: `l${Math.min(3, b.level)}`, ...line }, text());
  if (b.type === "quote") return h("blockquote", line, text());
  if (b.type === "text") return h("p", line, text());
  const tick = () => { const memo = find(app); if (!memo) return; memo.text = M.tickLine(memo.text, b.line); memo.changed = Date.now(); app.commit(); };
  const el = h("div", { class: `item ${b.done ? "ticked" : ""}`, ...line }, b.type === "box" ? h("input", { type: "checkbox", checked: b.done, "aria-label": M.plainLines(b.text)[0] || tr("Zum Abhaken"), onchange: tick }) : h("span", { class: "memo-marker" }, b.mark), h("div", { class: "grow" }, text()));
  el.style.setProperty("--deep", b.deep);
  return el;
}
/** The sheet below its title: the text while writing, else the formatted note with the notes that link to it. */
function sheet(app) {
  const memo = find(app), text = memo?.text ?? "";
  if (ui.writing || !text.trim()) {
    const again = () => suggest(app);
    return [h("textarea", { id: "memo", value: text, placeholder: tr("Schreib einfach los …"), "aria-label": tr("Notiz"), oninput: () => { write(app); again(); }, onfocus: () => { ui.writing = true; begin(app); }, onblur: () => left(app), onkeydown: (e) => keys(app, e), onkeyup: again, onclick: again }),
      h("footer", { class: "memotools" }, TOOLS().map(([kind, sign, name]) => btn(sign, () => { const a = $("memo"); change(app, M.format(a.value, a.selectionStart, a.selectionEnd, kind)); }, "quiet round", { "aria-label": name, title: name, ...hold })), h("div", { id: "memo-offers" }))];
  }
  const view = h("div", { id: "memo-view", onclick: (e) => {
    if (e.target.closest("a, button, input") || !getSelection().isCollapsed) return;
    const line = e.target.closest("[data-line]")?.dataset.line;
    edit(app, line === undefined ? Infinity : Number(line));
  } }, M.blocks(text).map((b) => block(app, b)));
  const from = L.memosLinking(app.state.memos, memo);
  return [view, from.length > 0 && h("footer", { class: "memoback" }, h("span", { class: "soft" }, tr("Verlinkt von")), from.map((x) => btn([icon("notizen"), h("span", null, nameOf(x))], () => open(app, x.id), "chip")))].filter(Boolean);
}
function body(app) {
  if (!$("memo-body")) return;
  const at = $("memo-view")?.scrollTop;
  $("memo-body").replaceChildren(...sheet(app));
  if (at && $("memo-view")) $("memo-view").scrollTop = at;
  $("memo-acts").replaceChildren(...acts(app));
}
function acts(app) {
  const memo = find(app);
  return memo ? [ui.writing ? btn([icon("check"), tr("Fertig")], () => { document.activeElement?.blur(); left(app); }, "main") : btn([icon("pen"), tr("Bearbeiten")], () => edit(app)),
    iconBtn("pin", memo.pinned ? tr("Nicht mehr anheften") : tr("Oben anheften"), () => { const now = find(app); if (now) { now.pinned = !now.pinned; app.commit(); } }, `quiet round ${memo.pinned ? "on" : ""}`),
    iconBtn("bin", tr("Löschen"), () => { const now = find(app); if (now) app.remove("memos", [now], () => { Object.assign(ui, { open: null, reading: false, writing: false, before: null }); }); })].map((el) => { el.addEventListener("pointerdown", hold.onpointerdown); return el; }) : [];
}

export function notesPage(app) {
  if (ui.open !== FRESH && !find(app)) Object.assign(ui, { open: L.memoList(app.state.memos)[0]?.id ?? FRESH, writing: false, before: null });
  const search = h("input", { id: "memo-search", type: "search", value: ui.query, placeholder: tr("Suchen"), "aria-label": tr("Notizen durchsuchen"), oninput: () => { ui.query = search.value; redraw(app); } });
  const title = h("input", { id: "memo-title", value: find(app)?.title ?? "", placeholder: tr("Titel"), "aria-label": tr("Titel"), autocomplete: "off", oninput: () => write(app), onfocus: () => begin(app), onblur: () => left(app),
    onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); edit(app); } } });
  const scrolled = $("memo-view")?.scrollTop, same = $("memo-body")?.dataset.memo === ui.open;
  if (scrolled && same) requestAnimationFrame(() => { if ($("memo-view")) $("memo-view").scrollTop = scrolled; });
  const bar = h("div", { id: "memo-tags" }, tags(app));
  return [app.head(tr("Notizen"), btn(tr("Neue Notiz"), () => open(app, FRESH), "main")),
    h("div", { class: `memos ${ui.reading ? "opened" : ""}` },
      h("section", { class: "panel memolist", "aria-label": tr("Notizen") }, search, bar, h("div", { id: "memos" }, rows(app))),
      h("section", { class: "panel memosheet" },
        h("header", null, iconBtn("left", tr("Zurück"), () => { ui.reading = false; app.render(); }, "quiet round back"), title, h("div", { id: "memo-acts" }, acts(app))),
        h("div", { id: "memo-body", "data-memo": ui.open }, sheet(app))))];
}
