import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { keepMilliseconds, migrateSettings, parseMinutes, stepMinutes } from "../shared/retention.mjs";
import { createRunService } from "./service.mjs";

test("accepts only whole minutes in range", () => {
  assert.equal(parseMinutes(" 42 "), 42);
  assert.equal(parseMinutes("10080"), 10080);
  for (const text of ["", "0", "10081", "1.5", "-3", "1e3", "12a"]) assert.equal(parseMinutes(text), null, text);
});

test("steps between multiples of five and stays in range", () => {
  assert.equal(stepMinutes(1, 1), 5);
  assert.equal(stepMinutes(12, 1), 15);
  assert.equal(stepMinutes(12, -1), 10);
  assert.equal(stepMinutes(5, -1), 1);
  assert.equal(stepMinutes(10080, 1), 10080);
});

test("keeps the minutes of earlier settings", () => {
  assert.deepEqual(migrateSettings({ keepMinutes: 5 }), { keepMinutes: 5 });
  assert.deepEqual(migrateSettings({ pattern: "x" }), {});
});

test("removes finished runs at once, after a while or never", async (context) => {
  const dataDir = await mkdtemp(path.join(tmpdir(), "zz-retention-"));
  context.after(() => rm(dataDir, { recursive: true, force: true }));
  const finishedAt = 1_000_000;
  const record = { id: "1-1", agentId: "a", tool: "codex", name: "n", active: false, finishedAt, lastActivityAt: finishedAt };

  async function remaining(values, now) {
    await writeFile(path.join(dataDir, "runs.json"), JSON.stringify({ runs: [record] }));
    const service = createRunService({ exec: async () => ({ stdout: "" }), dataDir, now: () => now, platform: "linux" });
    const runs = await service.listRuns("a", keepMilliseconds(values));
    const stored = JSON.parse(await readFile(path.join(dataDir, "runs.json"), "utf8")).runs;
    assert.equal(stored.length, runs.length);
    return runs.length;
  }

  assert.equal(await remaining({ keepMode: "now", keepMinutes: 15 }, finishedAt), 0);
  assert.equal(await remaining({ keepMode: "timed", keepMinutes: 15 }, finishedAt + 14 * 60_000), 1);
  assert.equal(await remaining({ keepMode: "timed", keepMinutes: 15 }, finishedAt + 15 * 60_000), 0);
  assert.equal(await remaining({ keepMode: "forever", keepMinutes: 15 }, finishedAt * 1000), 1);
});
