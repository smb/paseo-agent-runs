// End to end on the real operating system, with stand-ins for codex and claude.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, openSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createRunService } from "./service.mjs";

const fake = (entry, session) => `
const fs = require("node:fs");
const fd = fs.openSync(${JSON.stringify(session)}, "a");
fs.writeSync(fd, JSON.stringify(${entry}) + "\\n");
setTimeout(() => {}, 60000);
`;

test("finds codex and claude runs of one agent with their messages", { timeout: 60_000 }, async (context) => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "zz-agent-runs-")));
  const now = new Date();
  const two = (value) => String(value).padStart(2, "0");
  const codexSessions = path.join(home, ".codex", "sessions", String(now.getFullYear()), two(now.getMonth() + 1), two(now.getDate()));
  const claudeProject = path.join(home, ".claude", "projects", "demo");
  mkdirSync(codexSessions, { recursive: true });
  mkdirSync(claudeProject, { recursive: true });

  const codex = path.join(home, "codex.js");
  const claude = path.join(home, "claude.js");
  writeFileSync(codex, fake(
    `{ type: "response_item", payload: { type: "message", role: "assistant", originator: "codex_exec", cwd: process.cwd(), content: [{ type: "output_text", text: "codex says hi" }] } }`,
    path.join(codexSessions, "rollout-demo.jsonl"),
  ));
  // Claude prints its result and writes a session file; only the latter is readable on Windows.
  writeFileSync(claude, fake(
    `{ type: "assistant", entrypoint: "sdk-cli", cwd: process.cwd(), message: { content: [{ type: "text", text: "claude says hi" }] } }`,
    path.join(claudeProject, "demo.jsonl"),
  ) + `console.log(JSON.stringify({ type: "result", result: "claude says hi" }));`);

  // The parent carries the agent ID in its arguments, like an agent's own server process.
  const agent = path.join(home, "agent.js");
  writeFileSync(agent, `
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const out = fs.openSync(${JSON.stringify(path.join(home, "tidy-log.txt"))}, "w");
spawn(process.execPath, [${JSON.stringify(codex)}, "exec", "-C", ${JSON.stringify(home)}, "-o", "review-answer.md"], { stdio: "ignore", cwd: ${JSON.stringify(home)} });
spawn(process.execPath, [${JSON.stringify(claude)}, "-p"], { stdio: ["ignore", out, "ignore"], cwd: ${JSON.stringify(home)} });
setTimeout(() => {}, 60000);
`);
  const parent = spawn(process.execPath, [agent, "PASEO_AGENT_ID=zz-test"], {
    stdio: "ignore",
    env: { ...process.env, PASEO_AGENT_ID: "zz-test" },
    detached: process.platform !== "win32",
  });
  closeSync(openSync(path.join(home, "zz-started"), "w"));
  context.after(() => {
    if (process.platform === "win32") execFile("taskkill", ["/pid", String(parent.pid), "/t", "/f"]);
    else process.kill(-parent.pid);
  });

  const service = createRunService({ exec: promisify(execFile), home });
  let runs = [];
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    runs = await service.listRuns("zz-test");
    if (runs.length === 2 && runs.every((run) => run.latestMessage)) break;
  }
  const byTool = Object.fromEntries(runs.map((run) => [run.tool, run]));
  assert.equal(byTool.codex?.latestMessage, "codex says hi");
  assert.equal(byTool.codex.name, "review");
  assert.equal(byTool.claude?.latestMessage, "claude says hi");
  assert.equal(byTool.claude.name, process.platform === "win32" ? path.basename(home) : "tidy");
});
