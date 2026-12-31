import assert from "node:assert/strict";
import test from "node:test";
import {
  ancestorAgentId,
  findRuns,
  parseWindowsProcesses,
  parseAgentIds,
  parseElapsedSeconds,
  parseLogTail,
  parseOpenFiles,
  parseProcessTable,
  parseRun,
  runName,
  selectFiles,
} from "./detect.mjs";

test("matches headless runs but not interactive or server processes", () => {
  assert.equal(parseRun("codex exec -m some-model -").model, "some-model");
  assert.equal(parseRun("/opt/bin/codex -c a=b e do it").tool, "codex");
  assert.equal(parseRun("claude --model opus -p fix --name tidy").label, "tidy");
  assert.equal(parseRun("codex app-server -c x=y"), null);
  assert.equal(parseRun("codex"), null);
  assert.equal(parseRun("claude --output-format stream-json --input-format stream-json"), null);
  assert.equal(parseRun("zsh -c codex exec hello"), null);
});

test("counts a launcher and its binary once", () => {
  const rows = parseProcessTable("  10  1 00:04 node /x/bin/codex exec -\n  11 10 00:04 /x/vendor/codex exec -\n");
  const runs = findRuns(rows);
  assert.deepEqual(runs.map((run) => [run.row.pid, run.childPids]), [[10, [11]]]);
});

test("takes the agent ID from the environment, not from a prompt", () => {
  const ids = parseAgentIds("  10 codex exec PASEO_AGENT_ID=quoted HOME=/h PASEO_AGENT_ID=real\n  11 codex exec x\n");
  assert.deepEqual([...ids], [[10, "real"]]);
});

test("picks output and session files and derives a name from them", () => {
  const files = selectFiles(parseOpenFiles([
    "p10", "fcwd", "tDIR", "n/w/checkout",
    "f1", "tREG", "n/w/review-log.txt",
    "f9", "tREG", "n/h/sessions/2026/01/02/rollout-2026-01-02T10-00-00-b.jsonl",
    "f8", "tREG", "n/h/sessions/2026/01/02/rollout-2026-01-02T09-00-00-a.jsonl",
  ].join("\n")));
  assert.match(files.session, /09-00-00-a/);
  assert.equal(runName({ tool: "codex" }, files), "review");
  assert.equal(runName({ tool: "codex", answerPath: "a/plan-answer.md" }, { cwd: "/w/x" }), "plan");
  assert.equal(runName({ tool: "codex", answerPath: "antwort.md" }, { cwd: "/w/x" }), "x");
  assert.equal(runName({ tool: "codex", answerPath: "zz-a.tmp" }, { stdout: "/w/output.log", cwd: "/w/x" }), "x");
});

test("reads outcome and last message from each log format", () => {
  const line = (value) => JSON.stringify(value);
  assert.deepEqual(parseLogTail([
    line({ type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "a\nb" }] } }),
    line({ type: "event_msg", payload: { type: "turn_aborted" } }),
  ].join("\n")), { outcome: "error", latestMessage: "a b" });
  assert.deepEqual(parseLogTail([
    line({ type: "item.completed", item: { type: "agent_message", text: "done" } }),
    line({ type: "turn.completed" }),
  ].join("\n")), { outcome: "success", latestMessage: "done" });
  assert.deepEqual(parseLogTail(line({ type: "result", is_error: false, result: "ok" })), { outcome: "success", latestMessage: "ok" });
  assert.deepEqual(parseLogTail("first\nlast\n"), { outcome: null, latestMessage: "last" });
});

test("reads Windows command lines and finds the agent ID in an ancestor", () => {
  const command = '"C:\\Program Files\\nodejs\\node.exe" "C:\\x y\\codex.js" exec -C "C:\\my repo" -';
  assert.equal(parseRun(command, "win32").cwdOption, "C:\\my repo");
  assert.equal(parseRun("C:\\x\\claude.exe -p hello", "win32").tool, "claude");
  const rows = parseWindowsProcesses(JSON.stringify([
    { ProcessId: 1, ParentProcessId: 0, Started: 1, CommandLine: 'codex.exe app-server -c "set.PASEO_AGENT_ID=\\"abc-1\\""' },
    { ProcessId: 2, ParentProcessId: 1, Started: 2, CommandLine: "codex.exe exec PASEO_AGENT_ID=from-prompt" },
  ]));
  assert.equal(ancestorAgentId(2, new Map(rows.map((row) => [row.pid, row]))), "abc-1");
});

test("parses elapsed time with day fields", () => {
  assert.equal(parseElapsedSeconds("36:10"), 2170);
  assert.equal(parseElapsedSeconds("2-01:02:03"), 176523);
});
