// Windows (experimental): other processes' environments and open files are not readable without native code.
// The agent ID comes from ancestor arguments, and session files are matched by folder and start time.
import { open, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { ancestorAgentId, parseWindowsProcesses } from "./detect.mjs";

const PROCESS_QUERY = [
  "[Console]::OutputEncoding=[Text.Encoding]::UTF8;",
  "Get-CimInstance Win32_Process | Where-Object CommandLine | Select-Object ProcessId,ParentProcessId,CommandLine,",
  "@{n='Started';e={[DateTimeOffset]::new($_.CreationDate).ToUnixTimeMilliseconds()}} | ConvertTo-Json -Compress",
].join(" ");
const BEFORE_MS = 5_000;
const AFTER_MS = 30_000;

async function head(file) {
  let handle;
  try {
    handle = await open(file, "r");
    const buffer = Buffer.alloc(64 * 1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.toString("utf8", 0, bytesRead);
  } catch {
    return "";
  } finally {
    await handle?.close();
  }
}

const field = (text, name) => {
  const match = new RegExp(`"${name}":("(?:\\\\.|[^"\\\\])*")`).exec(text);
  return match ? JSON.parse(match[1]) : null;
};

const list = (folder) => readdir(folder).catch(() => []);

export function createWindowsSystem({ output, home }) {
  const assigned = new Map();

  async function processes() {
    return parseWindowsProcesses(await output("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", PROCESS_QUERY]));
  }

  // Codex sorts sessions into folders by local date, Claude into one folder per project.
  async function sessionFolders(tool, startedAt) {
    if (tool === "codex") {
      return [...new Set([startedAt - BEFORE_MS, startedAt + AFTER_MS].map((time) => {
        const date = new Date(time);
        const two = (value) => String(value).padStart(2, "0");
        return path.join(home, ".codex", "sessions", String(date.getFullYear()), two(date.getMonth() + 1), two(date.getDate()));
      }))];
    }
    const root = path.join(home, ".claude", "projects");
    const folders = [];
    for (const name of await list(root)) {
      const folder = path.join(root, name);
      const info = await stat(folder).catch(() => null);
      if (info && info.mtimeMs >= startedAt - BEFORE_MS) folders.push(folder);
    }
    return folders;
  }

  async function findSession(run, used) {
    const { tool, row, cwdOption } = run;
    const wanted = cwdOption && path.isAbsolute(cwdOption) ? path.resolve(cwdOption).toLowerCase() : null;
    let best = null;
    for (const folder of await sessionFolders(tool, row.startedAt)) {
      for (const name of await list(folder)) {
        const file = path.join(folder, name);
        if (!name.endsWith(".jsonl") || used.has(file)) continue;
        const info = await stat(file).catch(() => null);
        const distance = info ? info.birthtimeMs - row.startedAt : NaN;
        if (!(distance >= -BEFORE_MS && distance <= AFTER_MS) || (best && Math.abs(distance) >= best.distance)) continue;
        const text = await head(file);
        const headless = tool === "codex"
          ? field(text, "originator") === "codex_exec"
          : field(text, "entrypoint") === "sdk-cli";
        const cwd = field(text, "cwd");
        if (!headless || (wanted && (!cwd || path.resolve(cwd).toLowerCase() !== wanted))) continue;
        best = { file, cwd, distance: Math.abs(distance) };
      }
    }
    return best;
  }

  async function inspect(runs, rows) {
    const rowsByPid = new Map(rows.map((row) => [row.pid, row]));
    const owned = runs
      .map((run) => ({ run, agentId: ancestorAgentId(run.row.pid, rowsByPid), key: `${run.row.pid}:${run.row.startedAt}` }))
      .filter((item) => item.agentId)
      .sort((left, right) => left.run.row.startedAt - right.run.row.startedAt);
    for (const key of assigned.keys()) if (!owned.some((item) => item.key === key)) assigned.delete(key);
    const used = new Set([...assigned.values()].map((session) => session.file));
    const result = [];
    for (const { run, agentId, key } of owned) {
      let session = assigned.get(key);
      if (!session) {
        session = await findSession(run, used);
        if (session) {
          assigned.set(key, session);
          used.add(session.file);
        }
      }
      result.push({
        run,
        agentId,
        cwd: (run.cwdOption && path.isAbsolute(run.cwdOption) ? run.cwdOption : session?.cwd) ?? null,
        stdout: null,
        logPath: session?.file ?? null,
      });
    }
    return result;
  }

  return { processes, inspect };
}
