// ---- Building elements. Text is always set as text, never as HTML. ----
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "checked" || k === "value" || k === "disabled") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export const btn = (text, onclick, cls, extra) => h("button", { type: "button", class: cls, onclick, ...extra }, text);
const ICONS = {
  heute: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2.5v1.5M12 20v1.5M2.5 12H4M20 12h1.5M5.3 5.3l1 1M17.7 17.7l1 1M5.3 18.7l1-1M17.7 6.3l1-1",
  deadlines: "M6 21V4M6 4.5c4-2 7 2 12 0v9c-5 2-8-2-12 0",
  todos: "M4 6.5l1.5 1.5L8 5M4 16.5l1.5 1.5L8 15M12 7h8M12 17h8",
  plan: "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M4 10h16M8 3v4M16 3v4",
  sprachen: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18",
  tippen: "M5 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M7 10.5h.01M10.4 10.5h.01M13.7 10.5h.01M17 10.5h.01M8.5 14h7",
  instrument: "M9 17.5V5.5l10-2v12M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  buecher: "M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13C17 4.5 14 5 12 6.5M12 6.5v13",
  einkauf: "M3 4h2.5l2.5 11h10l2-8H6.3M9.5 19.5h.01M16.5 19.5h.01",
  vorsaetze: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z",
  sport: "M3.5 10v4M6.5 7.5v9M6.5 12h11M17.5 7.5v9M20.5 10v4", gym: "M3.5 10v4M6.5 7.5v9M6.5 12h11M17.5 7.5v9M20.5 10v4",
  lauf: "M14.8 3.4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M6.5 10.5l3.2-2.7 3.8 1.4-2.8 4.6 3.6 2.4-1.2 4.8M13.5 9.2l1.8 2.9h3.2M10 15.2L8.2 18H4.5",
  boulder: "M3.5 19.5l5.6-12.5 3.6 2.2 2.6-4.7 5.2 15zM9.1 7l2 6.2-2.6 6.3M15.3 4.5l-1.7 8 2.4 7",
  ideen: "M9.5 17.5h5M10.5 20.5h3M9.5 17.5c0-2.5-3-3.8-3-7.5a5.5 5.5 0 0 1 11 0c0 3.7-3 5-3 7.5",
  apps: "M5.5 4.5h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1M14.5 4.5h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1M5.5 13.5h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1M16.5 13.5v6M13.5 16.5h6",
  muse: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M8.5 11h.01M12 11h.01M15.5 11h.01",
  daten: "M12 4c4 0 7 1.1 7 2.5S16 9 12 9 5 7.9 5 6.5 8 4 12 4M5 6.5v11C5 18.9 8 20 12 20s7-1.1 7-2.5v-11M5 12c0 1.4 3 2.5 7 2.5s7-1.1 7-2.5",
  notizen: "M7 4h10a2 2 0 0 1 2 2v8.5L13.5 20H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M19 14.5h-3.5a2 2 0 0 0-2 2V20M8.5 8.5h7M8.5 12h4.5",
  list: "M9.5 6.5H20M9.5 12H20M9.5 17.5H20M5 6.5h.01M5 12h.01M5 17.5h.01", box: "M6.5 4.5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2M8.5 12.2l2.6 2.6 4.6-5.3",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  pin: "M9 4h6l-.8 6 3.3 3.5h-11L9.8 10zM12 13.5V20",
  grip: "M5 9h14M5 15h14", up: "M6 14.5l6-6 6 6", down: "M6 9.5l6 6 6-6",
  einstellungen: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  sound: "M4.5 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.8h.01",
  left: "M14.5 6l-6 6 6 6", right: "M9.5 6l6 6-6 6", plus: "M12 5.5v13M5.5 12h13", minus: "M5.5 12h13",
  side: "M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M14.5 5v14", full: "M4.5 9V4.5H9M19.5 9V4.5H15M4.5 15v4.5H9M19.5 15v4.5H15",
  undo: "M8.5 5.5l-4 4 4 4M4.5 9.5h9.5a5 5 0 0 1 0 10h-3", redo: "M15.5 5.5l4 4-4 4M19.5 9.5H10a5 5 0 0 0 0 10h3",
  cross: "M7 7l10 10M17 7L7 17", check: "M5 12.5l4.5 4.5L19 7.5", drop: "M12 4c3.5 4 5.5 6.5 5.5 9.5a5.5 5.5 0 0 1-11 0C6.5 10.5 8.5 8 12 4",
  pen: "M5 19l.8-3.8L15.6 5.4a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L8.8 18.2zM13.8 7.2l3 3", bin: "M5 7h14M10 7V4.8h4V7M7 7l.8 12.2h8.4L17 7M10.3 10.5v5.2M13.7 10.5v5.2",
  play: "M8 5.5v13l10.5-6.5z", pause: "M9 6v12M15 6v12", slower: "M12 7l-5 5 5 5M18 7l-5 5 5 5", faster: "M6 7l5 5-5 5M12 7l5 5-5 5",
  dots: "M6 11.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4M12 11.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4M18 11.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4",
  planung: "M4 5h6v5H4zM14 3.5h6v5h-6zM14 15.5h6v5h-6zM10 7.5h2M14 6h-2v12h2",
};
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids.filter(Boolean));
  return el;
}
export const icon = (name) => svg("svg", { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: ICONS[name] }));
export const tile = (name) => h("span", { class: `tile c-${name}` }, icon(name));
export const iconBtn = (name, text, onclick, cls = "quiet round") => btn(icon(name), onclick, cls, { "aria-label": text, title: text });
