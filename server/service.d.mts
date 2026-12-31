import type { RunInfo } from "../shared/runs";

export function createRunService(options: {
  exec: (
    command: string,
    args: string[],
    options?: { timeout?: number; maxBuffer?: number },
  ) => Promise<{ stdout: string; stderr: string }>;
  dataDir?: string;
  now?: () => number;
}): {
  listRuns(agentId: string, keepMs?: number): Promise<RunInfo[]>;
  countActive(agentIds: string[]): Promise<number>;
};
