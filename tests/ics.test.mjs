process.env.TZ = "Europe/Berlin";
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../web/logic.mjs";
import { exportIcs, importIcs } from "../web/ics.mjs";

const cal = (...events) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...events.flatMap((e) => ["BEGIN:VEVENT", ...e, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const read = (...events) => importIcs(cal(...events), "2026-12-01", "2027-12-31");
const when = (r) => r.events.map((e) => `${e.date} ${e.time}`.trim());

test("times: Berlin, UTC, New York, floating, all day", () => {
  const r = read(
    ["UID:1", "DTSTART;TZID=Europe/Berlin:20261222T140000", "DTEND;TZID=Europe/Berlin:20261222T153000", "SUMMARY:Mathe\\, Teil 1"],
    ["UID:2", "DTSTART:20261222T230000Z", "DURATION:PT1H30M"],
    ["UID:3", "DTSTART;TZID=America/New_York:20261222T100000", "DTEND;TZID=America/New_York:20261222T110000"],
    ["UID:4", "DTSTART:20261222T080000"],
    ["UID:5", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227", "SUMMARY:Weihnachten"]);
  assert.deepEqual(when(r), ["2026-12-22 14:00", "2026-12-23 00:00", "2026-12-22 16:00", "2026-12-22 08:00", "2026-12-24", "2026-12-25", "2026-12-26"]);
  assert.deepEqual(r.events.slice(0, 2).map((e) => e.minutes), [90, 90]);
  assert.equal(r.events[0].title, "Mathe, Teil 1");
});

test("weekly series keeps its hour over the clock change, with exceptions", () => {
  const r = read(
    ["UID:s", "DTSTART;TZID=Europe/Berlin:20270315T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270405T215959Z", "EXDATE;TZID=Europe/Berlin:20270322T100000", "SUMMARY:Kurs"],
    ["UID:s", "RECURRENCE-ID;TZID=Europe/Berlin:20270324T100000", "DTSTART;TZID=Europe/Berlin:20270325T120000", "SUMMARY:Kurs verschoben"]);
  assert.deepEqual(when(r), ["2027-03-15 10:00", "2027-03-17 10:00", "2027-03-29 10:00", "2027-03-31 10:00", "2027-04-05 10:00", "2027-03-25 12:00"]);
});

test("monthly on the 31st, yearly, count and interval", () => {
  assert.deepEqual(when(read(["UID:m", "DTSTART;VALUE=DATE:20270131", "RRULE:FREQ=MONTHLY;COUNT=3"])), ["2027-01-31", "2027-03-31", "2027-05-31"]);
  assert.deepEqual(when(read(["UID:y", "DTSTART;VALUE=DATE:19990504", "RRULE:FREQ=YEARLY"])), ["2027-05-04"]);
  assert.deepEqual(when(read(["UID:d", "DTSTART;VALUE=DATE:20261201", "RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3"])), ["2026-12-01", "2026-12-03", "2026-12-05"]);
});

test("unknown rule gives the first date and is counted", () => {
  const r = read(["UID:u", "DTSTART;VALUE=DATE:20270105", "RRULE:FREQ=MONTHLY;BYDAY=1TU"]);
  assert.deepEqual([when(r), r.partial], [["2027-01-05"], 1]);
});

test("cancelled events and alarms are ignored, other files refused", () => {
  const r = read(["UID:a", "DTSTART;VALUE=DATE:20270105", "STATUS:CANCELLED"],
    ["UID:b", "DTSTART;VALUE=DATE:20270106", "SUMMARY:Echt", "BEGIN:VALARM", "SUMMARY:Alarm", "END:VALARM"]);
  assert.deepEqual(r.events.map((e) => e.title), ["Echt"]);
  assert.throws(() => importIcs("<html>", "2026-01-01", "2027-01-01"));
});

test("export: valid lines, reads back, own events are not imported again", () => {
  const s = L.normalise({
    blocks: [{ id: "b1", title: "Übung; ".repeat(20), date: "2026-12-23", time: "14:30", minutes: 45, done: false },
      { id: "b2", title: "Lesen", date: "2026-12-23", time: "", minutes: 60, done: false },
      { id: "b3", title: "Alt", date: "2026-12-01", time: "", minutes: 60, done: false }],
    deadlines: [{ id: "d1", title: "Abgabe", due: "2026-12-31", note: "Zeile 1\nZeile 2", done: null }] });
  const text = exportIcs(s, "2026-12-22");
  for (const line of text.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(importIcs(text, "2026-12-01", "2027-12-31").events.length, 0);
  const r = importIcs(text.replaceAll("@lernplaner", ""), "2026-12-01", "2027-12-31");
  assert.deepEqual(when(r), ["2026-12-23 14:30", "2026-12-23", "2026-12-31"]);
  assert.equal(r.events[0].title, "Übung; ".repeat(20).trim());
  assert.equal(r.events[0].minutes, 45);
});

test("weeks may start on Sunday", () => {
  const rule = (more) => when(read(["UID:u", "DTSTART;VALUE=DATE:20270103", `RRULE:FREQ=WEEKLY;INTERVAL=2;${more}BYDAY=SU,TU;COUNT=4`]));
  assert.deepEqual(rule("WKST=SU;"), ["2027-01-03", "2027-01-05", "2027-01-17", "2027-01-19"]);
  assert.deepEqual(rule(""), ["2027-01-03", "2027-01-12", "2027-01-17", "2027-01-26"]);
});

test("one damaged event does not spoil the others", () => {
  const good = ["UID:g", "DTSTART;VALUE=DATE:20270105"];
  for (const bad of [["DTSTART;VALUE=DATE:20271340"], ["DTSTART:20270230T990000", "RRULE:FREQ=DAILY"]]) {
    const r = read(["UID:x", ...bad], good);
    assert.deepEqual([when(r), r.partial], [["2027-01-05"], 1]);
  }
  assert.deepEqual(when(read(["UID:x", "DTSTART;VALUE=DATE:20270104", "RRULE:FREQ=DAILY;INTERVAL=999999999999"], good)), ["2027-01-04", "2027-01-05"]);
});

test("an event over several days shows on each of them", () => {
  const span = (from, to) => when(read(["UID:u", `DTSTART:${from}`, `DTEND:${to}`]));
  assert.deepEqual(span("20270104T100000", "20270107T100000"), ["2027-01-04 10:00", "2027-01-05", "2027-01-06", "2027-01-07"]);
  assert.deepEqual(span("20270104T000000", "20270106T000000"), ["2027-01-04 00:00", "2027-01-05"]);
  assert.deepEqual(span("20270104T220000", "20270105T020000"), ["2027-01-04 22:00"]);
});

test("old series are read quickly", () => {
  const many = Array.from({ length: 60 }, (_, i) => [`UID:${i}`, "DTSTART;TZID=Europe/Berlin:20160104T100000", "RRULE:FREQ=WEEKLY;UNTIL=20271231T000000Z"]);
  const start = Date.now();
  assert.ok(read(...many).events.length > 60);
  assert.ok(Date.now() - start < 3000);
});

test("no line of an entry can become a line of the file", () => {
  const s = L.normalise({ deadlines: [{ id: "d", title: "X\rRRULE:FREQ=DAILY\nY", due: "2026-12-31", done: null }] });
  assert.ok(!/\r(?!\n)|^RRULE/m.test(exportIcs(s, "2026-12-22")));
});

test("long events that began years ago, extra dates and absurd lengths", () => {
  const r = read(["UID:1", "DTSTART;VALUE=DATE:20250101", "DTEND;VALUE=DATE:99991231", "SUMMARY:Lang"]);
  assert.deepEqual([r.events.length, r.events[0].date, r.events.at(-1).date], [396, "2026-12-01", "2027-12-31"]);
  assert.equal(read(["UID:1", "DTSTART:20250101T100000", "DTEND:20300101T100000"]).events.length, 396);
  assert.deepEqual(when(read(["UID:1", "DTSTART:20270105T100000", "RDATE:20270106T100000,20270107T100000"])), ["2027-01-05 10:00", "2027-01-06 10:00", "2027-01-07 10:00"]);
  assert.equal(read(["UID:1", "DTSTART:20270105T100000", "RDATE:20270106T120000"]).partial, 1);
  assert.ok(when(read(["UID:1", "DTSTART;VALUE=DATE:20270105", "DURATION:P999999999D"], ["UID:2", "DTSTART:20270103T090000"])).includes("2027-01-03 09:00"));
});
