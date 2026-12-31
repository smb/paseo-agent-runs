import { mkdir, open, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  findRuns,
  parseAgentIds,
  parseElapsedSeconds,
  parseLogTail,
  parseOpenFiles,
  parseProcessTable,
  runName,
  selectFiles,
} from "./detect.mjs";

const HISTORY_FILE = "runs.json";
const HISTORY_WINDOW_MS = 2 * 60 * 60 * 1000;
const LOG_READ_LIMIT = 4 * 1024 * 1024;
const SCAN_CACHE_MS = 1500;
const GIT_CACHE_MS = 3000;

export function createRunService({ exec, dataDir, now = Date.now }) {
  const records = new Map();
  const gitCache = new Map();
  let loading = null;
  let scanCache = null;
  let saved = "";
  let saving = Promise.resolve();

  async function load() {
    if (!dataDir) return;
    try {
      const { runs } = JSON.parse(await readFile(path.join(dataDir, HISTORY_FILE), "utf8"));
      for (const record of runs) {
        if (typeof record?.id === "string" && typeof record.tool === "string") records.set(record.id, record);
      }
    } catch {
      // No history yet.
    }
  }

  function save() {
    const snapshot = JSON.stringify({ runs: [...records.values()] });
    if (!dataDir || snapshot === saved) return saving;
    saved = snapshot;
    saving = saving.then(async () => {
      await mkdir(dataDir, { recursive: true });
      const temporary = path.join(dataDir, "zz-runs.json.tmp");
      await writeFile(temporary, snapshot, { mode: 0o600 });
      await rename(temporary, path.join(dataDir, HISTORY_FILE));
    }).catch(() => {
      saved = "";
    });
    return saving;
  }

  async function output(command, args) {
    try {
      return (await exec(command, args, { timeout: 4000, maxBuffer: 8 * 1024 * 1024 })).stdout;
    } catch (error) {
      // lsof exits 1 when one of the processes is already gone but still prints the others.
      return command === "lsof" ? String(error?.stdout ?? "") : "";
    }
  }

  async function scan() {
    const rows = parseProcessTable(await output("ps", ["-Ao", "pid,ppid,etime,command"]));
    const runs = findRuns(rows);
    if (runs.length === 0) return [];
    const pids = runs.map((run) => run.row.pid);
    const environment = process.platform === "darwin"
      ? ["-E", "-ww", "-o", "pid=,command=", "-p", pids.join(",")]
      : ["eww", "-o", "pid=,command=", "-p", pids.join(",")];
    const agentIds = parseAgentIds(await output("ps", environment));
    const owned = runs.filter((run) => agentIds.has(run.row.pid));
    if (owned.length === 0) return [];
    const allPids = owned.flatMap((run) => [run.row.pid, ...run.childPids]);
    const files = parseOpenFiles(await output("lsof", ["-a", "-p", allPids.join(","), "-Fftn"]));
    const started = Math.floor(now() / 1000);
    return owned.map((run) => {
      const own = selectFiles(files.filter((file) => file.pid === run.row.pid));
      const all = selectFiles(files.filter((file) => file.pid === run.row.pid || run.childPids.includes(file.pid)));
      return {
        pid: run.row.pid,
        startedAt: (started - parseElapsedSeconds(run.row.elapsed)) * 1000,
        agentId: agentIds.get(run.row.pid),
        tool: run.tool,
        model: run.model,
        name: runName(run, own),
        cwd: run.cwdOption && own.cwd ? path.resolve(own.cwd, run.cwdOption) : own.cwd,
        logPath: all.session ?? own.stdout,
      };
    });
  }

  function cachedScan() {
    if (!scanCache || now() - scanCache.at >= SCAN_CACHE_MS) scanCache = { at: now(), result: scan() };
    return scanCache.result;
  }

  // Reads only what was appended since the last call; single session entries can be hundreds of KB.
  async function readLog(logPath, offset) {
    let file;
    try {
      const metadata = await stat(logPath);
      if (!metadata.isFile()) return null;
      const start = offset > metadata.size ? 0 : offset;
      const from = Math.max(start, metadata.size - LOG_READ_LIMIT);
      const buffer = Buffer.alloc(metadata.size - from);
      file = await open(logPath, "r");
      await file.read(buffer, 0, buffer.length, from);
      const text = buffer.toString("utf8", from > start ? buffer.indexOf(10) + 1 : 0);
      // An unfinished last line is read again next time.
      const complete = buffer.lastIndexOf(10) + 1;
      return {
        logBytes: metadata.size,
        lastActivityAt: metadata.mtimeMs,
        readBytes: complete ? from + complete : start,
        ...parseLogTail(text),
      };
    } catch {
      return null;
    } finally {
      await file?.close();
    }
  }

  async function changedFileCount(cwd) {
    if (!cwd) return null;
    const cached = gitCache.get(cwd);
    if (cached && now() - cached.at < GIT_CACHE_MS) return cached.value;
    let value = null;
    try {
      const { stdout } = await exec("git", ["--no-optional-locks", "-C", cwd, "status", "--short"], {
        timeout: 3500,
        maxBuffer: 2 * 1024 * 1024,
      });
      value = stdout.split("\n").filter(Boolean).length;
    } catch {
      // Not a git checkout.
    }
    gitCache.set(cwd, { at: now(), value });
    return value;
  }

  async function update(record) {
    const log = record.logPath ? await readLog(record.logPath, record.readBytes ?? 0) : null;
    if (!log) return;
    record.logBytes = log.logBytes;
    record.lastActivityAt = log.lastActivityAt;
    record.readBytes = log.readBytes;
    record.outcome = log.outcome ?? record.outcome;
    record.latestMessage = log.latestMessage ?? record.latestMessage;
  }

  async function listRuns(agentId) {
    await (loading ??= load());
    const running = (await cachedScan()).filter((run) => run.agentId === agentId);
    const seen = new Set();
    for (const run of running) {
      const known = [...records.values()].find((record) =>
        record.pid === run.pid && record.tool === run.tool && Math.abs(record.startedAt - run.startedAt) <= 3000);
      const record = known ?? {
        ...run,
        id: `${run.pid}-${run.startedAt}`,
        lastActivityAt: run.startedAt,
        logBytes: null,
        outcome: null,
        latestMessage: null,
      };
      // The session file opens shortly after the process starts.
      if (run.logPath && record.logPath !== run.logPath) {
        record.logPath = run.logPath;
        record.readBytes = 0;
      }
      record.active = true;
      record.finishedAt = null;
      records.set(record.id, record);
      seen.add(record.id);
      await update(record);
    }

    const result = [];
    for (const record of [...records.values()]) {
      if (record.agentId !== agentId) continue;
      if (record.active && !seen.has(record.id)) {
        await update(record);
        record.active = false;
        record.finishedAt = now();
      }
      if (!record.active && now() - record.finishedAt > HISTORY_WINDOW_MS) {
        records.delete(record.id);
        continue;
      }
      result.push({
        id: record.id,
        name: record.name,
        tool: record.tool,
        model: record.model,
        status: record.active ? "active" : (record.outcome ?? "ended"),
        lastActivityAt: record.lastActivityAt,
        logBytes: record.logBytes,
        changedFileCount: await changedFileCount(record.cwd),
        latestMessage: record.latestMessage,
      });
    }
    await save();
    return result.sort((left, right) =>
      Number(right.status === "active") - Number(left.status === "active") ||
      right.lastActivityAt - left.lastActivityAt);
  }

  return { listRuns, scan };
}
