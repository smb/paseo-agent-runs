# Agent runs

Agent runs adds a composer pill to Paseo agent sessions that started headless coding agents in the background. Its popover shows each run's name, model, status, recent activity, log size, changed-file count and latest message.

## Install

```sh
paseo plugin install git:smb/paseo-agent-runs
```

MIT licensed.

## Sidebar

Each workspace row shows the number of active runs. Turn it on or off as **Background runs** in the sidebar's Show menu.

## What is detected

Any `codex exec` or `claude -p` process carrying the session's `PASEO_AGENT_ID` in its environment, no matter which agent, script or shell started it.

- **Name:** `claude --name`, else the file name of redirected output, else the codex `-o` file, else the working folder.
- **Messages and status:** the codex session file, or redirected output (JSON or plain text).
- A `claude -p` run whose output goes into a pipe shows no messages.

Finished runs stay visible for 15 minutes. Under **Settings → Plugins → Agent runs** you can remove them immediately, keep them forever, or set any time from 1 to 10080 minutes (one week). A run is only remembered if the session was open in Paseo while it ran.

Needs `ps` and `lsof` on macOS and Linux.

## Windows (experimental)

Tested only with stand-in processes in CI, not with real Paseo, codex or claude. Windows does not expose another process's environment or open files without native code, so:

- The agent ID must appear in the arguments of a parent process. That is the case for Paseo's codex agents; it is unverified for claude agents.
- Messages come from the session files in `~/.codex` and `~/.claude`, matched by working folder and start time. Runs started at the same moment in the same folder can be swapped.
- Custom `CODEX_HOME` or `CLAUDE_CONFIG_DIR` folders are not found.
- Names come from `claude --name`, the codex `-o` file or the working folder.

## Author

smb <smb@smb.wtf>
