// macOS and Linux: ps for processes and environments, lsof for working folder and open files.
import path from "node:path";
import {
  parseAgentIds,
  parseElapsedSeconds,
  parseOpenFiles,
  parseProcessTable,
  selectFiles,
} from "./detect.mjs";

export function createPosixSystem({ output, platform, now }) {
  async function processes() {
    const table = await output("ps", ["-Ao", "pid,ppid,etime,command"]);
    const started = Math.floor(now() / 1000);
    return parseProcessTable(table).map((row) => ({ ...row, startedAt: (started - parseElapsedSeconds(row.elapsed)) * 1000 }));
  }

  async function inspect(runs) {
    const pids = runs.map((run) => run.row.pid).join(",");
    const flags = platform === "darwin" ? ["-E", "-ww"] : ["eww"];
    const agentIds = parseAgentIds(await output("ps", [...flags, "-o", "pid=,command=", "-p", pids]));
    const owned = runs.filter((run) => agentIds.has(run.row.pid));
    if (owned.length === 0) return [];
    const allPids = owned.flatMap((run) => [run.row.pid, ...run.childPids]);
    const files = parseOpenFiles(await output("lsof", ["-a", "-p", allPids.join(","), "-Fftn"]));
    return owned.map((run) => {
      const own = selectFiles(files.filter((file) => file.pid === run.row.pid));
      const all = selectFiles(files.filter((file) => file.pid === run.row.pid || run.childPids.includes(file.pid)));
      return {
        run,
        agentId: agentIds.get(run.row.pid),
        cwd: run.cwdOption && own.cwd ? path.resolve(own.cwd, run.cwdOption) : own.cwd,
        stdout: own.stdout,
        logPath: all.session ?? own.stdout,
      };
    });
  }

  return { processes, inspect };
}
