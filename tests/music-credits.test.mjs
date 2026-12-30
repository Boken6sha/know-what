import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);

test("each bundled track has one matching entry in MUSIK.md", () => {
  const credits = readFileSync(new URL("MUSIK.md", root), "utf8");
  const rows = [...credits.matchAll(/\x60(web\/(?:lofi|spiel)\/[^\x60]+\.ogg)\x60 \| \x60([a-f0-9]{64})\x60/g)];
  const files = ["web/lofi/", "web/spiel/"].flatMap((dir) =>
    readdirSync(new URL(dir, root)).filter((name) => name.endsWith(".ogg")).map((name) => dir + name));
  assert.deepEqual(rows.map(([, file]) => file).sort(), files.sort());
  for (const [, file, digest] of rows) {
    const data = readFileSync(new URL(file, root));
    assert.equal(createHash("sha256").update(data).digest("hex"), digest, file);
  }
});

