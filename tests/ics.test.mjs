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
