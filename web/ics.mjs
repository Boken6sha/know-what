// Calendar files (.ics), as Apple Calendar, Google and Outlook use them.
import { addDays, daysBetween, isoDay, monday } from "./logic.mjs";

const OWN = "@lernplaner";
const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const pad = (n) => String(n).padStart(2, "0");

// ---- Export ----

const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
/** Lines may have at most 75 bytes; longer ones continue after a space. */
function fold(line) {
  const out = [];
  let part = "", size = 0;
  for (const ch of line) {
    const bytes = new TextEncoder().encode(ch).length;
    if (size + bytes > 74) { out.push(part); part = " "; size = 1; }
    part += ch;
    size += bytes;
  }
  return [...out, part].join("\r\n");
}

/** Open study sessions from today on and all open deadlines. */
export function exportIcs(state, today, now = new Date(), tr = (text, v) => text.replace(/\{(\w+)\}/g, (_, k) => v[k])) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const flat = (day) => day.replaceAll("-", "");
  const events = [];
  const add = (id, title, when, more = []) => events.push("BEGIN:VEVENT", `UID:${id}${OWN}`, `DTSTAMP:${stamp}`,
    ...when, `SUMMARY:${esc(title)}`, ...more, "END:VEVENT");
  const allDay = (day) => [`DTSTART;VALUE=DATE:${flat(day)}`, `DTEND;VALUE=DATE:${flat(addDays(day, 1))}`];
  for (const b of state.blocks.filter((x) => !x.done && x.date >= today)) {
    if (b.time) add(b.id, b.title, [`DTSTART:${flat(b.date)}T${b.time.replace(":", "")}00`, `DURATION:PT${b.minutes}M`]);
    else add(b.id, `${b.title} (${tr("{n} Min.", { n: b.minutes })})`, allDay(b.date));
  }
  for (const d of state.deadlines.filter((x) => !x.done)) {
    // Reminder at 9:00 on the day before
    add(d.id, tr("Fällig: {name}", { name: d.title }), allDay(d.due), [...(d.note ? [`DESCRIPTION:${esc(d.note)}`] : []),
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(d.title)}`, "TRIGGER:-PT15H", "END:VALARM"]);
  }
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lernplaner//DE", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}

// ---- Import ----

const unesc = (s) => s.replace(/\\([nN,;\\])/g, (_, c) => (c.toLowerCase() === "n" ? " " : c)).trim();

const formats = new Map(); // making one is slow, and long series need thousands
function zoneFormat(zone) {
  if (!formats.has(zone)) {
    let format = null;
    try {
      if (zone) format = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    } catch { /* not a known zone name */ }
    formats.set(zone, format);
  }
  return formats.get(zone);
}
/** Wall time in a named time zone -> instant. Unknown zones count as the PC's own time. */
function instant(day, h, m, zone) {
  const [y, mo, d] = day.split("-").map(Number);
  if (zone === "UTC") return new Date(Date.UTC(y, mo - 1, d, h, m));
  const format = zoneFormat(zone);
  if (!format) return new Date(y, mo - 1, d, h, m);
  const wanted = Date.UTC(y, mo - 1, d, h, m);
  let t = wanted;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(format.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    t += wanted - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  return new Date(t);
}
function parseTime(prop) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/.exec(prop?.value.trim() || "");
  if (!m) return null;
  const day = `${m[1]}-${m[2]}-${m[3]}`, real = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== day || m[1] < "1000" || m[4] > "23" || m[5] > "59") return null;
  return { day, allDay: !m[4], h: Number(m[4] || 0), m: Number(m[5] || 0), zone: m[6] ? "UTC" : prop.params.TZID || "" };
}
/** The same moment on this PC: {date, time}. */
function local(t, day = t.day) {
  if (t.allDay) return { date: day, time: "" };
  const at = instant(day, t.h, t.m, t.zone);
  return { date: isoDay(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, ms: at.getTime() };
}

function readEvents(text) {
  const events = [];
  let event = null, nested = 0;
  for (const line of text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    const m = /^([A-Za-z0-9-]+)((?:;[A-Za-z0-9-]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase();
    if (name === "BEGIN") {
      if (event) nested += 1;
      else if (m[3].toUpperCase() === "VEVENT") event = {};
    } else if (name === "END") {
      if (nested) nested -= 1;
      else if (event) { events.push(event); event = null; }
    } else if (event && !nested) {
      const params = Object.fromEntries([...m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)].map((p) => [p[1].toUpperCase(), p[2].replace(/"/g, "")]));
      (event[name] ||= []).push({ params, value: m[3] });
    }
  }
  return events;
}

/** Days of a repeating event up to `to`, or null if the rule is of a kind we do not know. */
function repeat(start, text, to) {
  const rule = Object.fromEntries(text.toUpperCase().split(";").filter(Boolean).map((p) => p.split("=")));
  const [y, mo, d] = start.day.split("-").map(Number);
  const by = rule.BYDAY?.split(",");
  const known = ["FREQ", "INTERVAL", "COUNT", "UNTIL", "WKST", "BYDAY", "BYMONTHDAY", "BYMONTH"];
  if (Object.keys(rule).some((k) => !known.includes(k))
    || (by && (rule.FREQ !== "WEEKLY" || by.some((x) => !DAYS.includes(x))))
    || (rule.BYMONTHDAY && (!["MONTHLY", "YEARLY"].includes(rule.FREQ) || Number(rule.BYMONTHDAY) !== d))
    || (rule.BYMONTH && (rule.FREQ !== "YEARLY" || Number(rule.BYMONTH) !== mo))) return null;
  const step = Math.min(10000, Math.max(1, Number(rule.INTERVAL) || 1));
  const first = Math.max(0, DAYS.indexOf(rule.WKST || "MO")), inWeek = (n) => (n - first + 7) % 7; // some weeks start on Sunday
  const until = rule.UNTIL && parseTime({ value: rule.UNTIL, params: {} });
  const tooLate = (day) => day > to || (until && (until.allDay || start.allDay ? day > until.day
    : local(start, day).ms > instant(until.day, until.h, until.m, until.zone).getTime()));
  const days = [];
  const limit = Number(rule.COUNT) || Infinity;
  for (let i = 0; i < 20000 && days.length < limit; i++) {
    let next;
    if (rule.FREQ === "DAILY") next = [addDays(start.day, i * step)];
    else if (rule.FREQ === "WEEKLY") {
      const base = addDays(start.day, i * step * 7 - inWeek(daysBetween(monday(start.day), start.day)));
      next = by ? by.map((x) => addDays(base, inWeek(DAYS.indexOf(x)))).sort() : [addDays(start.day, i * step * 7)];
    } else if (rule.FREQ === "MONTHLY" || rule.FREQ === "YEARLY") {
      const months = mo - 1 + i * step * (rule.FREQ === "YEARLY" ? 12 : 1);
      const date = new Date(Date.UTC(y, months, d));
      if (date.getUTCDate() !== d) { if (y + months / 12 > Number(to.slice(0, 4)) + 1) break; continue; } // no 31st in this month
      next = [date.toISOString().slice(0, 10)];
    } else return null;
    for (const day of next) {
      if (day < start.day) continue;
      if (tooLate(day)) return days;
      if (days.length < limit) days.push(day);
    }
  }
  return days;
}

/**
 * Read appointments between two days.
 * Returns {events: [{uid, title, date, time, minutes}], partial} where partial counts
 * repeating events of which only the first date could be read and damaged events that are missing.
 */
export function importIcs(text, from, to, untitled = "Termin") {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("not a calendar");
  const foreign = readEvents(text).filter((e) => e.UID && !e.UID[0].value.trim().endsWith(OWN));
  const raw = foreign.filter((e) => parseTime(e.DTSTART?.[0]));
  const key = (uid, t, day) => { const l = local(t, day); return `${uid}|${l.date}|${l.time}`; };
  // Single dates of a series that were moved or changed replace the original ones.
  const skip = new Set();
  for (const e of raw) {
    const uid = e.UID[0].value.trim();
    const moved = parseTime(e["RECURRENCE-ID"]?.[0]);
    if (moved) skip.add(key(uid, moved));
    for (const ex of e.EXDATE || []) for (const value of ex.value.split(",")) {
      const t = parseTime({ value, params: ex.params });
      if (t) skip.add(key(uid, t));
    }
  }
  const events = [];
  let partial = foreign.length - raw.length;
  for (const e of raw) {
    if (e.STATUS?.[0].value.toUpperCase() === "CANCELLED") continue;
    const uid = e.UID[0].value.trim();
    const start = parseTime(e.DTSTART[0]), end = parseTime(e.DTEND?.[0]);
    const span = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(e.DURATION?.[0].value.trim() || "");
    const [w, d, h, m] = span ? span.slice(1).map((x) => Number(x || 0)) : [0, 0, 0, 0];
    const single = Boolean(e["RECURRENCE-ID"]);
    let days = [start.day];
    if (e.RRULE && !single) {
      const found = repeat(start, e.RRULE[0].value, to);
      if (found) days = found; else partial += 1;
    }
    if (e.RDATE && !single) for (const more of e.RDATE) for (const value of more.value.split(",")) { // extra dates at the same time of day
      const t = parseTime({ value, params: more.params });
      if (t && Boolean(t.allDay) === Boolean(start.allDay) && t.h === start.h && t.m === start.m && t.zone === start.zone) days = [...new Set([...days, t.day])]; else partial += 1;
    }
    const title = unesc(e.SUMMARY?.[0].value || "") || untitled;
    const length = start.allDay ? Math.max(1, end ? daysBetween(start.day, end.day) : w * 7 + d) : 1;
    const minutes = start.allDay ? 0
      : Math.max(0, end && !end.allDay ? Math.round((local(end).ms - local(start).ms) / 60000) : ((w * 7 + d) * 24 + h) * 60 + m);
    const more = !start.allDay && minutes > 1440 ? Math.ceil(minutes / 1440) : 0; // a trip from Monday 10:00 to Thursday 10:00
    for (const day of days) {
      if (daysBetween(day, from) > length + more + 1) continue;
      if (!single && skip.has(key(uid, start, day))) continue;
      const at = local(start, day);
      const first = Math.max(0, daysBetween(at.date, from)); // it may have begun years ago
      for (let i = first, date; i < length && (date = addDays(at.date, i)) <= to; i++) events.push({ uid, title, date, time: at.time, minutes });
      const last = more ? isoDay(new Date(at.ms + minutes * 60000 - 1)) : at.date; // the days after the first one are full
      for (let i = Math.max(1, first), date; (date = addDays(at.date, i)) <= last && date <= to; i++) events.push({ uid, title, date, time: "", minutes: 0 });
    }
  }
  return { events, partial };
}
