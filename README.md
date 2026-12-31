# Agent runs

Agent runs adds a composer pill to Paseo agent sessions that started headless coding agents in the background. Its popover shows each run's name, model, status, recent activity, log size, changed-file count and latest message.

## Install

```sh
paseo plugin install git:smb/paseo-agent-runs
```

MIT licensed.

## What is detected

Any `codex exec` or `claude -p` process carrying the session's `PASEO_AGENT_ID` in its environment, no matter which agent, script or shell started it.

- **Name:** `claude --name`, else the file name of redirected output, else the codex `-o` file, else the working folder.
- **Messages and status:** the codex session file, or redirected output (JSON or plain text).
- A `claude -p` run whose output goes into a pipe shows no messages.

Finished runs stay visible for two hours. A run is only remembered if the session was open in Paseo while it ran.

Needs `ps` and `lsof` (macOS or Linux; only tested on macOS).
