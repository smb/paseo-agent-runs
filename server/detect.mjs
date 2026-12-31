import path from "node:path";

export function parseProcessTable(output) {
  const rows = [];
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.+)$/.exec(line);
    if (match) rows.push({ pid: Number(match[1]), ppid: Number(match[2]), elapsed: match[3], command: match[4] });
  }
  return rows;
}

export function parseElapsedSeconds(value) {
  const [, days = "0", time] = /^(?:(\d+)-)?([\d:]+)$/.exec(value) ?? [];
  if (!time) return 0;
  return Number(days) * 86_400 + time.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

// Global codex options that take a value and may precede the subcommand.
const CODEX_VALUE_OPTIONS = new Set([
  "-c", "--config", "-m", "--model", "-p", "--profile", "-s", "--sandbox", "-C", "--cd",
  "-a", "--ask-for-approval", "-i", "--image", "--enable", "--disable", "--add-dir",
]);

function optionValue(args, ...names) {
  for (let index = 0; index < args.length; index += 1) {
    if (names.includes(args[index])) return args[index + 1] ?? null;
    const inline = names.find((name) => name.startsWith("--") && args[index].startsWith(`${name}=`));
    if (inline) return args[index].slice(inline.length + 1);
  }
  return null;
}

function isCodexExec(args) {
  for (let index = 0; index < args.length; index += 1) {
    if (CODEX_VALUE_OPTIONS.has(args[index])) index += 1;
    else if (!args[index].startsWith("-")) return args[index] === "exec" || args[index] === "e";
  }
  return false;
}

// Windows quotes single parts of an argument; ps on macOS and Linux drops quotes entirely.
function splitCommand(command, platform) {
  if (platform !== "win32") return command.trim().split(/\s+/);
  return (command.match(/(?:"(?:\\.|[^"\\])*"|[^\s"])+/g) ?? []).map((token) => token.replace(/(?<!\\)"/g, ""));
}

// Recognizes headless runs only; interactive sessions and the agent's own server process do not match.
export function parseRun(command, platform) {
  let argv = splitCommand(command, platform);
  const nameOf = (file) => path.win32.basename(file ?? "").toLowerCase().replace(/\.(js|exe)$/, "");
  if (nameOf(argv[0]) === "node") argv = argv.slice(1);
  const program = argv[0] ?? "";
  const base = nameOf(program);
  const args = argv.slice(1);
  let tool = null;
  if (base === "codex" && isCodexExec(args)) tool = "codex";
  else if ((base === "claude" || /claude-code[\\/]cli\.js$/.test(program)) &&
    (args.includes("-p") || args.includes("--print"))) tool = "claude";
  if (!tool) return null;
  return {
    tool,
    model: optionValue(args, "-m", "--model"),
    label: tool === "claude" ? optionValue(args, "-n", "--name") : null,
    answerPath: tool === "codex" ? optionValue(args, "-o", "--output-last-message") : null,
    cwdOption: tool === "codex" ? optionValue(args, "-C", "--cd") : null,
  };
}

export function findRuns(rows, platform) {
  const runs = new Map();
  for (const row of rows) {
    const run = parseRun(row.command, platform);
    if (run) runs.set(row.pid, { row, ...run, childPids: [] });
  }
  // A launcher and the binary it starts are one run.
  for (const run of [...runs.values()]) {
    const parent = runs.get(run.row.ppid);
    if (parent?.tool !== run.tool) continue;
    parent.childPids.push(run.row.pid);
    runs.delete(run.row.pid);
  }
  return [...runs.values()];
}

export function parseAgentIds(output) {
  const ids = new Map();
  for (const line of output.split(/\r?\n/)) {
    const pid = /^\s*(\d+)\s/.exec(line);
    // The environment follows the arguments, so the last match is the real variable.
    const match = [...line.matchAll(/\sPASEO_AGENT_ID=([A-Za-z0-9_-]+)/g)].at(-1);
    if (pid && match) ids.set(Number(pid[1]), match[1]);
  }
  return ids;
}

// Without access to other processes' environments, the ID has to come from an ancestor's arguments.
export function ancestorAgentId(pid, rowsByPid) {
  const visited = new Set([pid]);
  let row = rowsByPid.get(rowsByPid.get(pid)?.ppid);
  while (row && !visited.has(row.pid)) {
    visited.add(row.pid);
    const match = /(?:PASEO_AGENT_ID|callerAgentId)(?:=|%3D)[\\"']*([A-Za-z0-9_-]+)/.exec(row.command);
    if (match) return match[1];
    row = rowsByPid.get(row.ppid);
  }
  return null;
}

export function parseWindowsProcesses(output) {
  if (!output.trim()) return [];
  return [JSON.parse(output)].flat()
    .filter((row) => row.CommandLine)
    .map((row) => ({ pid: row.ProcessId, ppid: row.ParentProcessId, startedAt: row.Started, command: row.CommandLine }));
}

export function parseOpenFiles(output) {
  const files = [];
  let pid = 0;
  let fd = "";
  let type = "";
  for (const line of output.split(/\r?\n/)) {
    const value = line.slice(1);
    if (line[0] === "p") pid = Number(value);
    else if (line[0] === "f") [fd, type] = [value, ""];
    else if (line[0] === "t") type = value;
    else if (line[0] === "n") files.push({ pid, fd, type, name: value });
  }
  return files;
}

export function selectFiles(files) {
  const regular = files.filter((file) => file.type === "REG");
  return {
    cwd: files.find((file) => file.fd === "cwd")?.name ?? null,
    stdout: regular.find((file) => file.fd === "1")?.name ?? null,
    // Codex keeps its session file open; with subagents the oldest one is the run itself.
    session: regular
      .map((file) => file.name)
      .filter((name) => /[\\/]sessions[\\/].*[\\/]rollout-[^\\/]*\.jsonl$/.test(name))
      .sort((left, right) => path.basename(left).localeCompare(path.basename(right)))[0] ?? null,
  };
}

function stem(file) {
  if (!file) return null;
  const value = path.win32.basename(file)
    .replace(/\.[A-Za-z0-9]+$/, "")
    .replace(/[-_.](log|out|output|answer|antwort|result|last)$/i, "");
  return /^(zz-|tmp)|^(log|out|output|answer|antwort|result|stdout|nohup|last)$/i.test(value) ? null : value || null;
}

export function runName({ label, answerPath, tool }, { stdout, cwd }) {
  return label || stem(stdout) || stem(answerPath) || (cwd && path.win32.basename(cwd)) || tool;
}

const textOf = (content) => Array.isArray(content)
  ? content.filter((part) => part?.type === "output_text" || part?.type === "text").map((part) => part.text).join(" ")
  : "";

// Reads the tail of a codex session file, `codex exec --json`, claude's JSON output or plain text.
export function parseLogTail(text) {
  let outcome = null;
  let message = null;
  let plain = null;
  let structured = false;
  for (const line of text.split(/\r?\n/)) {
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      if (line.trim()) plain = line;
      continue;
    }
    if (!item || typeof item !== "object") continue;
    structured = true;
    const payload = item.payload ?? item;
    if (payload.type === "task_started" || payload.type === "turn.started") outcome = null;
    else if (payload.type === "task_complete") {
      outcome = "success";
      message = payload.last_agent_message || message;
    } else if (payload.type === "turn.completed") outcome = "success";
    else if (payload.type === "turn_aborted" || payload.type === "turn.failed") outcome = "error";
    else if (payload.type === "result") {
      outcome = payload.is_error ? "error" : "success";
      message = payload.result || message;
    } else if (payload.type === "message" && payload.role === "assistant") message = textOf(payload.content) || message;
    else if (payload.type === "assistant") message = textOf(payload.message?.content) || message;
    else if (payload.item?.type === "agent_message") message = payload.item.text || message;
  }
  const latest = message ?? (structured ? null : plain);
  return {
    outcome,
    latestMessage: latest?.replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, 500) || null,
  };
}
